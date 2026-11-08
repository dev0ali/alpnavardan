import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { getSessionSecret } from "@/lib/auth";

/**
 * ورود با کد یک‌بارمصرف — پیاده‌سازی واقعی سمت سرور (جایگزین کد نمایشی ۱۲۳۴
 * که سمت کلاینت بررسی می‌شد و تصاحب حساب را ممکن می‌کرد):
 * - کد ۶ رقمی تصادفی با randomInt رمزنگارانه، عمر ۵ دقیقه.
 * - فقط هش HMAC-SHA256(code, AUTH_SECRET) در دیتابیس ذخیره می‌شود — خودِ کد
 *   هرگز ذخیره/لاگ/برنگشت نمی‌شود (به‌جز ارسال به سرویس پیامک یا لاگ توسعه).
 * - هر چالش حداکثر OTP_MAX_ATTEMPTS تلاش دارد و فقط یک‌بار مصرف است.
 * - فاصلهٔ ارسال مجدد OTP_RESEND_COOLDOWN_SEC + سقف ساعتی برای هر شناسه.
 */

export const OTP_TTL_SEC = 5 * 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SEC = 60;
const OTP_HOURLY_CAP = 5;

export type OtpErrorCode =
  | "cooldown"
  | "too_many_requests"
  | "no_active"
  | "expired"
  | "too_many_attempts"
  | "invalid";

export class OtpError extends Error {
  constructor(
    public code: OtpErrorCode,
    public retryAfterSec = 0
  ) {
    super(`otp:${code}`);
  }
}

/** کلید یکنواخت شناسه — ایمیل case-insensitive، موبایل با ارقام لاتین. */
export function otpIdentifierKey(identifier: string): string {
  const v = identifier.trim();
  return v.includes("@") ? v.toLowerCase() : v;
}

function hashCode(code: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(`alpnavardan-otp:${code}`)
    .digest("hex");
}

/**
 * ساخت چالش جدید — کد به فراخوان برمی‌گردد تا «فقط» از مجرای ارسال (پیامک یا
 * لاگ توسعه) تحویل شود؛ هرگز در پاسخ HTTP قرار نمی‌گیرد.
 */
export async function issueOtp(identifier: string): Promise<{ code: string; expiresInSec: number }> {
  const key = otpIdentifierKey(identifier);
  const now = new Date();

  const recent = await db.otpChallenge.findFirst({
    where: {
      identifierKey: key,
      createdAt: { gt: new Date(now.getTime() - OTP_RESEND_COOLDOWN_SEC * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((recent.createdAt.getTime() + OTP_RESEND_COOLDOWN_SEC * 1000 - now.getTime()) / 1000)
    );
    throw new OtpError("cooldown", retryAfterSec);
  }

  const hourCount = await db.otpChallenge.count({
    where: { identifierKey: key, createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } },
  });
  if (hourCount >= OTP_HOURLY_CAP) {
    throw new OtpError("too_many_requests", 3600);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.otpChallenge.create({
    data: {
      identifierKey: key,
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + OTP_TTL_SEC * 1000),
    },
  });
  return { code, expiresInSec: OTP_TTL_SEC };
}

export type OtpVerifyResult =
  | { ok: true }
  | { ok: false; reason: "no_active" | "expired" | "too_many_attempts" | "invalid" | "reused" };

/** تطبیق کد با آخرین چالش فعال شناسه — تک‌مصرف، سقف‌دار و مقاوم به موازی‌سازی.
 *
 * پچ ۲۰۲۶-۱۱-۰۸ (۲-۱ گزارش بررسی) — دو درخواست هم‌زمان دیگر نمی‌توانند
 * هر دو از یک کد عبور کنند:
 *  ۱) افزایش شمارندهٔ تلاش با updateMany مشروط (consumedAt IS NULL و
 *     attempts < سقف) — فقط درخواستی که رکورد را واقعاً تغییر داد اجازهٔ
 *     مقایسه دارد؛ سقف هم با موازی‌سازی قابل دور زدن نیست.
 *  ۲) مصرف نهایی هم updateMany مشروط به consumedAt IS NULL است — فقط
 *     یک درخواست موازی count=1 می‌گیرد و برنده می‌شود؛ بقیه «reused» می‌گیرند. */
export async function verifyOtp(identifier: string, code: string): Promise<OtpVerifyResult> {
  const key = otpIdentifierKey(identifier);
  const now = new Date();

  const challenge = await db.otpChallenge.findFirst({
    where: { identifierKey: key, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge) return { ok: false, reason: "no_active" };

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    await db.otpChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
    return { ok: false, reason: "too_many_attempts" };
  }

  // شمارندهٔ تلاش «قبل از» مقایسه و به‌صورت اتمیک ثبت می‌شود — درخواست‌های
  // موازی نتوانند بیش از سقف، کد را امتحان کنند.
  const claimed = await db.otpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return { ok: false, reason: "too_many_attempts" };

  const a = Buffer.from(hashCode(code), "hex");
  const b = Buffer.from(challenge.codeHash, "hex");
  const match = a.length === b.length && timingSafeEqual(a, b);
  if (!match) {
    const attempts = challenge.attempts + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await db.otpChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
      return { ok: false, reason: "too_many_attempts" };
    }
    return { ok: false, reason: "invalid" };
  }

  // مصرف اتمیک — فقط نخستین درخواستِ موازی برنده است؛ بقیه کد را مصرف‌شده می‌بینند
  const consumed = await db.otpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count !== 1) return { ok: false, reason: "reused" };
  return { ok: true };
}
