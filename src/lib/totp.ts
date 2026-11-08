import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";

/**
 * کد یکبارمصرف آفلاین (TOTP — RFC 6238) برای اپلیکیشن‌های احراز هویت
 * (Google Authenticator، Aegis، FreeOTP و…).
 *
 * «همان الگوریتمِ پیامک»: برای کاربرانی که از تب «امنیت» فعالش کرده‌اند،
 * کدِ پیامکی ورود هم از همین تابع ساخته می‌شود — یعنی کد اپلیکیشن و کد
 * پیامک در هر لحظه یکی است؛ فرق فقط این است که اپلیکیشن آفلاین است.
 *
 * پارامترها استاندارد و سازگار با همهٔ اپلیکیشن‌ها:
 *   SHA1 / ۶ رقم / گام ۳۰ ثانیه / رمز پایهٔ ۲۰ بایتی (base32).
 *
 * پنجرهٔ پذیرش در تأیید: گام‌های [اکنون-۳ … اکنون+۱] — یعنی کدِ پیامک‌شده
 * حدود ۲ دقیقه پس از ارسال هم قابل استفاده است (زمان تحویل و تایپ پیامک)
 * و اختلاف ساعت جزئی سرور/دستگاه هم دردسرساز نمی‌شود. جلوگیری از استفادهٔ
 * دوباره: هر گام زمانی فقط یک‌بار قابل مصرف است (otpLastStep روی Member).
 */

export const TOTP_STEP_SEC = 30;
export const TOTP_DIGITS = 6;
/** چند گام قبل/بعد هم پذیرفته می‌شود (پیامک ~۲ دقیقه اعتبار دارد). */
const TOTP_BACK_STEPS = 3;
const TOTP_FWD_STEPS = 1;

/* ── base32 (RFC 4648) — بدون padding، الفبای استاندارد اپلیکیشن‌ها ── */

const B32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += B32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/* ── ساخت و بررسی رمز پایه ── */

/** رمز پایهٔ تازه — ۲۰ بایت تصادفی رمزنگارانه = ۳۲ نویسهٔ base32. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function isValidTotpSecret(secret: string): boolean {
  return /^[A-Z2-7]{32}$/.test(secret.toUpperCase().trim());
}

/* ── تولید کد (HMAC-SHA1 + برش داینامیک RFC 4226) ── */

/** کدِ گام مشخص — بدون وابستگی به زمان حال (قابل تست با بردارهای RFC). */
export function totpAt(secretB32: string, step: number): string {
  const key = base32Decode(secretB32);
  const msg = Buffer.alloc(8);
  // گام به‌صورت big-endian ۶۴بیتی — Number تا ۲^۵۳ دقیق است (کافی است)
  msg.writeUInt32BE(Math.floor(step / 0x100000000), 0);
  msg.writeUInt32BE(step >>> 0, 4);
  const digest = createHmac("sha1", key).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const bin =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(bin % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/** گام زمانی فعلی (UTC). */
export function totpStep(now: number = Date.now()): number {
  return Math.floor(now / 1000 / TOTP_STEP_SEC);
}

/** کدِ همین لحظه — همان چیزی که در پیامکِ کاربرِ فعال‌شده می‌رود. */
export function currentTotp(secretB32: string, now: number = Date.now()): string {
  return totpAt(secretB32, totpStep(now));
}

export type TotpVerifyResult = { ok: true; step: number } | { ok: false };

/**
 * تطبیق کد با پنجرهٔ گام‌های مجاز — با محافظت زمان-ثابت و بدون مصرف زودهنگام.
 * lastStep = آخرین گام موفق قبلی (بازیابی کد خورده است)؛ گام‌های ≤ آن رد می‌شوند.
 */
export function verifyTotp(
  secretB32: string,
  code: string,
  opts: { lastStep?: number; now?: number } = {}
): TotpVerifyResult {
  const normalized = String(code ?? "").trim();
  if (!/^\d{6}$/.test(normalized)) return { ok: false };
  const key = base32Decode(secretB32);
  if (key.length === 0) return { ok: false };
  const nowStep = totpStep(opts.now ?? Date.now());
  const lastStep = opts.lastStep ?? 0;
  // از قدیمی‌ترین گامِ پذیرفتنی به امروز می‌رویم تا «نخستین» تطبیق، قدیمی‌ترین
  // گامِ در دسترس باشد (مصرف ترتیبی؛ نمی‌شود با یک کد دو بار ورود زد)
  for (let step = nowStep - TOTP_BACK_STEPS; step <= nowStep + TOTP_FWD_STEPS; step++) {
    if (step <= lastStep) continue;
    const expect = totpAt(secretB32, step);
    const a = Buffer.from(expect, "utf8");
    const b = Buffer.from(normalized, "utf8");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return { ok: true, step };
    }
  }
  return { ok: false };
}

/**
 * مصرف اتمیک گام TOTP — پچ ۲۰۲۶-۱۱-۰۸ (۲-۱ گزارش بررسی):
 * otpLastStep فقط وقتی به‌روز می‌شود که هنوز قدیمی‌تر از گام تازه باشد
 * (updateMany مشروط). دو درخواست موازی که هر دو کدِ یک گام را تأیید کرده‌اند
 * فقط یکی‌شان count=1 می‌گیرد و اجازهٔ ادامه (ساخت نشست/تغییر تنظیمات) دارد؛
 * دیگری false می‌گیرد → «کد همین حالا استفاده شد».
 */
export async function consumeTotpStep(memberId: string, step: number): Promise<boolean> {
  const r = await db.member.updateMany({
    where: { id: memberId, otpLastStep: { lt: step } },
    data: { otpLastStep: step },
  });
  return r.count === 1;
}

/** ثانیه باقی‌مانده تا تعویض کد بعدی — برای شمارندهٔ «کد تا … ثانیه دیگر عوض می‌شود». */
export function secondsUntilNextStep(now: number = Date.now()): number {
  return TOTP_STEP_SEC - (Math.floor(now / 1000) % TOTP_STEP_SEC);
}

/* ── نشانی otpauth:// برای اسکن QR اپلیکیشن‌ها ── */

/**
 * نشانی استاندارد فعال‌سازی — issuer فارسی درست URI-encode می‌شود؛
 * Google Authenticator / Aegis / FreeOTP همه این قالب را می‌فهمند.
 */
export function otpauthUri(secretB32: string, account: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const q = new URLSearchParams({
    secret: secretB32.toUpperCase().replace(/[^A-Z2-7]/g, ""),
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SEC),
  });
  return `otpauth://totp/${label}?${q.toString()}`;
}
