import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, auditActor, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { isValidEmail, isValidPhone, normalizeDigits } from "@/lib/fa";
import { PANEL_ROLES, type PanelRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

const SAFE_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  avatar: true,
  plan: true,
  trackingCode: true,
  createdAt: true,
  passwordHash: true,
};

const shape = (m: {
  id: string; fullName: string; email: string; phone: string; role: string;
  avatar: string; plan: string; trackingCode: string; createdAt: Date; passwordHash: string;
}) => ({
  id: m.id,
  fullName: m.fullName,
  email: m.email,
  phone: m.phone,
  role: m.role,
  avatar: m.avatar,
  plan: m.plan,
  trackingCode: m.trackingCode,
  createdAt: m.createdAt,
  hasPassword: m.passwordHash !== "",
});

const parseRole = (v: unknown): PanelRole | null =>
  PANEL_ROLES.includes(v as PanelRole) ? (v as PanelRole) : null;

/** GET /api/admin/users — همه حساب‌ها با نقش و وضعیت رمز (فقط مدیر). */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const members = await db.member.findMany({ orderBy: { createdAt: "desc" }, select: SAFE_SELECT });
  return NextResponse.json({ items: members.map(shape), total: members.length });
}

/** POST /api/admin/users — ساخت حساب جدید (مدیر، ویرایشگر یا عضو) با رمز. */
export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const fullName = String(body?.fullName ?? "").trim();
  const email = String(body?.email ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const password = String(body?.password ?? "");
  const role = parseRole(body?.role);

  if (fullName.length < 3) return apiErr("نام و نام خانوادگی را کامل وارد کنید.");
  if (!email && !phone) return apiErr("ایمیل یا شماره موبایل الزامی است.");
  if (email && !isValidEmail(email)) return apiErr("ایمیل واردشده معتبر نیست.");
  if (phone && !isValidPhone(phone)) return apiErr("شماره موبایل معتبر نیست (۰۹xxxxxxxxx).");
  if (password.length < 6) return apiErr("رمز عبور باید دست‌کم ۶ نویسه باشد.");
  if (!role) return apiErr("سطح دسترسی معتبر نیست.");

  const dup = await db.member.findFirst({ where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] } });
  if (dup) return apiErr("حسابی با این ایمیل/شماره قبلاً ثبت شده است.", 409);

  try {
    const member = await db.member.create({
      data: {
        fullName,
        email,
        phone,
        role,
        passwordHash: hashPassword(password),
        nationalId: "",
        birthLabel: "",
        plan: "",
        city: "",
        experience: "",
        trackingCode: "",
      },
      select: SAFE_SELECT,
    });
    await logAudit(actor, "create", "کاربر", member.id, `ساخت حساب ${fullName} با نقش ${role}`);
    return NextResponse.json({ ok: true, item: shape(member) });
  } catch (e) {
    return dbError(e, "حسابی با این ایمیل/شماره قبلاً ثبت شده است.");
  }
}

/** PUT /api/admin/users — تغییر نقش، نام یا بازنشانی رمز یک حساب. */
export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);
  const me = await getSessionUser(req);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(body?.id ?? "");
  if (!id) return apiErr("شناسه کاربر الزامی است.");

  const target = await db.member.findUnique({ where: { id } });
  if (!target) return apiErr("کاربر یافت نشد.", 404);

  const data: Record<string, unknown> = {};

  if (body?.role !== undefined) {
    const role = parseRole(body.role);
    if (!role) return apiErr("سطح دسترسی معتبر نیست.");
    if (me && me.id === id && role !== "admin") {
      return apiErr("نمی‌توانید نقش حساب خودتان را تنزل دهید.");
    }
    if (target.role === "admin" && role !== "admin") {
      const admins = await db.member.count({ where: { role: "admin" } });
      if (admins <= 1) return apiErr("حداقل یک مدیر باید باقی بماند — ابتدا مدیر دیگری تعیین کنید.");
    }
    data.role = role;
  }

  if (body?.fullName !== undefined) {
    const fullName = String(body.fullName).trim();
    if (fullName.length < 3) return apiErr("نام و نام خانوادگی را کامل وارد کنید.");
    data.fullName = fullName;
  }

  if (body?.password !== undefined) {
    const password = String(body.password);
    if (password.length < 6) return apiErr("رمز عبور باید دست‌کم ۶ نویسه باشد.");
    data.passwordHash = hashPassword(password);
  }

  if (Object.keys(data).length === 0) return apiErr("چیزی برای به‌روزرسانی ارسال نشده است.");

  try {
    const member = await db.member.update({ where: { id }, data, select: SAFE_SELECT });
    const what = [
      data.role !== undefined ? `نقش → ${data.role}` : "",
      data.fullName !== undefined ? "نام" : "",
      data.passwordHash !== undefined ? "بازنشانی رمز" : "",
    ].filter(Boolean).join("، ");
    await logAudit(actor, "update", "کاربر", id, `${member.fullName} — ${what}`);
    return NextResponse.json({ ok: true, item: shape(member) });
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE /api/admin/users?id= — حذف حساب (خودتان و آخرین مدیر حذف نمی‌شوند). */
export async function DELETE(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);
  const me = await getSessionUser(req);

  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) return apiErr("شناسه کاربر الزامی است.");
  if (me && me.id === id) return apiErr("نمی‌توانید حساب خودتان را حذف کنید.");

  const target = await db.member.findUnique({ where: { id } });
  if (!target) return apiErr("کاربر یافت نشد.", 404);
  if (target.role === "admin") {
    const admins = await db.member.count({ where: { role: "admin" } });
    if (admins <= 1) return apiErr("حداقل یک مدیر باید باقی بماند.");
  }

  try {
    await db.member.delete({ where: { id } });
    await logAudit(actor, "delete", "کاربر", id, `حذف حساب ${target.fullName}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
