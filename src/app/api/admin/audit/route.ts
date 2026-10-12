import { NextRequest, NextResponse } from "next/server";
import { guardAdmin } from "@/lib/admin-helpers";
import { db } from "@/lib/db";

/** Audit trail reader — latest entries first, optional entity filter. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const entity = req.nextUrl.searchParams.get("entity") ?? "";
  const take = Math.min(Number(req.nextUrl.searchParams.get("take") ?? 200) || 200, 500);
  const items = await db.auditLog.findMany({
    where: entity ? { entity } : undefined,
    orderBy: { createdAt: "desc" },
    take,
  });
  return NextResponse.json({ items, total: items.length });
}
