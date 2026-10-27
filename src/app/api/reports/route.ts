import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({ ...r, stats: JSON.parse(String(r.stats)), images: JSON.parse(String(r.images)) });

/** تعداد دیدگاه‌های هر گزارش — برای «(n دیدگاه)» روی کارت‌ها */
async function commentCounts(): Promise<Map<string, number>> {
  const grouped = await db.comment.groupBy({
    by: ["reportSlug"],
    where: { reportSlug: { not: "" }, approved: true },
    _count: { _all: true },
  });
  return new Map(grouped.map((c) => [c.reportSlug, c._count._all]));
}

/** GET /api/reports — trip reports list (?peak= matches related reports). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = sp.get("limit");
  const peak = sp.get("peak");
  const [rows, counts, ratings] = await Promise.all([
    db.report.findMany({
      where: { published: true },
      orderBy: { dateISO: "desc" },
      ...(limit ? { take: Number(limit) } : {}),
    }),
    commentCounts(),
    db.rating.groupBy({
      by: ["slug"],
      where: { kind: "report" },
      _avg: { value: true },
    }),
  ]);
  const avgBySlug = new Map(ratings.map((r) => [r.slug, r._avg.value ? Math.round(r._avg.value * 10) / 10 : 0]));
  const items = peak
    ? rows.filter(
        (r) =>
          r.programTitle.includes(peak) ||
          r.title.includes(peak) ||
          r.content.includes(peak)
      )
    : rows;
  const settings = await getSettings();
  const headerSlug = settings.reportHeader.trim();
  const ordered =
    headerSlug && items.some((r) => r.slug === headerSlug)
      ? [items.find((r) => r.slug === headerSlug)!, ...items.filter((r) => r.slug !== headerSlug)]
      : items;
  return NextResponse.json({
    items: ordered.map((r) => ({ ...hydrate(r), reviewsCount: counts.get(r.slug) ?? 0, rating: avgBySlug.get(r.slug) ?? 0 })),
    total: items.length,
    headerSlug,
  });
}
