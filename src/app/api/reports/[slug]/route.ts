import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({ ...r, stats: JSON.parse(String(r.stats)), images: JSON.parse(String(r.images)) });

/** GET /api/reports/[slug] — report detail + comments + related. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const report = await db.report.findUnique({ where: { slug } });
  if (!report || report.published === false) {
    return NextResponse.json({ error: "گزارش یافت نشد" }, { status: 404 });
  }
  const [comments, related, grouped, ratingAgg] = await Promise.all([
    db.comment.findMany({ where: { reportSlug: slug }, orderBy: { createdAt: "desc" } }),
    db.report.findMany({ where: { slug: { not: slug }, published: true }, take: 3, orderBy: { dateISO: "desc" } }),
    db.comment.groupBy({ by: ["reportSlug"], where: { reportSlug: { not: "" } }, _count: { _all: true } }),
    db.rating.groupBy({ by: ["slug"], where: { kind: "report" }, _avg: { value: true } }),
  ]);
  const counts = new Map(grouped.map((c) => [c.reportSlug, c._count._all]));
  const avgBySlug = new Map(ratingAgg.map((r) => [r.slug, r._avg.value ? Math.round(r._avg.value * 10) / 10 : 0]));
  return NextResponse.json({
    report: { ...hydrate(report), reviewsCount: comments.length, rating: avgBySlug.get(slug) ?? 0 },
    comments,
    related: related.map((r) => ({ ...hydrate(r), reviewsCount: counts.get(r.slug) ?? 0, rating: avgBySlug.get(r.slug) ?? 0 })),
  });
}
