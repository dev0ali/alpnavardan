import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { applyPeakAltitudes } from "@/lib/peak-altitude";
import { decodePathSegment, encodePathSegment, peakUrlName } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";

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
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const name = decodePathSegment(slug);

  /* تطبیق تحمل‌پذیر: نام دقیق (آدرس‌های قدیمی با فاصله/نیم‌فاصله هنوز کار می‌کنند)
   * یا فرم استاندارد خط‌تیره‌ای («زردکوه بختیاری» → «زردکوه-بختیاری»). */
  let peak = await db.peak.findFirst({ where: { name } });
  if (!peak) {
    const all = await db.peak.findMany({ select: { id: true, name: true } });
    const hit = all.find((p) => peakUrlName(p.name) === name);
    if (hit) peak = await db.peak.findUnique({ where: { id: hit.id } });
  }
  if (!peak || peak.status === "پیش‌نویس") {
    // نام قدیمی (تغییرکرده) → ریدایرکت دائمی به نام جدید — نه ۴۰۴
    const to = await findRedirect("peak", name);
    if (to) return NextResponse.redirect(new URL(`/api/peaks/${encodePathSegment(to)}`, req.url), 301);
    // Draft peaks (admin «پیش‌نویس») are not public.
    return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
  }
  // جست‌وجوی برنامه‌ها/گالری با نام واقعی ذخیره‌شده — نه فرم URL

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

  const [programs, photos, otherPeaks] = await Promise.all([
    db.program.findMany({
      where: {
        peakName: peak.name,
        published: true,
        status: { in: ["در حال ثبت‌نام", "به‌زودی", "در حال ثبت نام", "به زودی"] },
      },
      orderBy: { startISO: "asc" },
    }),
    // 6-b: علاوه بر تگ قله، پوشهٔ اختصاصی «قله‌ها/<نام قله» کتابخانهٔ رسانه هم می‌آید
    db.galleryImage.findMany({
      where: { OR: [{ peak: peak.name }, { folder: `قله‌ها/${peak.name}` }] },
      take: 12,
    }),
    // قله‌های نزدیک: فقط در یک جعبهٔ جغرافیایی کوچک دور همین قله (نه کل جدول).
    // پیش از این «همهٔ» قله‌ها با توضیح کامل خوانده می‌شدند — با ۸۰۰+ قله چند
    // صد کیلوبایت و یک پیمایش کامل برای هر بازدید از صفحهٔ قله.
    db.peak.findMany({
      where: {
        status: { not: "پیش‌نویس" },
        id: { not: peak.id },
        lat: { gte: peak.lat - 0.7, lte: peak.lat + 0.7 },
        lng: { gte: peak.lng - 0.9, lte: peak.lng + 0.9 },
      },
      select: {
        id: true,
        name: true,
        height: true,
        province: true,
        range: true,
        status: true,
        bestSeason: true,
        image: true,
        imageFocus: true,
        mapX: true,
        mapY: true,
        lat: true,
        lng: true,
        programsCount: true,
        simorgh: true,
      },
      take: 80,
    }),
  ]);

  const baseRange = peak.range.split("·")[0]?.trim() || peak.range;
  const nearbyPeaks = [...otherPeaks]
    .sort((a, b) => {
      const score = (p: typeof a) => {
        let s = -Math.abs(p.height - peak.height) / 150;
        if (p.range === peak.range) s += 100;
        else if (baseRange && p.range.includes(baseRange)) s += 50;
        if (p.province === peak.province) s += 60;
        return s;
      };
      return score(b) - score(a);
    })
    .slice(0, 3);

  return NextResponse.json({
    peak: { ...peak, route },
    // ارتفاع صفر → از حداکثر ارتفاع ترک مسیر لینک‌شده
    programs: await applyPeakAltitudes(programs.map(hydrateProgram)),
    photos,
    nearbyPeaks,
  });
}
