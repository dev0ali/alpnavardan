import { effectiveStatus } from "@/lib/status";

/**
 * هیدرات‌کردن ردیف خام Program (ستون‌های JSON رشته‌ای) → شیء برنامهٔ کلاینت.
 * قبلاً داخل api/programs بود؛ حالا api/bookmarks هم برای فهرست نشان‌شده‌های
 * کاربر همان هیدرات‌کننده را می‌خواند تا خروجی دو مسیر همیشه هم‌شکل بماند.
 */
export const hydrateProgram = <T extends Record<string, unknown>>(r: T) => ({
  ...r,
  // D6: برنامه‌های تاریخ‌گذشته به‌صورت خودکار «پایان یافته» → ثبت‌نام بسته
  status: effectiveStatus(r as unknown as { startISO: string; status: string }),
  itinerary: JSON.parse(String(r.itinerary)),
  meals: JSON.parse(String(r.meals)),
  gear: JSON.parse(String(r.gear)),
  faq: JSON.parse(String(r.faq)),
  includes: JSON.parse(String(r.includes)),
  excludes: JSON.parse(String(r.excludes)),
  guide: JSON.parse(String(r.guide)),
});
