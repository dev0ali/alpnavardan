import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guardAdmin } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

/** GET /api/admin/messages — contact form inbox, newest first. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const items = await db.contactMessage.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ items, total: items.length });
}

/** POST /api/admin/messages — mark all unseen messages as seen (called when the section opens). */
export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  try {
    const { count } = await db.contactMessage.updateMany({
      where: { seenByAdmin: false },
      data: { seenByAdmin: true },
    });
    return NextResponse.json({ ok: true, marked: count });
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE /api/admin/messages?id= */
export async function DELETE(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه پیام الزامی است.");
  try {
    await db.contactMessage.delete({ where: { id } });
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}
