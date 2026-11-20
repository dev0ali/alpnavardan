/**
 * منطقِ فهرست و فیلترِ قله‌ها — مستقل از React تا قابل‌تست باشد.
 *
 * دادهٔ ورودی همان ردیف‌های واقعیِ API است (`/api/admin/peaks`)؛ هیچ مقدارِ
 * نمونه/دمو‌ای اینجا ساخته نمی‌شود.
 */

export type PeakSortKey = "suggested" | "high" | "low" | "name";

export const PEAK_SORT_OPTIONS: { value: PeakSortKey; label: string }[] = [
  { value: "suggested", label: "پیشنهادی" },
  { value: "high", label: "بلندترین" },
  { value: "low", label: "کوتاه‌ترین" },
  { value: "name", label: "نام قله" },
];

export interface PeakListItem {
  name: string;
  height: number;
  province: string;
  /** تعداد برنامه‌های متصل به قله — مبنای «برنامه فعال دارد» و مرتب‌سازیِ پیشنهادی */
  programsCount?: number;
  status?: string;
}

/**
 * فهرستِ استان‌ها از روی همهٔ قله‌ها (بدون فیلتر) — تا با جستجو/فیلترِ
 * استان، گزینه‌ها کم نشوند. مرتب‌سازی بر اساس الفبای فارسی.
 */
export function peakProvinces(peaks: PeakListItem[]): string[] {
  return [...new Set(peaks.map((p) => p.province).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "fa")
  );
}

/**
 * جستجو (نام قله) + فیلترِ استان + مرتب‌سازی.
 *
 * - جستجو: فقط نامِ قله (مثل قبل).
 * - استان: «all» یعنی بدون فیلتر.
 * - «پیشنهادی»: قله‌هایی که برنامهٔ متصل دارند جلوتر، سپس بلندترها.
 */
export function filterAndSortPeaks<T extends PeakListItem>(
  peaks: T[],
  needle: string,
  province: string,
  sort: PeakSortKey
): T[] {
  const q = needle.trim();
  const list = q ? peaks.filter((p) => p.name.includes(q)) : peaks;
  const byProvince = province === "all" ? list : list.filter((p) => p.province === province);
  const sorted = [...byProvince];
  switch (sort) {
    case "high":
      sorted.sort((a, b) => b.height - a.height);
      break;
    case "low":
      sorted.sort((a, b) => a.height - b.height);
      break;
    case "name":
      sorted.sort((a, b) => a.name.localeCompare(b.name, "fa"));
      break;
    default:
      sorted.sort(
        (a, b) => (b.programsCount ?? 0) - (a.programsCount ?? 0) || b.height - a.height
      );
  }
  return sorted;
}

/**
 * «منتشرشده» یعنی پیش‌نویس نبوده — نه اینکه برنامهٔ فعال داشته باشد.
 * نیم‌فاصله در مقایسه نادیده گرفته می‌شود تا «پیش‌نویس» با/بدون نیم‌فاصله
 * یکی شمرده شود.
 */
const DRAFT_STATUS = "پیش\u200cنویس".replace(/\u200c/g, "");

/** آیا این قله پیش‌نویس است؟ */
export function isPeakDraft(status?: string | null): boolean {
  return (status ?? "").replace(/\u200c/g, "").trim() === DRAFT_STATUS;
}

/**
 * برچسبِ نمایشیِ وضعیت — از روی «پیش‌نویس نبودن» ساخته می‌شود.
 *
 * مقادیرِ قدیمیِ دیتابیس (مثل «برنامه فعال دارد») پیش‌نویس نیستند، پس
 * درست «منتشرشده» نشان داده می‌شوند — و شمارِ «برنامه فعال» جداست.
 */
export function peakStatusLabel(status?: string | null): string {
  if (isPeakDraft(status)) return (status ?? "").trim();
  return "منتشرشده";
}

/** شمارش‌های کارت‌های آماری — از همان دادهٔ واقعی. */
export function peakStats(peaks: PeakListItem[], provinceCount: number) {
  return {
    total: peaks.length,
    provinces: provinceCount,
    /** منتشرشده = پیش‌نویس نبوده (شمارِ «برنامه فعال» جداست) */
    published: peaks.filter((p) => !isPeakDraft(p.status)).length,
    withProgram: peaks.filter((p) => (p.programsCount ?? 0) > 0).length,
  };
}
