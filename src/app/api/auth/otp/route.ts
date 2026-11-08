import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findMemberByIdentifier, createSession } from "@/lib/auth";
import { issueOtp, verifyOtp, OtpError, otpIdentifierKey } from "@/lib/otp";
import { consumeTotpStep, currentTotp, isValidTotpSecret, verifyTotp } from "@/lib/totp";
import { signPending2fa } from "@/lib/twofactor";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeDigits, isValidEmail, isValidPhone } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";
import { getClientIp } from "@/lib/client-ip";
import { addHit, addUniqueHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";
import { smsCooldownGate, smsCooldownRecord, smsDevice, withSmsDevice } from "@/lib/sms-cooldown";
import { verifyCaptcha } from "@/lib/captcha";
import { logAuthAttempt } from "@/lib/auth-log";
import { getMessagingConfig, logMessageSend, sendSms } from "@/lib/messaging";
import { renderSecurityMessage } from "@/lib/notify-dispatch";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/otp — ورود با کد یک‌بارمصرف ۶ رقمی (دو مرحله‌ای).
 *
 * - مرحلهٔ ۱: {identifier} → کد ساخته و فقط به شماره موبایل کاربر SMS می‌شود
 *   (تحویل: پنل پیامک تنظیمات → SMS_WEBHOOK_URL قدیمی → لاگ توسعه → هیچی).
 *   برای کاربرانِ «کد آفلاین» فعال‌شده، کدِ پیامکی همان کد لحظه‌ای اپلیکیشن
 *   است (TOTP) — یک الگوریتم، دو مجرای تحویل. اگر پیامک تحویل نشود ولی
 *   کاربر اپلیکیشن داشته باشد، پاسخ ok + smsFailed برمی‌گردد تا صفحهٔ واردکردن
 *   کد باز بماند و کاربر با کد آفلاین وارد شود؛ کاربر بدون اپلیکیشن همان
 *   خطای ۵۰۳ قبلی را می‌گیرد (کد تصادفی‌اش هیچ‌وقت به دستش نرسیده است).
 * - مرحلهٔ ۲: {identifier, code} → سه مسیر:
 *     ۱) کد آفلاین اپلیکیشن (TOTP) — بدون نیاز به درخواست پیامک؛
 *     ۲) کد پیامکی چالشی (همان کد TOTP که پیامک شده)؛
 *     ۳) کد پیامکی تصادفی (حساب‌های بدون اپلیکیشن — رفتار قبلی).
 *   صدور نشست برای همهٔ حساب‌ها (رمزدار و بدون رمز) — ورود با کد و ورود
 *   با رمز هر دو مجازند؛ کاربر خودش روش را در صفحهٔ ورود انتخاب می‌کند.
 *
 * ضد SMS-bomber/spammer (یادداشت امنیتی ۳):
 * - cooldown ۶۰ ثانیه + سقف ساعتی ۵ + سقف روزانهٔ ۱۰ برای هر شماره (DB).
 * - کول‌داون تدریجی ارسال به‌ازای «IP + نشست مرورگر» (sms-cooldown.ts):
 *   بعد از ارسال ۱/۲/۳/۴+ → ۱/۳/۵/۳۰ دقیقه صبر — مسیرهای پیامک کاربر مشترک‌اند.
 * - بیش از ۸ شمارهٔ یکتای مختلف در ۲۴ ساعت از یک IP → بن ۱ ساعته.
 * - کاوش حساب (۴۰۴) هم در شمارندهٔ سبک IP می‌افتد: ۱۰ درخواست/۱۰ دقیقه → کپچا.
 * - کد غلط در تأیید = خطا برای IP (استخر بن ۳ ساعتهٔ ورود) + سقف تلاش.
 * - کد هرگز در پاسخ HTTP نیست؛ در production بدون پیامک، چالشی ساخته نمی‌شود.
 */

const validIdentifier = (v: string) => /^09\d{9}$/.test(v) || isValidEmail(v);

type CaptchaInput = { token?: string; answer?: string };

function bannedResponse(retryAfterSec: number) {
  return NextResponse.json(
    {
      ok: false,
      error: `فعالیت مشکوک؛ دسترسی شما تا ${retryAfterSec} ثانیهٔ دیگر محدود است.`,
      banned: true,
      retryAfterSec,
    },
    { status: 403 }
  );
}

function captchaResponse() {
  return NextResponse.json(
    { ok: false, error: "برای ادامه، کد امنیتی تصویری را وارد کنید.", captchaRequired: true },
    { status: 429 }
  );
}

function checkCaptcha(c: CaptchaInput | undefined): boolean {
  return !!c?.token && !!c?.answer && verifyCaptcha(c.token, c.answer).ok;
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { identifier?: string; code?: string; captcha?: CaptchaInput }
    | null;
  const identifier = normalizeDigits(String(body?.identifier ?? "")).trim();
  const code = normalizeDigits(String(body?.code ?? "")).trim();

  if (!identifier || !validIdentifier(identifier)) {
    return NextResponse.json(
      { ok: false, error: "شماره موبایل (۰۹xxxxxxxxx) یا ایمیل معتبر الزامی است." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";
  // نشست مرورگر برای کول‌داون تدریجی پیامک (IP + کوکی — دورزدن سخت‌تر)
  const dev = smsDevice(req);
  const ban = ipBanStatus(ip);
  if (ban.banned) return bannedResponse(ban.retryAfterSec);

  /* ── مرحلهٔ ۲ — تأیید کد و صدور نشست ── */
  if (code) {
    const rl = rateLimit(`otpver:${identifier}`, 10, 5 * 60_000);
    if (!rl.ok) {
      return NextResponse.json(
        { ok: false, error: `تلاش‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.` },
        { status: 429 }
      );
    }

    /* مسیر ۱ — کد آفلاین اپلیکیشن احراز هویت (TOTP):
     * هر حساب فعالِ دارای اپلیکیشن (با رمز یا بدون رمز)؛ بدون نیاز به پیامک قبلی.
     * اگر تطبیق نکرد، بی‌صدا به مسیر کد پیامکی می‌رود (پیام خطا یکسان می‌ماند). */
    const totpMember = await findMemberByIdentifier(identifier);
    if (
      totpMember &&
      totpMember.isActive !== false &&
      totpMember.otpEnabled &&
      isValidTotpSecret(totpMember.otpSecret)
    ) {
      const v = verifyTotp(totpMember.otpSecret, code, { lastStep: totpMember.otpLastStep });
      if (v.ok) {
        // مصرف اتمیک گام — درخواست موازی دیگر با همین کد رد می‌شود (۲-۱)
        if (!(await consumeTotpStep(totpMember.id, v.step))) {
          await logAuthAttempt({ event: "otp-verify", method: "totp", username: identifier, success: false, reason: "گام TOTP هم‌زمان توسط درخواست دیگری مصرف شد", ip, userAgent });
          return NextResponse.json(
            { ok: false, error: "این کد همین حالا استفاده شد — چند لحظه بعد کد تازه را وارد کنید." },
            { status: 401 }
          );
        }
        await logAuthAttempt({
          event: "otp-verify",
          method: "totp",
          username: identifier,
          success: true,
          reason: isPanelRole(totpMember.role) ? "ورود موفق با کد آفلاین اپلیکیشن (پنل)" : "ورود موفق با کد آفلاین اپلیکیشن",
          ip,
          userAgent,
          role: totpMember.role,
        });
        /* ورود دو مرحله‌ای — کد درست بود؛ عامل دوم (رمز عبور) مانده.
         * نشست ساخته نمی‌شود؛ توکن کوتاه‌عمر برمی‌گردد. */
        if (totpMember.twoFactorEnabled) {
          await logAuthAttempt({ event: "login-2fa", method: "totp", username: identifier, success: true, reason: "کد آفلاین درست — در انتظار رمز عبور (مرحلهٔ ۲)", ip, userAgent, role: totpMember.role });
          return NextResponse.json({ ok: true, requires2fa: true, needs: "password", token: signPending2fa(totpMember, "password") });
        }
        const res = NextResponse.json({
          ok: true,
          user: publicUser(totpMember),
          isPanel: isPanelRole(totpMember.role),
        });
        res.cookies.set(await createSession(totpMember, { ip, userAgent }));
        return res;
      }
    }

    /* مسیرهای ۲ و ۳ — چالش پیامکی (TOTPِ پیامک‌شده یا کد تصادفی) */
    let result;
    try {
      result = await verifyOtp(identifier, code);
    } catch {
      return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
    }
    if (!result.ok) {
      addHit(`loginfail:${ip}`, 15 * 60_000);
      await logAuthAttempt({
        event: "otp-verify",
        method: "otp",
        username: identifier,
        success: false,
        reason: result.reason === "too_many_attempts" ? "تلاش‌های بیش از حد روی کد" : result.reason === "reused" ? "کد هم‌زمان توسط درخواست دیگری مصرف شد" : "کد اشتباه یا منقضی",
        ip,
        userAgent,
      });
      if (result.reason === "too_many_attempts") {
        return NextResponse.json(
          { ok: false, error: "تعداد تلاش‌ها بیش از حد مجاز بود؛ کد جدید بگیرید." },
          { status: 429 }
        );
      }
      if (result.reason === "reused") {
        return NextResponse.json(
          { ok: false, error: "این کد همین حالا استفاده شد — کد تازه بگیرید." },
          { status: 401 }
        );
      }
      return NextResponse.json(
        { ok: false, error: "کد واردشده صحیح نیست یا منقضی شده است." },
        { status: 401 }
      );
    }

    const member = await findMemberByIdentifier(identifier);
    if (!member) {
      // فقط اگر حساب میان دو مرحله حذف شده باشد ممکن است رخ دهد
      await logAuthAttempt({ event: "otp-verify", method: "otp", username: identifier, success: false, reason: "حساب یافت نشد", ip, userAgent });
      return NextResponse.json(
        { ok: false, error: "حسابی با این شماره/ایمیل یافت نشد." },
        { status: 404 }
      );
    }
    if (member.isActive === false) {
      await logAuthAttempt({ event: "otp-verify", method: "otp", username: identifier, success: false, reason: "حساب غیرفعال", ip, userAgent });
      return NextResponse.json(
        { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
        { status: 403 }
      );
    }

    await logAuthAttempt({
      event: "otp-verify",
      method: "otp",
      username: identifier,
      success: true,
      reason: isPanelRole(member.role) ? "ورود موفق با کد (پنل)" : "ورود موفق با کد",
      ip,
      userAgent,
      role: member.role,
    });
    /* ورود دو مرحله‌ای — کد پیامکی درست بود؛ عامل دوم (رمز عبور) مانده.
     * چالش پیامکی همین حالا مصرف شده؛ نشست فقط بعد از رمز درست ساخته می‌شود. */
    if (member.twoFactorEnabled) {
      await logAuthAttempt({ event: "login-2fa", method: "otp", username: identifier, success: true, reason: "کد پیامکی درست — در انتظار رمز عبور (مرحلهٔ ۲)", ip, userAgent, role: member.role });
      return NextResponse.json({ ok: true, requires2fa: true, needs: "password", token: signPending2fa(member, "password") });
    }
    const res = NextResponse.json({ ok: true, user: publicUser(member), isPanel: isPanelRole(member.role) });
    res.cookies.set(await createSession(member, { ip, userAgent }));
    return res;
  }

  /* ── مرحلهٔ ۱ — درخواست کد ── */
  // کاوش انبوه شناسه‌ها از یک IP (حتی ناموفق) → کپچا
  if (countHits(`otpreq-ip:${ip}`, 10 * 60_000) >= 10 && !checkCaptcha(body?.captcha)) {
    addHit(`otpreq-ip:${ip}`, 10 * 60_000);
    return captchaResponse();
  }
  addHit(`otpreq-ip:${ip}`, 10 * 60_000);

  const member = await findMemberByIdentifier(identifier);
  if (!member) {
    await logAuthAttempt({ event: "otp-request", method: "otp", username: identifier, success: false, reason: "حسابی یافت نشد — تلاش برای ورود بدون ثبت‌نام", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: "حسابی با این شماره/ایمیل یافت نشد — ابتدا ثبت‌نام کنید." },
      { status: 404 }
    );
  }
  if (member.isActive === false) {
    await logAuthAttempt({ event: "otp-request", method: "otp", username: identifier, success: false, reason: "حساب غیرفعال", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
      { status: 403 }
    );
  }
  // حساب‌های رمزدار هم می‌توانند کد بگیرند — انتخاب روش ورود با کاربر است

  // مقصد SMS همیشه شماره موبایل است (ایمیلِ شناسه → موبایل همان حساب)
  const destPhone = isValidPhone(identifier)
    ? identifier
    : normalizeDigits(member.phone ?? "").trim();
  if (!isValidPhone(destPhone)) {
    return NextResponse.json(
      { ok: false, error: "کد فقط به شماره موبایل ارسال می‌شود — شماره‌ای برای این حساب ثبت نشده است." },
      { status: 400 }
    );
  }

  // کول‌داون تدریجی ارسال پیامک (IP + نشست): ۱/۲/۳/۴+ ارسال ← ۱/۳/۵/۳۰ دقیقه صبر.
  // جایگزین شمارندهٔ قدیمی «۳ ارسال/۱۰ دقیقه → کپچا» شد (سیاست ۲۰۲۶-۱۱-۰۸).
  const smsGate = smsCooldownGate(ip, dev);
  if (smsGate) return smsGate;
  // الگوی بمبر: شماره‌های یکتای زیاد از یک IP در ۲۴ ساعت
  if (addUniqueHit(`smsvictims:${ip}`, destPhone, 24 * 60 * 60_000) > 8) {
    banIp(ip, 60 * 60_000);
    return bannedResponse(3600);
  }

  const useTotp = member.otpEnabled && isValidTotpSecret(member.otpSecret);
  if (!useTotp) {
    // سقف روزانهٔ هر شناسه (DB — حتی با ری‌استارت سرور پابرجاست)
    const dayCount = await db.otpChallenge.count({
      where: {
        identifierKey: otpIdentifierKey(identifier),
        createdAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) },
      },
    });
    if (dayCount >= 10) {
      return NextResponse.json(
        { ok: false, error: "سقف روزانهٔ ارسال کد برای این شماره تمام شده است؛ فردا تلاش کنید." },
        { status: 429 }
      );
    }
  }

  const rl = rateLimit(`otpreq:${identifier}`, 5, 10 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: `درخواست‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` },
      { status: 429 }
    );
  }

  let delivered: Delivery;
  if (useTotp) {
    /* مسیر کد آفلاین: پیامک همان کد لحظه‌ای اپلیکیشن را می‌فرستد —
     * چالش DB لازم نیست (اعتبار از ساعت می‌آید) و مصرفِ هر گام در
     * تأیید روی otpLastStep قفل می‌شود.
     * پیامک تحویل نشد؟ کاربرِ اپلیکیشن کدش را آفلاین دارد — با پاسخ
     * ok + smsFailed صفحهٔ واردکردن کد باز می‌ماند تا کد اپلیکیشن را
     * بزند. احراز هویت همان TOTP است (پیامک فقط مجرای تحویل بود)،
     * پس هیچ امنیتی تضعیف نمی‌شود. */
    const codeNow = currentTotp(member.otpSecret);
    delivered = (await canDeliverSms()) ? await deliverOtp(destPhone, codeNow, "۲") : "none";
    if (delivered === "failed" || delivered === "none") {
      await logAuthAttempt({
        event: "otp-request",
        method: "otp",
        username: identifier,
        success: false,
        reason: delivered === "failed" ? "ارسال پیامک ناموفق بود — ادامه با کد آفلاین اپلیکیشن" : "سرویس پیامک تنظیم نیست — ادامه با کد آفلاین اپلیکیشن",
        ip,
        userAgent,
      });
      return withSmsDevice(
        NextResponse.json({ ok: true, delivered, totp: true, smsFailed: true, expiresInSec: 120 }),
        dev
      );
    }
    smsCooldownRecord(ip, dev);
    await logAuthAttempt({
      event: "otp-request",
      method: "otp",
      username: identifier,
      success: true,
      reason: `کد یکبارمصرف (همان کد اپلیکیشن) ارسال شد (${delivered === "sms" ? "پیامک" : delivered === "dev-log" ? "لاگ توسعه" : delivered})`,
      ip,
      userAgent,
    });
    return withSmsDevice(NextResponse.json({ ok: true, delivered, totp: true, expiresInSec: 120 }), dev);
  }

  /* کاربر بدون اپلیکیشن: کد تصادفی فقط از مجرای پیامک به دستش می‌رسد —
   * بدون سرویس کارا، نمایش صفحهٔ کد فقط انتظار بی‌نتیجه می‌سازد؛ همان خطای
   * روشن قبلی می‌ماند و رکورد چالش بی‌مصرف هم ساخته نمی‌شود. */
  if (!(await canDeliverSms())) {
    return NextResponse.json(
      { ok: false, error: "سرویس پیامک تنظیم نشده است — از ورود با رمز عبور استفاده کنید یا با گروه تماس بگیرید." },
      { status: 503 }
    );
  }

  let issued;
  try {
    issued = await issueOtp(identifier);
  } catch (e) {
    if (e instanceof OtpError) {
      if (e.code === "cooldown") {
        return NextResponse.json(
          { ok: false, error: `کد قبلاً ارسال شده؛ ${e.retryAfterSec} ثانیه دیگر برای ارسال مجدد تلاش کنید.` },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { ok: false, error: "تعداد درخواست‌های کد بیش از حد مجاز است؛ بعداً تلاش کنید." },
        { status: 429 }
      );
    }
    return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
  }

  delivered = await deliverOtp(destPhone, issued.code, "۵");
  if (delivered === "failed") {
    await logAuthAttempt({ event: "otp-request", method: "otp", username: identifier, success: false, reason: "ارسال پیامک کد ناموفق بود", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: "ارسال پیامک ناموفق بود؛ با گروه تماس بگیرید." },
      { status: 503 }
    );
  }
  if (delivered === "none") {
    return NextResponse.json(
      { ok: false, error: "سرویس پیامک تنظیم نشده است — از ورود با رمز عبور استفاده کنید یا با گروه تماس بگیرید." },
      { status: 503 }
    );
  }
  smsCooldownRecord(ip, dev);
  await logAuthAttempt({
    event: "otp-request",
    method: "otp",
    username: identifier,
    success: true,
    reason: `کد یکبارمصرف ارسال شد (${delivered === "sms" ? "پیامک" : delivered === "dev-log" ? "لاگ توسعه" : delivered})`,
    ip,
    userAgent,
  });
  return withSmsDevice(NextResponse.json({ ok: true, delivered, expiresInSec: issued.expiresInSec }), dev);
}

type Delivery = "sms" | "dev-log" | "failed" | "none";

async function canDeliverSms(): Promise<boolean> {
  try {
    const { sms } = await getMessagingConfig();
    if (sms.enabled) return true;
  } catch {
    /* DB unavailable → fall through */
  }
  if (process.env.SMS_WEBHOOK_URL?.trim()) return true;
  return process.env.NODE_ENV !== "production";
}

/**
 * تحویل کد فقط از مجرای خارج از HTTP:
 * ۱) پنل پیامک تنظیمات سایت (روش اصلی) ۲) SMS_WEBHOOK_URL قدیمی
 * ۳) فقط در غیر-production: لاگ سرور ۴) در production بدون سرویس: هیچی.
 * validityFa = دقیقه‌های اعتبار برای متن قالب (۵ برای کد تصادفی، ۲ برای TOTP).
 */
async function deliverOtp(phone: string, code: string, validityFa: string): Promise<Delivery> {
  // قالب پیامک از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها) خوانده می‌شود
  const message = (await renderSecurityMessage("otp-login", code, validityFa)).sms;
  // هر مسیر تحویل در لاگ پیامک‌ها ثبت می‌شود (هر پیامکِ ارسالی باید در لاگ بیفتد)
  try {
    const { sms } = await getMessagingConfig();
    if (sms.enabled) {
      const r = await sendSms({ to: phone, message, section: "ورود با کد یکبارمصرف" });
      return r.ok ? "sms" : "failed";
    }
  } catch {
    await logMessageSend({
      channel: "sms",
      section: "ورود با کد یکبارمصرف",
      destination: phone,
      body: message,
      status: "failed",
      error: "خطای خواندن پیکربندی پیامک",
    });
    return "failed";
  }
  const webhook = process.env.SMS_WEBHOOK_URL?.trim();
  if (webhook) {
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      const apiKey = process.env.SMS_API_KEY?.trim();
      if (apiKey) headers.authorization = `Bearer ${apiKey}`;
      await fetch(webhook, {
        method: "POST",
        headers,
        body: JSON.stringify({ to: phone, message }),
        signal: AbortSignal.timeout(8000),
      });
      await logMessageSend({
        channel: "sms",
        section: "ورود با کد یکبارمصرف (وب‌هوک)",
        destination: phone,
        body: message,
        status: "sent",
      });
      return "sms";
    } catch {
      await logMessageSend({
        channel: "sms",
        section: "ورود با کد یکبارمصرف (وب‌هوک)",
        destination: phone,
        body: message,
        status: "failed",
        error: "ارسال از وب‌هوک ناموفق بود",
      });
      return "none"; // ارسال ناموفق — کد در هیچ پاسخی افشا نمی‌شود
    }
  }
  if (process.env.NODE_ENV !== "production") {
    console.log(`[otp] DEV-ONLY login code for ${phone}: ${code}`);
    await logMessageSend({
      channel: "sms",
      section: "ورود با کد یکبارمصرف",
      destination: phone,
      body: message,
      status: "skipped",
      error: "حالت توسعه — کد فقط در لاگ سرور",
    });
    return "dev-log";
  }
  return "none";
}

/** فرم عمومی کاربر برای پاسخ ورود (بدون داده‌های حساس). */
function publicUser(member: {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  bio: string;
  isActive: boolean;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  passwordHash: string;
  label: string;
  labelColor: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  notifyNewProgram: boolean;
  notifyNewProgramSms: boolean;
  notifyReminder: boolean;
}) {
  return {
    id: member.id,
    fullName: member.fullName,
    firstName: member.firstName,
    lastName: member.lastName,
    bio: member.bio,
    isActive: member.isActive,
    email: member.email,
    phone: member.phone,
    role: member.role,
    avatar: member.avatar,
    hasPassword: member.passwordHash !== "",
    label: member.label,
    labelColor: member.labelColor,
    phoneVerified: member.phoneVerified,
    emailVerified: member.emailVerified,
    notifyNewProgram: member.notifyNewProgram,
    notifyNewProgramSms: member.notifyNewProgramSms,
    notifyReminder: member.notifyReminder,
  };
}
