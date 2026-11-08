import { NextRequest, NextResponse } from "next/server";
import { guardAdmin } from "@/lib/admin-helpers";
import { db } from "@/lib/db";

/** Audit trail reader — latest entries first, optional entity filter.
 *  ردیف‌های مربوط به IP اعضا (مشاهده و خروجی) نمایش داده نمی‌شوند — خواستهٔ
 *  صاحب سایت؛ ثبتِ خروجی CSV در دیتابیس می‌ماند (سابقهٔ امنیتی). */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const entity = req.nextUrl.searchParams.get("entity") ?? "";
  const take = Math.min(Number(req.nextUrl.searchParams.get("take") ?? 200) || 200, 500);
  const items = await db.auditLog.findMany({
    where: {
      AND: [
        ...(entity ? [{ entity }] : []),
        { entity: { notIn: ["IP اعضا", "IP عضو"] } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take,
  });
  return NextResponse.json({ items, total: items.length });
}
