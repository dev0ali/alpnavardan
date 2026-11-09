import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { readArticleRegistry } from "@/lib/article-category-store";
import type { ManagedCategory } from "@/lib/category-registry";

export const dynamic = "force-dynamic";

const hydrate = (a: Record<string, unknown>): Record<string, unknown> & { tags: unknown } => ({
  ...a,
  tags: JSON.parse(String(a.tags)),
});

/** GET /api/articles — list with tab filter + popular sidebar + header article + category tabs. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const tab = sp.get("tab") ?? "همه";
  const limit = sp.get("limit");

  const where: Record<string, unknown> = { published: true };
  if (tab !== "همه") {
    where.OR = [{ category: tab }, { level: tab }];
  }

  const settings = await getSettings();
  const headerSlug = settings.articleHeader.trim();

  const [rows, popularRows, registry, distinctRows, agg, categoryRows] = await Promise.all([
    db.article.findMany({
      where,
      orderBy: [{ publishedISO: "desc" }],
      ...(limit ? { take: Number(limit) } : {}),
    }),
    db.article.findMany({ where: { published: true }, orderBy: { views: "desc" }, take: 5 }),
    readArticleRegistry(),
    db.article.findMany({ where: { published: true }, distinct: ["category"], select: { category: true } }),
    // آمار سراسری صفحه (مستقل از فیلتر دسته) — نوار آمار بالای فهرست
    db.article.aggregate({
      where: { published: true },
      _count: { _all: true },
      _sum: { views: true },
      _avg: { readTime: true },
    }),
    // شمارندهٔ هر دسته — روی چیپ‌های فیلتر نمایش داده می‌شود
    db.article.groupBy({
      by: ["category"],
      where: { published: true },
      _count: { _all: true },
    }),
  ]);

  const items = rows.map(hydrate);
  // مقالهٔ هدر — همیشه ابتدای فهرست (فقط وقتی در فیلتر جاری حضور دارد)
  const header = headerSlug ? items.find((a) => a.slug === headerSlug) : undefined;
  const ordered = header ? [header, ...items.filter((a) => a.slug !== headerSlug)] : items;

  // تب‌های دسته‌بندی با آیکون — رجیستری پنل ∪ دسته‌های واقعی روی مقالات
  const merged = new Map<string, ManagedCategory>();
  for (const cat of registry) merged.set(cat.name, cat);
  for (const r of distinctRows) {
    if (r.category && r.category.trim() !== "" && !merged.has(r.category)) {
      merged.set(r.category, { name: r.category, icon: "" });
    }
  }
  const categories = [...merged.values()].sort((a, b) => a.name.localeCompare(b.name, "fa"));
  const categoryCounts = new Map(categoryRows.map((r) => [r.category ?? "", r._count._all]));

  return NextResponse.json({
    items: ordered,
    popular: popularRows.map(hydrate),
    total: rows.length,
    headerSlug,
    categories: categories.map((c) => ({ ...c, count: categoryCounts.get(c.name) ?? 0 })),
    // آمار کلی (برای نوار آمار صفحه) — همیشه بر پایهٔ همهٔ مقالات منتشرشده
    stats: {
      articles: agg._count._all,
      views: agg._sum.views ?? 0,
      readTime: Math.round(agg._avg.readTime ?? 0),
      categories: distinctRows.length,
    },
  });
}
