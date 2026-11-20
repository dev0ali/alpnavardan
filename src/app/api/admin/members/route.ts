import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, auditActor, dbError, guardAdmin } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET/DELETE /api/admin/members — فهرست و حذف اعضای باشگاه.
 *
 * امنیتی (پچ ۲۰۲۶-۱۱-۰۸ — ۱-۱ گزارش بررسی):
 * - فقط نقش admin (guardAdmin) — ویرایشگر به داده‌های اعضا/کاربران دسترسی ندارد.
 * - GET با select صریح: هیچ‌وقت passwordHash، otpSecret، docsJson، شناسه‌های
 *   ربات یا پرچم‌های احراز هویت برنمی‌گردد (قبلاً findMany بدون select بود).
 * - DELETE همان محافظت‌های مسیر «کاربران» را دارد: حذف خود ممنوع، حذف آخرین
 *   مدیر ممنوع، پاک‌سازی لاگ IP اعضا و ثبت گزارش فعالیت.
 */

/** فیلدهای مجاز خروجی — عمداً فاقد هر ستون حساس/احراز هویتی. */
const MEMBER_LIST_SELECT = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  nationalId: true,
  birthLabel: true,
  phone: true,
  email: true,
  plan: true,
  city: true,
  experience: true,
  trackingCode: true,
  isActive: true,
  role: true,
  avatar: true,
  label: true,
  labelColor: true,
  createdAt: true,
} as const;

/** GET /api/admin/members — club members, newest first. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const items = await db.member.findMany({
    orderBy: { createdAt: "desc" },
    select: MEMBER_LIST_SELECT,
  });
  return NextResponse.json({ items, total: items.length });
}

/** DELETE /api/admin/members?id= */
export async function DELETE(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);
  const me = await getSessionUser(req);

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه عضو الزامی است.");
  if (me && me.id === id) return apiErr("نمی‌توانید حساب خودتان را حذف کنید.");

  const target = await db.member.findUnique({ where: { id }, select: { id: true, fullName: true, role: true } });
  if (!target) return apiErr("عضو مورد نظر یافت نشد.", 404);
  if (target.role === "admin") {
    const admins = await db.member.count({ where: { role: "admin" } });
    if (admins <= 1) return apiErr("حداقل یک مدیر باید باقی بماند.");
  }

  try {
    // لاگ IP اعضا هم‌زمان با حساب صاحبش پاک می‌شود (سیاست حریم خصوصی نسخهٔ ۴)
    await db.memberIpLog.deleteMany({ where: { userId: id } });
    await db.member.delete({ where: { id } });
    await logAudit(actor, "delete", "عضو", id, `حذف عضویت ${target.fullName}`);
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}
