/**
 * نشانی پیش‌نمایش تصویر برای پنل مدیریت.
 *
 * چرا: سکوی پیش‌نمایش (z.ai) نشانی‌های «با پسوند فایل» را از یک فروشگاه
 * استاتیکِ سینک‌شده در لحظهٔ شروع سرو می‌کند و هرگز به سرور forwarded
 * نمی‌شوند؛ در نتیجه فایل تازه‌آپلود/تازه‌rename‌شده از دامنهٔ عمومی تا
 * سینک بعدی ۴۰۴ می‌دهد (در استقرار واقعی چنین چیزی وجود ندارد).
 *
 * راه‌حل: پنل ادمین تصاویر /uploads/... را از مسیر پویا و بدون پسوند
 * /api/media/file?p=... می‌گیرد که همیشه به سرور می‌رسد و همیشه تازه است.
 * نشانی کانونی (canonical) در دیتابیس همان /uploads/... می‌ماند — درست برای
 * محتوای سایت و استقرار واقعی.
 */
export function previewSrc(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) {
    return `/api/media/file?p=${encodeURIComponent(url.slice("/uploads/".length))}`;
  }
  return url;
}
