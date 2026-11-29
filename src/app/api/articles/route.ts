import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { ARTICLE_TOPIC_META, articleMatchesTopicMeta } from "@/lib/article-topics";

export const dynamic = "force-dynamic";

const hydrate = (a: Record<string, unknown>): Record<string, unknown> & { tags: unknown } => ({
  ...a,
  tags: JSON.parse(String(a.tags)),
});

/** GET /api/articles — فهرست مقالات (بدون دسته‌بندی) + مقالهٔ پین‌شده + آمار کلی.
 *  با پارامتر page/pageSize فقط همان صفحه برمی‌گردد (نه همهٔ مقالات). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = sp.get("limit");
  const q = sp.get("q")?.trim() ?? "";
  const topic = sp.get("topic")?.trim() ?? "";
  const topicTitle = sp.get("topicTitle")?.trim() ?? undefined;
  const hasPage = sp.has("page");
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(24, Math.max(1, Number(sp.get("pageSize") ?? 6) || 6));

  const where: Record<string, unknown> = { published: true };

  const settings = await getSettings();
  const headerSlug = settings.articleHeader.trim();

  const [rows, agg, members, topicRows] = await Promise.all([
    db.article.findMany({
      where,
      orderBy: [{ publishedISO: "desc" }],
      ...(limit ? { take: Number(limit) } : {}),
    }),
    db.article.aggregate({
      where: { published: true },
      _count: { _all: true },
      _avg: { readTime: true },
    }),
    // اعضای سایت — برای عکس پروفایل نویسندهٔ مقاله‌ها (تطبیق با نام کامل)
    db.member.findMany({ select: { fullName: true, avatar: true } }),
    // برچسب‌های همهٔ مقالات — شمارش «دسته‌های موضوعی» (موضوعات = برچسب‌ها)
    db.article.findMany({ where: { published: true }, select: { tags: true } }),
  ]);

  /* عکس پروفایل نویسنده — نویسندهٔ عضو سایت است؟ دایرهٔ کنار نامش عکسش می‌شود */
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }
  const withAvatar = (a: Record<string, unknown> & { tags: unknown }) => ({
    ...a,
    authorAvatar: avatarOf.get(String(a.author ?? "").trim()) ?? null,
  });

  /* دسته‌های موضوعی — موضوعات (برچسب‌های) به‌کاررفته در مقالات
     + مجموع تعداد برچسب‌ها (شمارش کل برچسب‌های به‌کاررفته در همهٔ مقالات) */
  const topics = new Set<string>();
  let tagTotal = 0;
  for (const r of topicRows) {
    const tags = JSON.parse(String(r.tags)) as string[];
    for (const t of tags) {
      if (!t) continue;
      topics.add(t);
      tagTotal += 1;
    }
  }

  const items = rows.map(hydrate);
  // مقالهٔ هدر — همیشه ابتدای فهرست
  const header = headerSlug ? items.find((a) => a.slug === headerSlug) : undefined;
  const ordered = header ? [header, ...items.filter((a) => a.slug !== headerSlug)] : items;

  const stats = {
    articles: agg._count._all,
    readTime: Math.round(agg._avg.readTime ?? 0),
    topics: topics.size,
    tagTotal,
  };

  /* ── حالت صفحه‌بندی‌شده: فقط همان صفحه به کلاینت می‌رود ── */
  if (hasPage) {
    const needle = q.toLowerCase();
    let filtered = ordered.filter((a) => {
      if (topic) {
        const ok = articleMatchesTopicMeta(
          {
            title: String(a.title ?? ""),
            excerpt: String(a.excerpt ?? ""),
            kind: String(a.kind ?? ""),
            tags: Array.isArray(a.tags) ? (a.tags as string[]) : [],
          },
          topic,
          topicTitle
        );
        if (!ok) return false;
      }
      if (!needle) return true;
      const tags = Array.isArray(a.tags) ? (a.tags as string[]) : [];
      return [a.title, a.excerpt, a.author, a.kind, ...tags]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });

    const featured = filtered.find((a) => a.slug === headerSlug) ?? filtered[0] ?? null;
    const rest = featured ? filtered.filter((a) => a.slug !== featured.slug) : filtered;
    const totalPages = Math.max(1, Math.ceil(rest.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pageItems = rest.slice((safePage - 1) * pageSize, safePage * pageSize);

    // شمارش هر موضوع ساختاریافته روی «همهٔ» مقالات (نه فقط صفحهٔ جاری)
    const topicCounts: Record<string, number> = {};
    for (const t of ARTICLE_TOPIC_META) {
      topicCounts[t.id] =
        t.id === "all"
          ? ordered.length
          : ordered.filter((a) =>
              articleMatchesTopicMeta(
                {
                  title: String(a.title ?? ""),
                  excerpt: String(a.excerpt ?? ""),
                  kind: String(a.kind ?? ""),
                  tags: Array.isArray(a.tags) ? (a.tags as string[]) : [],
                },
                t.id,
                t.title
              )
            ).length;
    }

    return NextResponse.json({
      items: pageItems.map(withAvatar),
      featured: featured ? withAvatar(featured) : null,
      total: filtered.length,
      page: safePage,
      pageSize,
      totalPages,
      topicCounts,
      headerSlug,
      stats,
    });
  }

  return NextResponse.json({
    items: ordered.map(withAvatar),
    total: rows.length,
    headerSlug,
    stats,
  });
}
