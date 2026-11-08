import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isValidPhone, normalizeDigits, toFa } from "@/lib/fa";
import { getClientIp } from "@/lib/client-ip";
import { addUniqueHit, banIp } from "@/lib/abuse";
import { smsCooldownGate, smsCooldownRecord, smsDevice, withSmsDevice } from "@/lib/sms-cooldown";
import { issueVerifyCode, VerifyError, VERIFY_TTL_SEC } from "@/lib/verify";
import { sendSms } from "@/lib/messaging";
import { renderSecurityMessage } from "@/lib/notify-dispatch";
import { logAuthAttempt } from "@/lib/auth-log";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register/code — {phone, captcha?} → کد ۶ رقمی پیامکی (۱۰ دقیقه).
 *
 * مرحلهٔ اول ثبت‌نام با شماره موبایل (نکتهٔ امنیتی صاحب سایت): مالکیت شماره
 * باید پیش از ساخت حساب با پیامک احراز شود — همان چالش verify با kind=phone،
 * پس با کدهای تغییر شماره در تنظیمات هم‌جنس و سقف‌دار است.
 * فقط برای شماره‌های «ثبت‌نشده» کد می‌فرستد (شمارهٔ دارای حساب → خطای ۴۰۹).
 * سیاست ضد بمبر مشترک با مسیرهای دیگر پیامک: کول‌داون تدریجی IP + نشست
 * (۱/۲/۳/۴+ ارسال ← ۱/۳/۵/۳۰ دقیقه صبر) + سقف روزانهٔ هر شماره + شماره‌های یکتا.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { phone?: string; captcha?: { token?: string; answer?: string } }
    | null;
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  if (!isValidPhone(phone)) {
    return NextResponse.json(
      { ok: false, error: "شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";
  // کول‌داون تدریجی پیامک (IP + نشست مرورگر) — شمارنده با مسیر ورود مشترک است
  const dev = smsDevice(req);
  const gate = smsCooldownGate(ip, dev);
  if (gate) return gate;

  // شمارهٔ دارای حساب → کد ثبت‌نام نمی‌خواهد؛ باید وارد شود
  const taken = await db.member.findFirst({ where: { phone }, select: { id: true } });
  if (taken) {
    await logAuthAttempt({ event: "register-code", method: "password", username: phone, success: false, reason: "شماره قبلاً ثبت‌نام کرده بود", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: "با این شماره قبلاً حساب ساخته شده است — وارد شوید یا از بازیابی رمز استفاده کنید." },
      { status: 409 }
    );
  }

  if (addUniqueHit(`smsvictims:${ip}`, phone, 24 * 60 * 60_000) > 8) {
    banIp(ip, 60 * 60_000);
    return NextResponse.json(
      { ok: false, error: "فعالیت مشکوک؛ دسترسی شما محدود شد.", banned: true, retryAfterSec: 3600 },
      { status: 403 }
    );
  }
  const dayCount = await db.verifyChallenge.count({
    where: { kind: "phone", targetKey: phone, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } },
  });
  if (dayCount >= 10) {
    return NextResponse.json(
      { ok: false, error: "سقف روزانهٔ ارسال کد برای این شماره تمام شده است." },
      { status: 429 }
    );
  }

  let issued;
  try {
    issued = await issueVerifyCode("phone", phone);
  } catch (e) {
    if (e instanceof VerifyError) {
      return NextResponse.json(
        {
          ok: false,
          error:
            e.code === "cooldown"
              ? `کد قبلاً ارسال شده؛ ${toFa(e.retryAfterSec)} ثانیه دیگر تلاش کنید.`
              : "تعداد درخواست‌ها زیاد است؛ بعداً تلاش کنید.",
        },
        { status: 429 }
      );
    }
    return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
  }

  // قالب پیامک از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها) — همان قالب تأیید شماره
  const tpl = await renderSecurityMessage("phone-verify", issued.code, "۱۰");
  const result = await sendSms({
    to: phone,
    message: tpl.sms,
    section: "کد تأیید ثبت‌نام",
  });
  if (result.ok) {
    smsCooldownRecord(ip, dev);
    await logAuthAttempt({ event: "register-code", method: "password", username: phone, success: true, reason: "کد تأیید ثبت‌نام پیامک شد", ip, userAgent });
    return withSmsDevice(NextResponse.json({ ok: true, expiresInSec: VERIFY_TTL_SEC }), dev);
  }
  if (result.skipped && process.env.NODE_ENV !== "production") {
    console.log(`[register] DEV-ONLY signup code for ${phone}: ${issued.code}`);
    smsCooldownRecord(ip, dev);
    await logAuthAttempt({ event: "register-code", method: "password", username: phone, success: true, reason: "کد فقط در لاگ توسعه (سرویس پیامک تنظیم نیست)", ip, userAgent });
    return withSmsDevice(NextResponse.json({ ok: true, expiresInSec: VERIFY_TTL_SEC }), dev);
  }
  await logAuthAttempt({ event: "register-code", method: "password", username: phone, success: false, reason: "ارسال پیامک ناموفق بود", ip, userAgent });
  return NextResponse.json({ ok: false, error: result.message }, { status: 503 });
}
