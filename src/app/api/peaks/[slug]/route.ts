import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { applyTrackAltitudes } from "@/lib/track-altitude";

export const dynamic = "force-dynamic";

const hydrateProgram = (r: Record<string, unknown>) => ({
  ...r,
  itinerary: JSON.parse(String(r.itinerary)),
  meals: JSON.parse(String(r.meals)),
  gear: JSON.parse(String(r.gear)),
  faq: JSON.parse(String(r.faq)),
  includes: JSON.parse(String(r.includes)),
  excludes: JSON.parse(String(r.excludes)),
  guide: JSON.parse(String(r.guide)),
});

/**
 * GET /api/peaks/[slug] — slug is the URL-encoded Persian peak name
 * (e.g. %D8%AF%D9%85%D8%A7%D9%88%D9%86%D8%AF for «دماوند»).
 * Bundles the peak + related programs + related gallery photos.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  let name = slug;
  try {
    name = decodeURIComponent(slug);
  } catch {
    /* keep raw */
  }

  const peak = await db.peak.findFirst({ where: { name } });
  if (!peak || peak.status === "پیش‌نویس") {
    // Draft peaks (admin «پیش‌نویس») are not public.
    return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
  }

  // NOTE: the long-running dev server may hold a Prisma client generated
  // before the «route» column existed — fall back to raw SQL so the field
  // always loads regardless of the generated client's age.
  const routeStr =
    (peak as unknown as { route?: string | null }).route ??
    (
      await db.$queryRaw<Array<{ route: string | null }>>`SELECT route FROM Peak WHERE id = ${peak.id} LIMIT 1`
    )[0]?.route ??
    null;

  let route: unknown = null;
  try {
    const parsed = JSON.parse(routeStr ?? "[]");
    if (Array.isArray(parsed) && parsed.length > 0) route = parsed;
  } catch {
    /* keep null */
  }

  const [programs, photos] = await Promise.all([
    db.program.findMany({
      where: { peakName: name },
      orderBy: { startISO: "asc" },
    }),
    // 6-b: علاوه بر تگ قله، پوشهٔ اختصاصی «قله‌ها/<نام قله» کتابخانهٔ رسانه هم می‌آید
    db.galleryImage.findMany({
      where: { OR: [{ peak: name }, { folder: `قله‌ها/${name}` }] },
      take: 12,
    }),
  ]);

  return NextResponse.json({
    peak: { ...peak, route },
    // ارتفاع صفر → از حداکثر ارتفاع ترک مسیر لینک‌شده
    programs: await applyTrackAltitudes(programs.map(hydrateProgram)),
    photos,
  });
}
