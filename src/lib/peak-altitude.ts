import { db } from "@/lib/db";

/**
 * «بالاترین ارتفاع» برنامه — از ارتفاع اسمی ثبت‌شده در پروفایل قلهٔ هم‌نام
 * (Peak.height) خوانده می‌شود، نه از ترک GPS (خواستهٔ کاربر، ۱۴۰۵/۰۸/۲۶):
 * عدد روی کارت، هیرو و صفحهٔ جزئیات باید همان ارتفاع رسمی قله باشد.
 * فقط وقتی قلهٔ هم‌نام در پروفایل قله‌ها ثبت نشده یا ارتفاع صفر دارد،
 * maxAlt دستی برنامه می‌ماند (fallback).
 */
export async function applyPeakAltitudes<T>(programs: T[]): Promise<T[]> {
  const nameOf = (p: T) => ((p as { peakName?: string | null }).peakName ?? "").trim();
  const names = [...new Set(programs.map(nameOf).filter(Boolean))];
  if (names.length === 0) return programs;
  const peaks = await db.peak.findMany({
    where: { name: { in: names }, height: { gt: 0 } },
    select: { name: true, height: true },
  });
  if (peaks.length === 0) return programs;
  const altitudes = new Map(peaks.map((p) => [p.name, p.height]));
  return programs.map((p) => {
    const name = nameOf(p);
    const alt = name ? altitudes.get(name) : undefined;
    return alt ? ({ ...p, maxAlt: alt } as T) : p;
  });
}
