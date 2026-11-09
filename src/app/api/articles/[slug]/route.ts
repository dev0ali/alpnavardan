import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { storedSeo } from "@/lib/seo-server";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";

export const dynamic = "force-dynamic";

const hydrate = (a: Record<string, unknown>) => ({ ...a, tags: JSON.parse(String(a.tags)) });

/** GET /api/articles/[slug] — article detail + related. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  // مسیر فارسی Percent-Encoded می‌رسد — دقیقاً یک‌بار decode (ضد Double Encoding)
  const slug = decodePathSegment(slugRaw);
  const article = await db.article.findUnique({ where: { slug } });
  if (!article || article.published === false) {
    // نشانی قدیمی (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("article", slug);
    if (to) return NextResponse.redirect(new URL(`/api/articles/${encodePathSegment(to)}`, req.url), 301);
    return NextResponse.json({ error: "مقاله یافت نشد" }, { status: 404 });
  }
  await db.article.update({ where: { slug }, data: { views: { increment: 1 } } });
  // مقالات مرتبط — تازه‌ترین‌ها (به‌جز خود مقاله) + تکمیل با پربازدیدترین‌ها
  const related = await db.article.findMany({
    where: { slug: { not: slug }, published: true },
    take: 3,
    orderBy: { publishedISO: "desc" },
  });
  const fallback =
    related.length < 3
      ? await db.article.findMany({
          where: { slug: { notIn: [slug, ...related.map((r) => r.slug)] }, published: true },
          take: 3 - related.length,
          orderBy: { views: "desc" },
        })
      : [];
  // تنظیمات سئوی مقاله (تب SEO) — برای head سمت کلاینت در ناوبری درون‌برنامه‌ای
  const seo = await storedSeo("article", article.slug);
  /* عکس پروفایل نویسنده — نویسندهٔ عضو سایت است؟ دایرهٔ کنار نامش عکسش می‌شود */
  const members = await db.member.findMany({ select: { fullName: true, avatar: true } });
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }
  const withAvatar = (a: Record<string, unknown>) => ({
    ...a,
    authorAvatar: avatarOf.get(String(a.author ?? "").trim()) ?? null,
  });
  return NextResponse.json({
    article: withAvatar(hydrate(article)),
    related: [...related, ...fallback].map(hydrate).map(withAvatar),
    seo,
  });
}
