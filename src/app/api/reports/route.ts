import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({ ...r, stats: JSON.parse(String(r.stats)), images: JSON.parse(String(r.images)) });

/** GET /api/reports — trip reports list (?peak= matches related reports). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = sp.get("limit");
  const peak = sp.get("peak");
  const rows = await db.report.findMany({
    where: { published: true },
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
  const settings = await getSettings();
  const headerSlug = settings.reportHeader.trim();
  const ordered =
    headerSlug && items.some((r) => r.slug === headerSlug)
      ? [items.find((r) => r.slug === headerSlug)!, ...items.filter((r) => r.slug !== headerSlug)]
      : items;
  return NextResponse.json({ items: ordered.map(hydrate), total: items.length, headerSlug });
}
