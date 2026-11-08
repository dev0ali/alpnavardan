import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getClientIp } from "@/lib/client-ip";
import { addUniqueHit, banIp } from "@/lib/abuse";
import { smsCooldownGate, smsCooldownRecord, smsDevice, withSmsDevice } from "@/lib/sms-cooldown";
import { issueVerifyCode, VerifyError, VERIFY_TTL_SEC } from "@/lib/verify";
import { sendSms } from "@/lib/messaging";
import { renderSecurityMessage } from "@/lib/notify-dispatch";
import { isValidPhone, normalizeDigits, toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/phone/request — {phone, captcha?} → کد ۶ رقمی پیامکی (۱۰ دقیقه).
 * نشست معتبر الزامی است. شماره نباید متعلق به حساب دیگری باشد.
 * سیاست ضد بمبر با مسیرهای OTP مشترک: کول‌داون تدریجی IP + نشست + سقف روزانه + شماره‌های یکتا.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as
    | { phone?: string; captcha?: { token?: string; answer?: string } }
    | null;
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, error: "شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است." }, { status: 400 });
  }

  const ip = getClientIp(req);
  // کول‌داون تدریجی پیامک (IP + نشست مرورگر) — شمارنده با مسیرهای ورود/ثبت‌نام مشترک است
  const dev = smsDevice(req);
  const gate = smsCooldownGate(ip, dev);
  if (gate) return gate;

  // شماره نباید متعلق به حساب دیگری باشد (تغییر شمارهٔ خودِ کاربر با کد تازه آزاد است)

  const taken = await db.member.findFirst({ where: { phone }, select: { id: true } });
  if (taken && taken.id !== session.id) {
    return NextResponse.json({ ok: false, error: "این شماره به حساب دیگری تعلق دارد." }, { status: 409 });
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

  // قالب پیامک از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها)
  const tpl = await renderSecurityMessage("phone-verify", issued.code, "۱۰");
  const result = await sendSms({
    to: phone,
    message: tpl.sms,
    section: "تایید شماره موبایل",
  });
  if (result.ok) {
    smsCooldownRecord(ip, dev);
    return withSmsDevice(NextResponse.json({ ok: true, expiresInSec: VERIFY_TTL_SEC }), dev);
  }
  if (result.skipped && process.env.NODE_ENV !== "production") {
    console.log(`[verify] DEV-ONLY phone code for ${phone}: ${issued.code}`);
    smsCooldownRecord(ip, dev);
    return withSmsDevice(NextResponse.json({ ok: true, expiresInSec: VERIFY_TTL_SEC }), dev);
  }
  return NextResponse.json({ ok: false, error: result.message }, { status: 503 });
}
