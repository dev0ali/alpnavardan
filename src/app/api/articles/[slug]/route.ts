import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const hydrate = (a: Record<string, unknown>) => ({ ...a, tags: JSON.parse(String(a.tags)) });

/** GET /api/articles/[slug] — article detail + related. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const article = await db.article.findUnique({ where: { slug } });
  if (!article || article.published === false) {
    return NextResponse.json({ error: "مقاله یافت نشد" }, { status: 404 });
  }
  await db.article.update({ where: { slug }, data: { views: { increment: 1 } } });
  const related = await db.article.findMany({
    where: { slug: { not: slug }, published: true, category: article.category },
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
  return NextResponse.json({ article: hydrate(article), related: [...related, ...fallback].map(hydrate) });
}
