/**
 * نشانی پیش‌نمایش و بندانگشتی تصویر برای سایت و پنل مدیریت.
 *
 * - previewSrc: تصویر اصلی از /api/media/file?p=... (برای بزرگ‌نمایی، crop هیرو و...)
 * - thumbSrc: نسخهٔ بندانگشتیِ کوچک و کش‌شده در `.thumbs-v2` (?thumb=1) برای پنل ادمین
 * - cardThumbSrc: نسخهٔ بندانگشتیِ باکیفیت و هم‌ابعاد کارت‌های عمومی سایت در `.thumbs-cards-v2` (?thumb=2، WebP)
 */
export function previewSrc(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) {
    return `/api/media/file?p=${encodeURIComponent(url.slice("/uploads/".length))}`;
  }
  return url;
}

export function thumbSrc(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) {
    const clean = url.slice("/uploads/".length);
    return `/api/media/file?p=${encodeURIComponent(clean)}&thumb=1`;
  }
  return url;
}

export function cardThumbSrc(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) {
    const clean = url.slice("/uploads/".length);
    return `/api/media/file?p=${encodeURIComponent(clean)}&thumb=2`;
  }
  return url;
}
