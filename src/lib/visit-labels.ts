/**
 * visit-labels — برچسب‌های فارسی مسیر/منبع/مهمان برای گزارش بازدید (خالص).
 *
 * این ماژول هیچ وابستگی به سرور یا دیتابیس ندارد تا هم API و هم UI بتوانند
 * از آن استفاده کنند. عنوان‌های فارسی محتوا (برنامه/گزارش/مقاله/قله) از
 * دیتابیس خوانده می‌شوند و به‌صورت Map به labelForPath داده می‌شوند —
 * خودِ نگاشت در visit-titles.ts (سمت سرور) است.
 *
 * ایمنی: decodeURIComponent برای «هر بخش مسیر» داخل try/catch اجرا می‌شود؛
 * مسیر خراب (مثل peaks/%E0%A4%A) هرگز نباید کل API را با خطای 500 بیندازد —
 * همان بخش خام نمایش داده می‌شود.
 */

/** decode امن یک بخش مسیر — خراب بودن = همان ورودی خام. */
export function safeDecodeSegment(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

/** decode امن کل مسیر — بخش‌به‌بخش (جدا کننده «/»). */
export function safeDecodePath(path: string): string {
  return path.split("/").map(safeDecodeSegment).join("/");
}

/** نقشهٔ عنوان‌های فارسی محتوا — کلید = مسیر کامل (مثل «programs/damavand-south»). */
export type PathTitles = Map<string, string>;

/** برچسب‌های ثابت صفحات مخصوص کاربر واردشده — طبق سیاست از آمار عمومی کنار گذاشته می‌شوند. */
const MEMBER_PAGE_LABELS: Record<string, string> = {
  notifications: "اعلان‌های من",
  profile: "پروفایل من",
  favorites: "علاقه‌مندی‌ها",
};

/** پیشوند برچسب هر نوع مسیر چندبخشی. */
const SEGMENT_LABELS: Record<string, string> = {
  programs: "برنامه",
  peaks: "قله",
  reports: "گزارش سفر",
  articles: "مقاله",
};

/**
 * برچسب فارسی مسیر صفحه.
 *
 *  - مسیرهای محتوایی (programs/peaks/reports/articles): اگر عنوان فارسی از
 *    دیتابیس در titles باشد نمایش داده می‌شود؛ وگرنه مسیر decode‌شده.
 *  - صفحات ایستا: برچسب ثابت فارسی.
 *  - صفحات مخصوص کاربر: برچسب فارسی دارند ولی در آمار عمومی فیلتر می‌شوند.
 */
export function labelForPath(path: string, titles?: PathTitles): string {
  if (path === "") return "صفحه اصلی";
  const fromTitles = titles?.get(path);
  if (fromTitles) return fromTitles;

  const parts = path.split("/");
  const [seg0, seg1raw] = parts;
  const seg1 = seg1raw ? safeDecodeSegment(seg1raw) : "";

  switch (seg0) {
    case "programs":
      if (seg1 === "calendar") return "تقویم سفرها";
      return seg1 ? `${SEGMENT_LABELS.programs}: ${seg1}` : "برنامه‌ها";
    case "calendar":
      return "تقویم سفرها";
    case "peaks":
      return seg1 ? `${SEGMENT_LABELS.peaks}: ${seg1}` : "قله‌ها";
    case "reports":
      return seg1 ? `${SEGMENT_LABELS.reports}: ${seg1}` : "گزارش سفرها";
    case "articles":
      return seg1 ? `${SEGMENT_LABELS.articles}: ${seg1}` : "مقالات";
    case "gallery":
      return "گالری تصاویر";
    case "about":
      return "درباره ما";
    case "contact":
      return "تماس با ما";
    case "gear":
      return "تجهیزات";
    case "terms":
      return "قوانین و مقررات";
    case "privacy":
      return "حریم خصوصی";
    case "admin":
    case "cgpanel":
      return "پنل مدیریت";
    default: {
      // صفحات مخصوص کاربر و بقیهٔ مسیرها — مسیر decode‌شده
      const known = MEMBER_PAGE_LABELS[seg0];
      if (known && !seg1) return known;
      return safeDecodePath(path);
    }
  }
}

/** برچسب فارسی منبع ورود — «—» برای بدون منبع (null) جداگانه در UI مدیریت می‌شود. */
export function labelForReferrer(ref: string): string {
  if (ref === "direct") return "ورود مستقیم";
  if (ref === "internal") return "ناوبری داخل سایت";
  return ref;
}

/**
 * نام نمایشی پایدار مهمان — «مهمان ۷۳۴۲» (ارقام فارسی).
 *
 * چهار رقم از هشِ visitorId مشتق می‌شود (نه شمارهٔ ترتیبی) تا با صفحه‌بندی و
 * تغییر بازه جابه‌جا نشود. شناسهٔ کامل فقط در پنل جزئیات نمایش داده می‌شود.
 */
export function guestLabel(visitorId: string): string {
  const hex = /^[a-f0-9]+$/i.test(visitorId.slice(0, 8)) ? visitorId.slice(0, 8) : "";
  if (!hex) return "مهمان";
  const n = parseInt(hex, 16) % 10000;
  return `مهمان ${faTechDigits(String(n).padStart(4, "0"))}`;
}

/** تبدیل امن خروجی COUNT اس‌کیو‌ال (BigInt) به number. */
export const num = (v: unknown): number => Number(v ?? 0);

/** ارقام فارسی یک رشتهٔ فنی مثل IP — فقط ارقام تبدیل می‌شوند؛ نقطه/کولون و ترتیب dir=ltr می‌ماند. «85.198.0.1» → «۸۵.۱۹۸.۰.۱» */
export function faTechDigits(s: string): string {
  return s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}