import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const hydrate = (a: Record<string, string>) => ({ ...a, tags: JSON.parse(a.tags) });

/** GET /api/articles — list with tab filter + popular sidebar + header article. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const tab = sp.get("tab") ?? "همه";
  const limit = sp.get("limit");

  const where: Record<string, unknown> = {};
  if (tab !== "همه") {
    where.OR = [{ category: tab }, { level: tab }];
  }

  const settings = await getSettings();
  const headerSlug = settings.articleHeader.trim();

  const [rows, popularRows] = await Promise.all([
    db.article.findMany({
      where,
      orderBy: [{ publishedISO: "desc" }],
      ...(limit ? { take: Number(limit) } : {}),
    }),
    db.article.findMany({ orderBy: { views: "desc" }, take: 5 }),
  ]);

  const items = rows.map(hydrate);
  // مقالهٔ هدر — همیشه ابتدای فهرست (فقط وقتی در فیلتر جاری حضور دارد)
  const header = headerSlug ? items.find((a) => a.slug === headerSlug) : undefined;
  const ordered = header ? [header, ...items.filter((a) => a.slug !== headerSlug)] : items;

  return NextResponse.json({
    items: ordered,
    popular: popularRows.map(hydrate),
    total: rows.length,
    headerSlug,
  });
}
