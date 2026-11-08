import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { getSessionSecret } from "@/lib/auth";

/**
 * بازیابی رمز عبور با کد ۸ رقمی ایمیلی:
 * - کد تصادفی رمزنگارانه، عمر ۱۵ دقیقه، حداکثر ۵ تلاش برای هر کد، تک‌مصرف.
 * - فقط هش HMAC-SHA256(code, AUTH_SECRET) ذخیره می‌شود — خودِ کد هرگز در DB
 *   یا پاسخ HTTP نیست (فقط در ایمیل ارسالی، یا در غیر-production در لاگ توسعه).
 * - سقف ساعتی ۵ چالش برای هر ایمیل (ضد بمباران صندوق قربانی) — جدا از سقف
 *   IP در route (۶ ارسال/ساعت → بن).
 */

export const RESET_TTL_SEC = 15 * 60;
export const RESET_MAX_ATTEMPTS = 5;
const RESET_HOURLY_CAP = 5;

export type ResetErrorCode = "too_many_requests";

export class ResetError extends Error {
  constructor(
    public code: ResetErrorCode,
    public retryAfterSec = 0
  ) {
    super(`reset:${code}`);
  }
}

export function resetEmailKey(email: string): string {
  return email.trim().toLowerCase();
}

function hashCode(code: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(`alpnavardan-reset:${code}`)
    .digest("hex");
}

/** ساخت چالش — کد فقط برای ارسال ایمیلی برمی‌گردد. */
export async function issueResetCode(email: string): Promise<{ code: string; expiresInSec: number }> {
  const key = resetEmailKey(email);
  const now = new Date();

  const hourCount = await db.passwordResetChallenge.count({
    where: { emailKey: key, createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } },
  });
  if (hourCount >= RESET_HOURLY_CAP) {
    throw new ResetError("too_many_requests", 3600);
  }

  const code = String(randomInt(0, 100_000_000)).padStart(8, "0");
  await db.passwordResetChallenge.create({
    data: {
      emailKey: key,
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + RESET_TTL_SEC * 1000),
    },
  });
  return { code, expiresInSec: RESET_TTL_SEC };
}

export type ResetVerifyResult =
  | { ok: true }
  | { ok: false; reason: "no_active" | "too_many_attempts" | "invalid" | "reused" };

/** تطبیق کد با آخرین چالش فعال ایمیل — تک‌مصرف و سقف‌دار. */
export async function verifyResetCode(email: string, code: string): Promise<ResetVerifyResult> {
  const key = resetEmailKey(email);
  const now = new Date();

  const challenge = await db.passwordResetChallenge.findFirst({
    where: { emailKey: key, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  // منقضی/مصرف‌شده = «چالش فعالی نیست» (تفکیک‌ناپذیر برای مهاجم)
  if (!challenge) return { ok: false, reason: "no_active" };

  if (challenge.attempts >= RESET_MAX_ATTEMPTS) {
    await db.passwordResetChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
    return { ok: false, reason: "too_many_attempts" };
  }

  // افزایش اتمیک شمارندهٔ تلاش — فقط درخواستی که رکورد را تغییر داد ادامه می‌دهد
  const claimed = await db.passwordResetChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null, attempts: { lt: RESET_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return { ok: false, reason: "too_many_attempts" };

  const a = Buffer.from(hashCode(code), "hex");
  const b = Buffer.from(challenge.codeHash, "hex");
  const match = a.length === b.length && timingSafeEqual(a, b);
  if (!match) {
    const attempts = challenge.attempts + 1;
    if (attempts >= RESET_MAX_ATTEMPTS) {
      await db.passwordResetChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
      return { ok: false, reason: "too_many_attempts" };
    }
    return { ok: false, reason: "invalid" };
  }

  // مصرف اتمیک — فقط نخستین درخواستِ موازی برنده است
  const consumed = await db.passwordResetChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count !== 1) return { ok: false, reason: "reused" };
  return { ok: true };
}
