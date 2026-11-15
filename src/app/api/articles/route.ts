import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const hydrate = (a: Record<string, unknown>): Record<string, unknown> & { tags: unknown } => ({
  ...a,
  tags: JSON.parse(String(a.tags)),
});

/** GET /api/articles — فهرست مقالات (بدون دسته‌بندی) + مقالهٔ پین‌شده + آمار کلی. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = sp.get("limit");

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

  return NextResponse.json({
    items: ordered.map(withAvatar),
    total: rows.length,
    headerSlug,
    stats: {
      articles: agg._count._all,
      readTime: Math.round(agg._avg.readTime ?? 0),
      topics: topics.size,
      tagTotal,
    },
  });
}
