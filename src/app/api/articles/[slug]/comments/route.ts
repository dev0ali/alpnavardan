import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { faTodayShort, toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

type Row = { id: string; name: string; body: string; dateLabel: string; ownerId: string; createdAt: string };

/**
 * GET /api/articles/[slug]/comments — list دیدگاه‌های یک مقاله.
 * Typed path first; raw-SQL fallback for a dev server still holding a
 * Prisma client generated before the articleSlug column existed.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  try {
    const rows = await db.comment.findMany({
      where: { articleSlug: slug },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return NextResponse.json({ comments: rows.map((c) => ({ id: c.id, name: c.name, body: c.body, dateLabel: toFa(c.dateLabel), ownerId: c.ownerId, createdAt: c.createdAt })) });
  } catch {
    const rows = await db.$queryRaw<Row[]>`
      SELECT id, name, body, dateLabel, ownerId, createdAt FROM Comment
      WHERE articleSlug = ${slug}
      ORDER BY createdAt DESC LIMIT 50`;
    return NextResponse.json({ comments: rows.map((c) => ({ ...c, dateLabel: toFa(c.dateLabel) })) });
  }
}

/** POST /api/articles/[slug]/comments — add a دیدگاه to an article. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const text = String(body?.body ?? "").trim();
  if (!name || text.length < 5) {
    return NextResponse.json({ error: "نام و متن دیدگاه (حداقل ۵ نویسه) الزامی است." }, { status: 400 });
  }
  if (text.length > 800 || name.length > 60) {
    return NextResponse.json({ error: "متن دیدگاه بیش از حد بلند است." }, { status: 400 });
  }

  const article = await db.article.findUnique({ where: { slug } });
  if (!article) {
    return NextResponse.json({ error: "مقاله یافت نشد" }, { status: 404 });
  }

  const dateLabel = faTodayShort();
  const session = await getSessionUser(req);

  try {
    const c = await db.comment.create({
      data: { articleSlug: slug, name, body: text, dateLabel, reportSlug: "", ownerId: session?.id ?? "" },
    });
    return NextResponse.json({ comment: { id: c.id, name: c.name, body: c.body, dateLabel: c.dateLabel }, ok: true });
  } catch {
    // Stale in-memory client (no articleSlug field) → raw insert.
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    await db.$executeRaw`
      INSERT INTO Comment (id, reportSlug, articleSlug, name, body, dateLabel, createdAt)
      VALUES (${id}, '', ${slug}, ${name}, ${text}, ${dateLabel}, ${new Date().toISOString()})`;
    return NextResponse.json({ comment: { id, name, body: text, dateLabel }, ok: true });
  }
}
