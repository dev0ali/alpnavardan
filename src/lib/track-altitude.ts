import { db } from "@/lib/db";

/**
 * «بالاترین ارتفاع» برنامه — از حداکثر ارتفاع ترک مسیرِ لینک‌شده گرفته می‌شود
 * (مقدار اندازه‌گیری‌شدهٔ GPX) تا کارت‌ها و صفحهٔ برنامه عدد واقعی را نشان
 * دهند. فقط وقتی ترک لینک نشده یا ارتفاع معتبر ندارد، maxAlt دستی می‌ماند.
 */
export async function applyTrackAltitudes<T>(programs: T[]): Promise<T[]> {
  const slugOf = (p: T) => (p as { trackSlug?: string | null }).trackSlug ?? "";
  const slugs = [...new Set(programs.map((p) => slugOf(p)).filter(Boolean))];
  if (slugs.length === 0) return programs;
  const tracks = await db.track.findMany({
    where: { id: { in: slugs }, maxElevation: { gt: 0 } },
    select: { id: true, maxElevation: true },
  });
  if (tracks.length === 0) return programs;
  const altitudes = new Map(tracks.map((t) => [t.id, t.maxElevation]));
  return programs.map((p) =>
    slugOf(p) && altitudes.has(slugOf(p)) ? ({ ...p, maxAlt: altitudes.get(slugOf(p))! } as T) : p
  );
}
