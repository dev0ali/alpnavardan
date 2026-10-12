import { db } from "@/lib/db";

/**
 * «بالاترین ارتفاع» برنامه — اگر در خود برنامه ثبت نشده باشد (۰)، از حداکثر
 * ارتفاع ترک مسیرِ لینک‌شده گرفته می‌شود تا کارت‌ها و صفحهٔ برنامه عدد واقعی
 * را نشان دهند. maxAlt دستیِ ثبت‌شده همیشه اولویت دارد.
 */
export async function applyTrackAltitudes<T>(programs: T[]): Promise<T[]> {
  const slugOf = (p: T) => (p as { trackSlug?: string | null }).trackSlug ?? "";
  const altOf = (p: T) => (p as { maxAlt?: number | null }).maxAlt ?? 0;
  const slugs = [...new Set(programs.filter((p) => !altOf(p) && slugOf(p)).map((p) => slugOf(p)))];
  if (slugs.length === 0) return programs;
  const tracks = await db.track.findMany({
    where: { id: { in: slugs }, maxElevation: { gt: 0 } },
    select: { id: true, maxElevation: true },
  });
  if (tracks.length === 0) return programs;
  const altitudes = new Map(tracks.map((t) => [t.id, t.maxElevation]));
  return programs.map((p) =>
    !altOf(p) && slugOf(p) && altitudes.has(slugOf(p))
      ? ({ ...p, maxAlt: altitudes.get(slugOf(p))! } as T)
      : p
  );
}
