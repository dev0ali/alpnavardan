import { NextResponse } from "next/server";
import { addHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";
import { verifyCaptcha } from "@/lib/captcha";

/**
 * دروازهٔ مشترک ارسال کد تأیید ایمیل — همان سیاست ضد اسپم مسیرهای عمومی:
 * ۳ ارسال آزاد، ۴ و ۵ فقط با کپچا، ۶ → بن ۱ ساعتهٔ IP.
 * سطل شمارش با مسیر فراموشی رمز مشترک است (یک استخر ضد بمبر برای هر IP).
 *
 * توجه: مسیرهای پیامک (ورود با کد / ثبت‌نام / تأیید شماره) از سیاست جدید
 * «کول‌داون تدریجی» در src/lib/sms-cooldown.ts استفاده می‌کنند (۱/۲/۳/۴+ ارسال
 * ← ۱/۳/۵/۳۰ دقیقه صبر، به‌ازای IP + نشست مرورگر) و دیگر از این دروازه رد نمی‌شوند.
 */
export function sendGate(opts: {
  bucket: "otpsend" | "mailsend";
  windowMs: number;
  ip: string;
  captcha?: { token?: string; answer?: string };
}): NextResponse | null {
  const key = `${opts.bucket}:${opts.ip}`;
  const ban = ipBanStatus(opts.ip);
  if (ban.banned) {
    return NextResponse.json(
      {
        ok: false,
        error: `فعالیت مشکوک؛ دسترسی شما تا ${ban.retryAfterSec} ثانیهٔ دیگر محدود است.`,
        banned: true,
        retryAfterSec: ban.retryAfterSec,
      },
      { status: 403 }
    );
  }
  const prior = countHits(key, opts.windowMs);
  if (prior >= 5) {
    banIp(opts.ip, 60 * 60_000);
    return NextResponse.json(
      {
        ok: false,
        error: "فعالیت مشکوک؛ دسترسی شما تا ۳۶۰۰ ثانیهٔ دیگر محدود است.",
        banned: true,
        retryAfterSec: 3600,
      },
      { status: 403 }
    );
  }
  const c = opts.captcha;
  if (prior >= 2 && (!c?.token || !c?.answer || !verifyCaptcha(c.token, c.answer).ok)) {
    return NextResponse.json(
      { ok: false, error: "برای ادامه، کد امنیتی تصویری را وارد کنید.", captchaRequired: true },
      { status: 429 }
    );
  }
  addHit(key, opts.windowMs);
  return null;
}
