import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guard } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

/** GET /api/admin/members — club members, newest first. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const items = await db.member.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ items, total: items.length });
}

/** DELETE /api/admin/members?id= */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه عضو الزامی است.");
  try {
    await db.member.delete({ where: { id } });
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}
