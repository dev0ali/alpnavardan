import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, string>) => ({ ...r, stats: JSON.parse(r.stats), images: JSON.parse(r.images) });

/** GET /api/reports — trip reports list (?peak= matches related reports). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = sp.get("limit");
  const peak = sp.get("peak");
  const rows = await db.report.findMany({
    orderBy: { dateISO: "desc" },
    ...(limit ? { take: Number(limit) } : {}),
  });
  const items = peak
    ? rows.filter(
        (r) =>
          r.programTitle.includes(peak) ||
          r.title.includes(peak) ||
          r.content.includes(peak)
      )
    : rows;
  return NextResponse.json({ items: items.map(hydrate), total: items.length });
}
