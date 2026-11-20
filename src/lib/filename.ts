import { randomBytes } from "crypto";

/**
 * نام‌گذاری امن فایل — مشترک بین رسانه‌ها، مسیرها (GPX) و مدارک کاربران.
 *
 * دو سیاست:
 *  ۱) «فینگلیش» — نام اصلی کاربر حرف‌به‌حرف به لاتین برگردانده می‌شود تا نامِ
 *     ذخیره‌شده روی سرور همیشه فقط حروف انگلیسی، رقم، نقطه و خط تیره باشد.
 *     نویسه‌های غیرانگلیسیِ قابل تبدیل (فارسی/عربی + ارقام فارسی) تبدیل
 *     می‌شوند؛ هر نویسهٔ دیگر (ایموجی، روسی، …) به خط تیره فرومی‌ریزد.
 *  ۲) «نام تصادفی» — برای مدارک خصوصی کاربران، نام اصلی هرگز روی سرور
 *     نمی‌نشیند (نه در نام فایل، نه در URL): یک نام کاملاً تصادفی ساخته
 *     می‌شود تا از روی نام فایل نتوان هویت/محتوای مدرک را حدس زد.
 *
 * پیاده‌سازی فینگلیش در lib/finglish.ts است (بدون node:crypto) تا
 * کامپوننت‌های کلاینت هم بتوانند از آن استفاده کنند؛ این‌جا فقط
 * re-export می‌شود تا import های سروری قبلی دست‌نخورده بمانند.
 */

export { finglish, finglishFileBase } from "@/lib/finglish";

/** توکن تصادفی کوتاه از الفبای امن URL (حروف کوچک + رقم). */
export function randomToken(len = 12): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/**
 * نام کامل تصادفی برای مدارک خصوصی — هیچ ردی از نام اصلی کاربر در آن نیست.
 * prefix اختیاری (مثل ۸ نویسهٔ شناسهٔ کاربر) فقط برای دسته‌بندی فایل‌هاست.
 */
export function randomDocFileName(ext: string, prefix?: string): string {
  const head = prefix ? `${prefix}-` : "";
  return `${head}${randomToken(14)}.${ext}`;
}
