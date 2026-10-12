import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, string>) => ({ ...r, stats: JSON.parse(r.stats), images: JSON.parse(r.images) });

/** GET /api/reports/[slug] — report detail + comments + related. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const report = await db.report.findUnique({ where: { slug } });
  if (!report) {
    return NextResponse.json({ error: "گزارش یافت نشد" }, { status: 404 });
  }
  const [comments, related] = await Promise.all([
    db.comment.findMany({ where: { reportSlug: slug }, orderBy: { createdAt: "desc" } }),
    db.report.findMany({ where: { slug: { not: slug } }, take: 3, orderBy: { dateISO: "desc" } }),
  ]);
  return NextResponse.json({ report: hydrate(report), comments, related: related.map(hydrate) });
}
