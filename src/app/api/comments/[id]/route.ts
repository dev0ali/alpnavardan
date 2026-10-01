import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isPanelRole } from "@/lib/roles";
import { apiErr } from "@/lib/admin-helpers";
import { toFa, faTodayShort } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * ویرایش/حذف دیدگاه توسط خود نویسنده — تا ۵ دقیقه پس از ثبت.
 * مدیر/ویرایشگر (نقش پنلی) همیشه دسترسی دارند؛ ادمین پنل هم مسیر مستقل
 * /api/admin/comments را دارد که بدون محدودیت زمانی است.
 */

const EDIT_WINDOW_MS = 5 * 60 * 1000;

async function loadContext(req: NextRequest, id: string) {
  const session = await getSessionUser(req);
  if (!session) return { error: NextResponse.json({ error: "ابتدا وارد حساب خود شوید." }, { status: 401 }) };
  const comment = await db.comment.findUnique({ where: { id } });
  if (!comment) return { error: NextResponse.json({ error: "دیدگاه یافت نشد." }, { status: 404 }) };
  const isOwner = comment.ownerId === session.id;
  const withinWindow = isOwner && Date.now() - new Date(comment.createdAt).getTime() <= EDIT_WINDOW_MS;
  const isPanel = isPanelRole(session.role);
  if (!withinWindow && !isPanel) {
    if (isOwner) {
      return { error: NextResponse.json({ error: "مهلت ۵ دقیقه‌ای ویرایش این دیدگاه گذشته است." }, { status: 403 }) };
    }
    return { error: NextResponse.json({ error: "اجازهٔ تغییر این دیدگاه را ندارید." }, { status: 403 }) };
  }
  return { session, comment, isOwner, withinWindow, isPanel };
}

/** PATCH /api/comments/[id] — ویرایش متن دیدگاه (نویسنده تا ۵ دقیقه). */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const ctx = await loadContext(req, id);
  if (ctx.error) return ctx.error;

  const body = (await req.json().catch(() => null)) as { body?: string } | null;
  const text = String(body?.body ?? "").trim();
  if (text.length < 5) {
    return NextResponse.json({ error: "متن دیدگاه دست‌کم ۵ نویسه باشد." }, { status: 400 });
  }
  if (text.length > 800) {
    return NextResponse.json({ error: "متن دیدگاه بیش از حد بلند است." }, { status: 400 });
  }

  // ویرایش توسط خود نویسنده برچسب تاریخ را به امروز به‌روز می‌کند
  const dateLabel = ctx.isOwner && ctx.withinWindow ? faTodayShort() : ctx.comment.dateLabel;
  const updated = await db.comment.update({ where: { id }, data: { body: text, dateLabel } });
  return NextResponse.json({
    ok: true,
    comment: { id: updated.id, body: updated.body, dateLabel: toFa(updated.dateLabel) },
  });
}

/** DELETE /api/comments/[id] — حذف دیدگاه (نویسنده تا ۵ دقیقه، نقش پنلی همیشه). */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const ctx = await loadContext(req, id);
  if (ctx.error) return ctx.error;
  await db.comment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
