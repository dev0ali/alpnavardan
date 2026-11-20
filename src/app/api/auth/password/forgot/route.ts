import { NextRequest, NextResponse } from "next/server";
import { findMemberByIdentifier } from "@/lib/auth";
import { getClientIp } from "@/lib/client-ip";
import { addHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";
import { verifyCaptcha } from "@/lib/captcha";
import { issueResetCode, RESET_TTL_SEC } from "@/lib/password-reset";
import { sendMail } from "@/lib/messaging";
import { renderSecurityMessage } from "@/lib/notify-dispatch";
import { db } from "@/lib/db";
import { isValidEmail, normalizeDigits } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/password/forgot — {email, captcha?} → کد ۸ رقمی ایمیلی (عمر ۱۵ دقیقه).
 *
 * ضد سوءاستفاده (یادداشت امنیتی ۱):
 * - شمارش ارسال‌ها به‌ازای IP در پنجرهٔ ۱ ساعته: تلاش ۱ و ۲ آزاد، ۳ تا ۵ فقط
 *   با کپچای معتبر، تلاش ۶ → بن ۱ ساعتهٔ IP.
 * - سقف ساعتی ۵ چالش برای هر ایمیل (DB) — صندوق قربانی بمباران نمی‌شود؛ مازاد
 *   بی‌صدا drops می‌شود ولی پاسخ موفق‌نماست (عدم افشای وضعیت).
 * - پاسخ همیشه موفق‌نماست (حتی اگر حسابی نباشد) تا ایمیل‌ها قابل شمارش نباشند.
 */

const WINDOW_MS = 60 * 60_000;
const FREE_ATTEMPTS = 2;
const BAN_AT = 6;

type CaptchaInput = { token?: string; answer?: string };

function needCaptchaResponse() {
  return NextResponse.json(
    { ok: false, error: "برای ادامه، کد امنیتی تصویری را وارد کنید.", captchaRequired: true },
    { status: 429 }
  );
}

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

const GENERIC_OK = "اگر حسابی با این ایمیل باشد، کد ۸ رقمی بازیابی ارسال شد.";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { email?: string; captcha?: CaptchaInput }
    | null;
  const email = normalizeDigits(String(body?.email ?? "")).trim().toLowerCase();
  if (!email || !isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "ایمیل معتبر وارد کنید." }, { status: 400 });
  }

  const ip = getClientIp(req);
  const ban = ipBanStatus(ip);
  if (ban.banned) return bannedResponse(ban.retryAfterSec);

  const prior = countHits(`mailsend:${ip}`, WINDOW_MS);
  if (prior >= BAN_AT - 1) {
    banIp(ip, 60 * 60_000);
    return bannedResponse(3600);
  }
  if (prior >= FREE_ATTEMPTS) {
    const c = body?.captcha;
    if (!c?.token || !c?.answer || !verifyCaptcha(c.token, c.answer).ok) {
      return needCaptchaResponse();
    }
  }
  addHit(`mailsend:${ip}`, WINDOW_MS);

  const member = await findMemberByIdentifier(email);
  // حساب نیست یا غیرفعال: همان پاسخ موفق‌نما، بدون ارسال و بدون افشا
  if (!member || member.isActive === false) {
    return NextResponse.json({ ok: true, message: GENERIC_OK, expiresInSec: RESET_TTL_SEC });
  }

  // سقف ساعتی هر ایمیل — مازاد بی‌صدا رها می‌شود (محافظت از صندوق قربانی)
  const hourCount = await db.passwordResetChallenge.count({
    where: { emailKey: email, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (hourCount >= 5) {
    return NextResponse.json({ ok: true, message: GENERIC_OK, expiresInSec: RESET_TTL_SEC });
  }

  let issued;
  try {
    issued = await issueResetCode(email);
  } catch {
    return NextResponse.json({ ok: true, message: GENERIC_OK, expiresInSec: RESET_TTL_SEC });
  }

  // قالب ایمیل از باکس «نوع ارسال پیام‌ها» + قالب HTML ایمیل (تنظیمات)
  const tpl = await renderSecurityMessage("password-reset", issued.code, "۱۵", 8);
  const result = await sendMail({
    to: email,
    subject: tpl.title,
    text: tpl.body,
    html: tpl.html,
    section: "بازیابی رمز عبور",
  });
  if (!result.ok && !result.skipped) {
    return NextResponse.json({ ok: false, error: result.message }, { status: 503 });
  }
  if (!result.ok && result.skipped && process.env.NODE_ENV !== "production") {
    // حالت توسعه بدون SMTP — کد فقط در لاگ سرور (هم‌خانوادهٔ رفتار OTP)
    console.log(`[password-reset] DEV-ONLY reset code for ${email}: ${issued.code}`);
    return NextResponse.json({ ok: true, message: GENERIC_OK, expiresInSec: issued.expiresInSec });
  }
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: "سرویس ایمیل فعال نیست؛ با گروه تماس بگیرید." },
      { status: 503 }
    );
  }
  return NextResponse.json({ ok: true, message: GENERIC_OK, expiresInSec: issued.expiresInSec });
}
