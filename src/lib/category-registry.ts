/**
 * دسته‌بندی‌های برنامه‌ها و گزارش‌ها — رجیستری مشترک روی جدول Setting.
 * هر دو بخش (برنامه‌ها و گزارش سفر) دقیقاً از یک فهرست می‌خوانند؛ کلید:
 *   tripCategories → آرایهٔ [{name, icon}]
 * مقدار icon نام یک آیکون از lucide-react است («» = بدون آیکون).
 * این فایل client-safe است — شکل داده را در سرور و کلاینت یکسان نگه می‌دارد.
 *
 * کلیدهای قدیمی programCategories / reportCategories فقط برای مهاجرت
 * یک‌باره خوانده می‌شوند (category-store) و دیگر نوشته نمی‌شوند.
 */

export interface ManagedCategory {
  name: string;
  icon: string;
}

export const PROGRAM_CATEGORY_KEY = "programCategories";
export const REPORT_CATEGORY_KEY = "reportCategories";

/** کلید یکپارچهٔ دسته‌بندی برنامه‌ها و گزارش سفر. */
export const SHARED_CATEGORY_KEY = "tripCategories";

/** کلید دسته‌بندی مقالات آموزشی. */
export const ARTICLE_CATEGORY_KEY = "articleCategories";

/** کلید برچسب‌های ذخیره‌شدهٔ مقالات آموزشی. */
export const ARTICLE_TAGS_KEY = "articleTags";

/** کلید دسته‌بندی تصاویر گالری (مشترک با کتابخانه رسانه). */
export const GALLERY_CATEGORY_KEY = "mediaCategories";

/** پیش‌فرض‌های یکپارچه — همان دسته‌های گزارش سفر که حالا در برنامه‌ها هم استفاده می‌شود. */
export const SHARED_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "کوهنوردی", icon: "Mountain" },
  { name: "طبیعت‌گردی", icon: "Leaf" },
];

/** پیش‌فرض‌های دسته‌بندی مقالات آموزشی. */
export const ARTICLE_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "عمومی", icon: "BookOpen" },
  { name: "ایمنی و امداد", icon: "ShieldCheck" },
  { name: "زمستانی و ارتفاع", icon: "Mountain" },
  { name: "تجهیزات و فنی", icon: "Backpack" },
  { name: "ناوبری و هوا", icon: "Compass" },
  { name: "تغذیه و آمادگی", icon: "Activity" },
  { name: "طبیعت و سیمرغ", icon: "Trees" },
];

/** پیش‌فرض‌های دسته‌بندی گالری تصاویر. */
export const GALLERY_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "کوهنوردی", icon: "Mountain" },
  { name: "طبیعت و کمپ", icon: "Tent" },
  { name: "اردو های آموزشی", icon: "GraduationCap" },
];

/** پیش‌فرض‌های اولیهٔ رجیستری برنامه — همانی که فیلترهای صفحه عمومی نشان می‌دهد. */
export const PROGRAM_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "صعود قله", icon: "Mountain" },
  { name: "طبیعت‌گردی", icon: "Footprints" },
  { name: "اردوی آموزشی", icon: "GraduationCap" },
  { name: "سفر چندروزه", icon: "CalendarDays" },
];

/** پیش‌فرض‌های اولیهٔ رجیستری گزارش. */
export const REPORT_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "کوهنوردی", icon: "Mountain" },
  { name: "طبیعت‌گردی", icon: "Leaf" },
];

/** پاک‌سازی و نرمال‌سازی ردیف رجیستری — هرگز نمی‌شکند و همیشه آرایهٔ معتبر می‌دهد.
 *  هر دو شکل قدیمی و جدید را می‌پذیرد: ["نام", …] و [{name, icon}, …]. */
export function parseCategoryRegistry(raw: unknown): ManagedCategory[] {
  let arr: unknown = raw;
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: ManagedCategory[] = [];
  for (const item of arr) {
    // شکل قدیمی: رشتهٔ خالیِ نام — ردیف رشته‌ای مستقیم نام دسته است (رجیستری مقالات)
    const name =
      typeof item === "string"
        ? item.trim().slice(0, 40)
        : String((item as { name?: unknown })?.name ?? "").trim().slice(0, 40);
    const icon = String((item as { icon?: unknown })?.icon ?? "").trim().slice(0, 40);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, icon });
  }
  return out;
}

export function serializeCategoryRegistry(cats: ManagedCategory[]): string {
  return JSON.stringify(cats);
}
