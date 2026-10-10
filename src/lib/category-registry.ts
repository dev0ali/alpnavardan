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

/** پیش‌فرض‌های یکپارچه — همان دسته‌های گزارش سفر که حالا در برنامه‌ها هم استفاده می‌شود. */
export const SHARED_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "کوهنوردی", icon: "Mountain" },
  { name: "طبیعت‌گردی", icon: "Leaf" },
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
