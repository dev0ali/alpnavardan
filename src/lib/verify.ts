import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { getSessionSecret } from "@/lib/auth";

/**
 * تأیید مالکیت موبایل/ایمیل در تنظیمات حساب — کد ۶ رقمی با عمر ۱۰ دقیقه.
 * جدا از چالش‌های ورود (OTP) و بازیابی رمز تا کدها قابل تعویض نباشند:
 * کلید جستجو (kind + targetKey) یکتاست و فقط هش HMAC ذخیره می‌شود.
 * سقف: cooldown شصت‌ثانیه‌ای، ۵ چالش در ساعت و ۵ تلاش برای هر کد (تک‌مصرف).
 */

export const VERIFY_TTL_SEC = 10 * 60;
export const VERIFY_MAX_ATTEMPTS = 5;
export const VERIFY_COOLDOWN_SEC = 60;
const VERIFY_HOURLY_CAP = 5;

export type VerifyKind = "phone" | "email";

export type VerifyErrorCode = "cooldown" | "too_many_requests";

export class VerifyError extends Error {
  constructor(
    public code: VerifyErrorCode,
    public retryAfterSec = 0
  ) {
    super(`verify:${code}`);
  }
}

function hashCode(code: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(`alpnavardan-verify:${code}`)
    .digest("hex");
}

/** ساخت چالش — کد فقط برای ارسال (پیامک/ایمیل) برمی‌گردد. */
export async function issueVerifyCode(
  kind: VerifyKind,
  targetKey: string
): Promise<{ code: string; expiresInSec: number }> {
  const now = new Date();

  const recent = await db.verifyChallenge.findFirst({
    where: {
      kind,
      targetKey,
      createdAt: { gt: new Date(now.getTime() - VERIFY_COOLDOWN_SEC * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((recent.createdAt.getTime() + VERIFY_COOLDOWN_SEC * 1000 - now.getTime()) / 1000)
    );
    throw new VerifyError("cooldown", retryAfterSec);
  }

  const hourCount = await db.verifyChallenge.count({
    where: { kind, targetKey, createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } },
  });
  if (hourCount >= VERIFY_HOURLY_CAP) {
    throw new VerifyError("too_many_requests", 3600);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.verifyChallenge.create({
    data: {
      kind,
      targetKey,
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + VERIFY_TTL_SEC * 1000),
    },
  });
  return { code, expiresInSec: VERIFY_TTL_SEC };
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: "no_active" | "too_many_attempts" | "invalid" | "reused" };

/** تطبیق کد با آخرین چالش فعال — تک‌مصرف و سقف‌دار. */
export async function verifyVerifyCode(
  kind: VerifyKind,
  targetKey: string,
  code: string
): Promise<VerifyResult> {
  const now = new Date();

  const challenge = await db.verifyChallenge.findFirst({
    where: { kind, targetKey, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge) return { ok: false, reason: "no_active" };

  if (challenge.attempts >= VERIFY_MAX_ATTEMPTS) {
    await db.verifyChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
    return { ok: false, reason: "too_many_attempts" };
  }

  // افزایش اتمیک شمارندهٔ تلاش — فقط درخواستی که رکورد را تغییر داد ادامه می‌دهد
  const claimed = await db.verifyChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null, attempts: { lt: VERIFY_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return { ok: false, reason: "too_many_attempts" };

  const a = Buffer.from(hashCode(code), "hex");
  const b = Buffer.from(challenge.codeHash, "hex");
  const match = a.length === b.length && timingSafeEqual(a, b);
  if (!match) {
    const attempts = challenge.attempts + 1;
    if (attempts >= VERIFY_MAX_ATTEMPTS) {
      await db.verifyChallenge.updateMany({ where: { id: challenge.id, consumedAt: null }, data: { consumedAt: now } });
      return { ok: false, reason: "too_many_attempts" };
    }
    return { ok: false, reason: "invalid" };
  }

  // مصرف اتمیک — فقط نخستین درخواستِ موازی برنده است
  const consumed = await db.verifyChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: now },
  });
  if (consumed.count !== 1) return { ok: false, reason: "reused" };
  return { ok: true };
}
