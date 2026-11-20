import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { faTodayShort, toFa } from "@/lib/fa";
import { memberAvatarsById } from "@/lib/author-profile";
import { decodePathSegment } from "@/lib/slug";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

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
  const { slug: slugRaw } = await params;
  // مسیر فارسی Percent-Encoded می‌رسد — دقیقاً یک‌بار decode (ضد Double Encoding)
  const slug = decodePathSegment(slugRaw);
  try {
    const rows = await db.comment.findMany({
      where: { articleSlug: slug, approved: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    // عکس پروفایل نویسندهٔ هر دیدگاه — با شناسهٔ حساب (ownerId)
    const avatars = await memberAvatarsById(rows.map((c) => c.ownerId));
    return NextResponse.json({
      comments: rows.map((c) => ({
        id: c.id,
        name: c.name,
        body: c.body,
        dateLabel: toFa(c.dateLabel),
        ownerId: c.ownerId,
        createdAt: c.createdAt,
        avatar: avatars.get(c.ownerId) ?? "",
      })),
    });
  } catch {
    const rows = await db.$queryRaw<Row[]>`
      SELECT id, name, body, dateLabel, ownerId, createdAt FROM Comment
      WHERE articleSlug = ${slug} AND approved = 1
      ORDER BY createdAt DESC LIMIT 50`;
    // fallback قدیمی — عکس پروفایل‌ها در فال‌بک مالی قلم ساده فقط ownerId برمی‌گردد
    const avatars = await memberAvatarsById(rows.map((c) => c.ownerId ?? ""));
    return NextResponse.json({
      comments: rows.map((c) => ({ ...c, dateLabel: toFa(c.dateLabel), avatar: avatars.get(c.ownerId ?? "") ?? "" })),
    });
  }
}

/** POST /api/articles/[slug]/comments — add a دیدگاه to an article. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  // مسیر فارسی Percent-Encoded می‌رسد — دقیقاً یک‌بار decode (ضد Double Encoding)
  const slug = decodePathSegment(slugRaw);

  // بدنهٔ بسیار بزرگ را قبل از parse رد کن (ضد فشار بر دیتابیس — ۲-۲)
  const declaredLen = Number(req.headers.get("content-length") ?? "0");
  if (declaredLen > 32 * 1024) {
    return NextResponse.json({ error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  }

  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const text = String(body?.body ?? "").trim();

  // میدان تله (honeypot) — فرم واقعی هرگز «website» نمی‌فرستد؛ ربات‌ها پرش می‌کنند
  if (String(body?.website ?? "").trim() !== "") {
    return NextResponse.json({ ok: true, comment: { name, body: text.slice(0, 80), dateLabel: faTodayShort() } });
  }

  if (!name || text.length < 5) {
    return NextResponse.json({ error: "نام و متن دیدگاه (حداقل ۵ نویسه) الزامی است." }, { status: 400 });
  }
  if (text.length > 800 || name.length > 60) {
    return NextResponse.json({ error: "متن دیدگاه بیش از حد بلند است." }, { status: 400 });
  }

  // محدودیت نرخ: هر IP و (در صورت ورود) هر حساب — ۶ دیدگاه در ۱۰ دقیقه (۲-۲)
  const ip = getClientIp(req);
  const byIp = rateLimit(`comment:${ip}`, 6, 10 * 60_000);
  if (!byIp.ok) {
    return NextResponse.json(
      { error: `برای ارسال دیدگاه بعدی ${toFa(byIp.retryAfterSec)} ثانیه صبر کنید.` },
      { status: 429 }
    );
  }

  const article = await db.article.findUnique({ where: { slug } });
  if (!article) {
    return NextResponse.json({ error: "مقاله یافت نشد" }, { status: 404 });
  }

  const dateLabel = faTodayShort();
  const session = await getSessionUser(req);
  if (session) {
    const byUser = rateLimit(`comment:u:${session.id}`, 6, 10 * 60_000);
    if (!byUser.ok) {
      return NextResponse.json(
        { error: `برای ارسال دیدگاه بعدی ${toFa(byUser.retryAfterSec)} ثانیه صبر کنید.` },
        { status: 429 }
      );
    }
  }

  try {
    const after = await db.article.findUnique({ where: { slug } });
    void after;
    const selfApproved = session?.role === "admin" || session?.role === "editor";
    const c = await db.comment.create({
      data: {
        articleSlug: slug,
        name,
        body: text,
        dateLabel,
        reportSlug: "",
        ownerId: session?.id ?? "",
        approved: selfApproved,
        approvedAt: selfApproved ? new Date() : null,
      },
    });
    if (!selfApproved) {
      await db.auditLog.create({
        data: { actor: name, action: "create", entity: "دیدگاه (در انتظار تایید)", entityId: c.id, detail: `دیدگاه جدید روی مقاله «${slug}» — در انتظار تایید` },
      });
    }
    return NextResponse.json({ comment: { id: c.id, name: c.name, body: c.body, dateLabel: c.dateLabel, approved: selfApproved }, ok: true });
  } catch {
    // Stale in-memory client (no articleSlug field) → raw insert.
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    await db.$executeRaw`
      INSERT INTO Comment (id, reportSlug, articleSlug, name, body, dateLabel, createdAt)
      VALUES (${id}, '', ${slug}, ${name}, ${text}, ${dateLabel}, ${new Date().toISOString()})`;
    return NextResponse.json({ comment: { id, name, body: text, dateLabel }, ok: true });
  }
}
