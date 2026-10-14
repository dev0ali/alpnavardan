import { NextRequest, NextResponse } from "next/server";
import { findMemberByIdentifier, sessionCookieFor } from "@/lib/auth";
import { issueOtp, verifyOtp, OtpError, otpIdentifierKey } from "@/lib/otp";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeDigits, isValidEmail, isValidPhone } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";
import { getClientIp } from "@/lib/client-ip";
import { addHit, addUniqueHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";
import { verifyCaptcha } from "@/lib/captcha";
import { getMessagingConfig, sendSms } from "@/lib/messaging";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/otp — ورود واقعی با کد یک‌بارمصرف ۶ رقمیِ پیامکی (دو مرحله‌ای).
 *
 * - مرحلهٔ ۱: {identifier} → کد ساخته و فقط به شماره موبایل کاربر SMS می‌شود
 *   (تحویل: پنل پیامک تنظیمات → SMS_WEBHOOK_URL قدیمی → لاگ توسعه → هیچی).
 * - مرحلهٔ ۲: {identifier, code} → تطبیق هش و صدور نشست (فقط حساب‌های بدون رمز).
 *
 * ضد SMS-bomber/spammer (یادداشت امنیتی ۳):
 * - cooldown ۶۰ ثانیه + سقف ساعتی ۵ + سقف روزانهٔ ۱۰ برای هر شماره (DB، ماندگار).
 * - شمارش ارسال به‌ازای IP در ۱۰ دقیقه: ۴ و ۵ فقط با کپچا، ۶ → بن ۱ ساعته.
 * - بیش از ۸ شمارهٔ یکتای مختلف در ۲۴ ساعت از یک IP → بن ۱ ساعته (الگوی بمبر).
 * - کاوش حساب (۴۰۴) هم در شمارندهٔ سبک IP می‌افتد: ۱۰ درخواست/۱۰ دقیقه → کپچا.
 * - کد غلط در تأیید = خطا برای IP (استخر بن ۳ ساعتهٔ ورود).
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
    let result;
    try {
      result = await verifyOtp(identifier, code);
    } catch {
      return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
    }
    if (!result.ok) {
      addHit(`loginfail:${ip}`, 15 * 60_000);
      if (result.reason === "too_many_attempts") {
        return NextResponse.json(
          { ok: false, error: "تعداد تلاش‌ها بیش از حد مجاز بود؛ کد جدید بگیرید." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { ok: false, error: "کد واردشده صحیح نیست یا منقضی شده است." },
        { status: 401 }
      );
    }

    const member = await findMemberByIdentifier(identifier);
    if (!member || member.passwordHash) {
      return NextResponse.json(
        { ok: false, error: "ورود با کد برای این حساب ممکن نیست — از رمز عبور استفاده کنید." },
        { status: 403 }
      );
    }
    if (member.isActive === false) {
      return NextResponse.json(
        { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
        { status: 403 }
      );
    }

    const user = {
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
      hasPassword: false,
      label: member.label,
      labelColor: member.labelColor,
      phoneVerified: member.phoneVerified,
      emailVerified: member.emailVerified,
      notifyNewProgram: member.notifyNewProgram,
      notifyNewProgramSms: member.notifyNewProgramSms,
      notifyReminder: member.notifyReminder,
    };
    const res = NextResponse.json({ ok: true, user, isPanel: isPanelRole(member.role) });
    res.cookies.set(sessionCookieFor(member));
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
    return NextResponse.json(
      { ok: false, error: "حسابی با این شماره/ایمیل یافت نشد — ابتدا ثبت‌نام کنید." },
      { status: 404 }
    );
  }
  if (member.isActive === false) {
    return NextResponse.json(
      { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
      { status: 403 }
    );
  }
  if (member.passwordHash) {
    return NextResponse.json(
      { ok: false, error: "این حساب با رمز عبور محافظت می‌شود — از ورود با رمز عبور استفاده کنید." },
      { status: 403 }
    );
  }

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

  // شمارش ارسال به‌ازای IP: ۴ و ۵ با کپچا، ۶ → بن ۱ ساعته
  const sends = countHits(`otpsend:${ip}`, 10 * 60_000);
  if (sends >= 5) {
    banIp(ip, 60 * 60_000);
    return bannedResponse(3600);
  }
  if (sends >= 3 && !checkCaptcha(body?.captcha)) {
    return captchaResponse();
  }
  // الگوی بمبر: شماره‌های یکتای زیاد از یک IP در ۲۴ ساعت
  if (addUniqueHit(`smsvictims:${ip}`, destPhone, 24 * 60 * 60_000) > 8) {
    banIp(ip, 60 * 60_000);
    return bannedResponse(3600);
  }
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

  const rl = rateLimit(`otpreq:${identifier}`, 5, 10 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: `درخواست‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` },
      { status: 429 }
    );
  }

  // تحویل‌پذیری را «قبل» از ساخت چالش بررسی کن تا در production بدون پیامک،
  // رکورد بی‌مصرف هم ساخته نشود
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

  const delivered = await deliverOtp(destPhone, issued.code);
  if (delivered === "failed") {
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
  addHit(`otpsend:${ip}`, 10 * 60_000);
  return NextResponse.json({ ok: true, delivered, expiresInSec: issued.expiresInSec });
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
 * ۱) پنل پیامک تنظیمات سایت (جدید، روش اصلی) ۲) SMS_WEBHOOK_URL قدیمی
 * ۳) فقط در غیر-production: لاگ سرور ۴) در production بدون سرویس: هیچی.
 */
async function deliverOtp(phone: string, code: string): Promise<Delivery> {
  const message = `کد ورود آلپ نوردان: ${code}\nاعتبار: ۵ دقیقه`;
  try {
    const { sms } = await getMessagingConfig();
    if (sms.enabled) {
      const r = await sendSms({ to: phone, message });
      return r.ok ? "sms" : "failed";
    }
  } catch {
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
      return "sms";
    } catch {
      return "none"; // ارسال ناموفق — کد در هیچ پاسخی افشا نمی‌شود
    }
  }
  if (process.env.NODE_ENV !== "production") {
    console.log(`[otp] DEV-ONLY login code for ${phone}: ${code}`);
    return "dev-log";
  }
  return "none";
}
