import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/**
 * رمزنگاری اسرارِ تنظیمات (رمز SMTP، کلید پیامک) پیش از ذخیره در دیتابیس.
 *
 * چرا؟ جدول Setting در فایل SQLite کنار بقیهٔ داده‌هاست؛ اگر فایل دیتابیس
 * (بکاپ، دیسک، دسترسی ناخواسته) لو برود، متنِ رمزها خوانا نباشد.
 * - الگوریتم: AES-256-GCM با IV تصادفی ۱۲ بایتی (تمامیت‌سنجی داخلی دارد)
 * - کلید: SHA-256 از AUTH_SECRET — همان رازی که نشست‌ها را امضا می‌کند و
 *   فقط در environment سرور است، نه در دیتابیس. بدون آن، رمزگشایی ناممکن است.
 * - فرمت ذخیره‌سازی: `v1:<base64-iv>:<base64-ciphertext+tag>`
 *
 * فقط سمت سرور استفاده شود (node:crypto) — هرگز در کامپوننت کلاینت ایمپورت نشود.
 */

const PREFIX = "v1:";

function key(): Buffer {
  // AUTH_SECRET در این پروژه اجباری است (auth.ts بدون آن بالا نمی‌آید)
  const secret = process.env.AUTH_SECRET?.trim() ?? "";
  return createHash("sha256").update(secret, "utf8").digest();
}

/** متن ساده → رشتهٔ رمزنگاری‌شده برای ذخیره در DB. ورودی خالی → خالی. */
export function encryptSecret(plain: string): string {
  if (!plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return `${PREFIX}${iv.toString("base64")}:${enc.toString("base64")}`;
}

/**
 * رشتهٔ ذخیره‌شده → متن ساده. در هر خطایی (کلید عوض شده، داده خراب،
 * مقدار قدیمیِ رمزنگاری‌نشده) رشتهٔ خالی برمی‌گرداند و throw نمی‌کند.
 */
export function decryptSecret(stored: string): string {
  if (!stored || !stored.startsWith(PREFIX)) return "";
  try {
    const [, ivB64, encB64] = stored.split(":");
    if (!ivB64 || !encB64) return "";
    const iv = Buffer.from(ivB64, "base64");
    const enc = Buffer.from(encB64, "base64");
    if (iv.length !== 12 || enc.length < 17) return "";
    const tag = enc.subarray(enc.length - 16);
    const data = enc.subarray(0, enc.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

/** آیا این مقدار، یک رازِ رمزنگاری‌شدهٔ معتبر است؟ */
export function isEncryptedSecret(stored: string): boolean {
  return !!stored && stored.startsWith(PREFIX) && decryptSecret(stored) !== "";
}
