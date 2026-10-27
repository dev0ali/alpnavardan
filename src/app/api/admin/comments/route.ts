import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guard } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * مدیریت دیدگاه‌ها:
 *  GET              → همهٔ دیدگاه‌ها (approved/منتظر تایید) — تازه‌ترین اول
 *  POST {id, approve}  → ادیت تایید/رد دیدگاه
 *  PUT {id, body, name?} → ویرایش متن (و نام نمایشی) دیدگاه
 *  DELETE ?id=      → حذف
 */

const check = (s: unknown) => String(s === true || s === "true" || s === 1 || s === "1" ? true : false);

async function loadOne(id: string) {
  return db.comment.findUnique({ where: { id } });
}

/** GET /api/admin/comments — moderation queue, newest first. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const items = await db.comment.findMany({ orderBy: { createdAt: "desc" } });
  const pending = items.filter((c) => !c.approved).length;
  return NextResponse.json({ items, total: items.length, pending });
}

/** POST /api/admin/comments — approve/reject. */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const payload = (await req.json().catch(() => null)) as { id?: string; approve?: unknown } | null;
  const id = String(payload?.id ?? "");
  if (!id) return apiErr("شناسه دیدگاه الزامی است.");
  const previous = await loadOne(id);
  if (!previous) return apiErr("دیدگاه یافت نشد.", 404);
  const approve = check(payload?.approve);
  try {
    await db.comment.update({
      where: { id },
      data: approve ? { approved: true, approvedAt: new Date() } : { approved: false, approvedAt: null },
    });
    await logAudit("مدیر", "update", "دیدگاه", id, approve ? `دیدگاه «${previous.name}» تایید شد` : `دیدگاه «${previous.name}» رد شد`);
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}

/** PUT /api/admin/comments — ویرایش متن/نام دیدگاه. */
export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const payload = (await req.json().catch(() => null)) as { id?: string; body?: string; name?: string } | null;
  const id = String(payload?.id ?? "");
  if (!id) return apiErr("شناسه دیدگاه الزامی است.");
  const body = String(payload?.body ?? "").trim();
  const name = String(payload?.name ?? "").trim();
  if (!body || body.length < 5) return apiErr("متن دیدگاه حداقل ۵ نویسه است.");
  if (body.length > 800) return apiErr("متن دیدگاه بیش از حد بلند است.");
  if (!name || name.length > 60) return apiErr("نام نمایشی نامعتبر است.");
  const previous = await loadOne(id);
  if (!previous) return apiErr("دیدگاه یافت نشد.", 404);
  try {
    await db.comment.update({
      where: { id },
      data: { body, name },
    });
    await logAudit("مدیر", "update", "دیدگاه", id, `متن/نام دیدگاه «${previous.name}» ویرایش شد`);
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE /api/admin/comments?id= */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه دیدگاه الزامی است.");
  try {
    await db.comment.delete({ where: { id } });
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}
