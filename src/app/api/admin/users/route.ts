import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, auditActor, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { isValidEmail, isValidPhone, normalizeDigits } from "@/lib/fa";
import { PANEL_ROLES, type PanelRole } from "@/lib/roles";
import { defaultDocsFor, normalizeDocs, type UserDoc } from "@/lib/user-docs";

export const dynamic = "force-dynamic";

/* ── انواع ── */

interface BookingRow {
  id: string;
  programSlug: string;
  programTitle: string;
  programImage: string;
  startDateLabel: string;
  guests: number;
  trackingCode: string;
  status: string;
  createdAt: string;
}

const SAFE_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  avatar: true,
  label: true,
  labelColor: true,
  docsJson: true,
  plan: true,
  city: true,
  experience: true,
  trackingCode: true,
  createdAt: true,
  passwordHash: true,
};

type MemberRow = {
  id: string; fullName: string; email: string; phone: string; role: string;
  avatar: string; label: string; labelColor: string; docsJson: string;
  plan: string; city: string; experience: string; trackingCode: string;
  createdAt: Date; passwordHash: string;
};

const shape = (m: MemberRow) => ({
  id: m.id,
  fullName: m.fullName,
  email: m.email,
  phone: m.phone,
  role: m.role,
  avatar: m.avatar,
  label: m.label,
  labelColor: m.labelColor,
  docs: normalizeDocs(JSON.parse(m.docsJson || "[]")) ?? [],
  plan: m.plan,
  city: m.city,
  experience: m.experience,
  trackingCode: m.trackingCode,
  createdAt: m.createdAt,
  hasPassword: m.passwordHash !== "",
});

const parseRole = (v: unknown): PanelRole | null =>
  PANEL_ROLES.includes(v as PanelRole) ? (v as PanelRole) : null;

/** ثبت‌نام‌های کاربر — تطبیق با ایمیل یا موبایل ثبت‌شده در ثبت‌نام‌ها. */
async function bookingsFor(member: MemberRow): Promise<BookingRow[]> {
  const ids = [member.phone, member.email].map((v) => v.trim()).filter(Boolean);
  if (ids.length === 0) return [];
  const bookings = await db.booking.findMany({
    where: { OR: ids.flatMap((v) => [{ phone: v }, { email: v }]) },
    orderBy: { createdAt: "desc" },
  });
  const programs = await db.program.findMany({
    select: { slug: true, title: true, image: true, startDateLabel: true },
  });
  const bySlug = new Map(programs.map((p) => [p.slug, p]));
  return bookings.map((b) => ({
    id: b.id,
    programSlug: b.programSlug,
    programTitle: bySlug.get(b.programSlug)?.title ?? b.programSlug,
    programImage: bySlug.get(b.programSlug)?.image ?? "",
    startDateLabel: bySlug.get(b.programSlug)?.startDateLabel ?? "",
    guests: b.guests,
    trackingCode: b.trackingCode,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
  }));
}

/** GET /api/admin/users — فهرست حساب‌ها؛ ?id= → جزئیات یک کاربر با ثبت‌نام‌ها. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    const member = await db.member.findUnique({ where: { id }, select: SAFE_SELECT });
    if (!member) return apiErr("کاربر یافت نشد.", 404);
    return NextResponse.json({ ok: true, item: shape(member), bookings: await bookingsFor(member) });
  }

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
        docsJson: await defaultDocsFor(),
      },
      select: SAFE_SELECT,
    });
    await logAudit(actor, "create", "کاربر", member.id, `ساخت حساب ${fullName} با نقش ${role}`);
    return NextResponse.json({ ok: true, item: shape(member) });
  } catch (e) {
    return dbError(e, "حسابی با این ایمیل/شماره قبلاً ثبت شده است.");
  }
}

/** PUT /api/admin/users — ویرایش کامل: نام، ایمیل، موبایل، رمز، نقش، آواتار، لیبل و رنگ، مدارک. */
export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);
  const me = await getSessionUser(req);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(body?.id ?? "");
  if (!id) return apiErr("شناسه کاربر الزامی است.");

  const target = await db.member.findUnique({ where: { id }, select: SAFE_SELECT });
  if (!target) return apiErr("کاربر یافت نشد.", 404);

  const data: Record<string, unknown> = {};
  const changes: string[] = [];

  if (body?.fullName !== undefined) {
    const fullName = String(body.fullName).trim();
    if (fullName.length < 3) return apiErr("نام و نام خانوادگی را کامل وارد کنید.");
    if (fullName !== target.fullName) { data.fullName = fullName; changes.push("نام"); }
  }

  if (body?.email !== undefined) {
    const email = String(body.email).trim();
    if (email && !isValidEmail(email)) return apiErr("ایمیل واردشده معتبر نیست.");
    if (email !== target.email) {
      if (email) {
        const dup = await db.member.findFirst({ where: { email, NOT: { id } } });
        if (dup) return apiErr("ایمیل واردشده متعلق به حساب دیگری است.", 409);
      }
      data.email = email;
      changes.push("ایمیل");
    }
  }

  if (body?.phone !== undefined) {
    const phone = normalizeDigits(String(body.phone)).trim();
    if (phone && !isValidPhone(phone)) return apiErr("شماره موبایل معتبر نیست (۰۹xxxxxxxxx).");
    if (phone !== target.phone) {
      if (phone) {
        const dup = await db.member.findFirst({ where: { phone, NOT: { id } } });
        if (dup) return apiErr("شماره موبایل متعلق به حساب دیگری است.", 409);
      }
      data.phone = phone;
      changes.push("موبایل");
    }
  }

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
    if (role !== target.role) { data.role = role; changes.push(`نقش → ${role}`); }
  }

  if (body?.password !== undefined) {
    const password = String(body.password);
    if (password.length > 0) {
      if (password.length < 6) return apiErr("رمز عبور باید دست‌کم ۶ نویسه باشد.");
      data.passwordHash = hashPassword(password);
      changes.push("بازنشانی رمز");
    }
  }

  if (body?.avatar !== undefined) {
    const avatar = String(body.avatar);
    if (avatar !== "" && !avatar.startsWith("data:image/")) return apiErr("آواتار فقط تصویر مجاز است.");
    if (avatar.length > 300 * 1024) return apiErr("حجم تصویر پروفایل زیاد است.");
    if (avatar !== target.avatar) { data.avatar = avatar; changes.push("عکس پروفایل"); }
  }

  if (body?.label !== undefined || body?.labelColor !== undefined) {
    const label = body?.label !== undefined ? String(body.label).trim().slice(0, 40) : target.label;
    const labelColor = body?.labelColor !== undefined ? String(body.labelColor).trim() : target.labelColor;
    const hex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
    if (labelColor && !hex.test(labelColor)) return apiErr("رنگ برچسب باید کد hex معتبر باشد (مثل #E8A838).");
    if (label !== target.label || labelColor !== target.labelColor) {
      data.label = label;
      data.labelColor = labelColor;
      changes.push(label ? `برچسب «${label}»` : "حذف برچسب");
    }
  }

  if (body?.docs !== undefined) {
    const docs = normalizeDocs(body.docs);
    if (!docs) return apiErr("ساختار مدارک نامعتبر است.");
    data.docsJson = JSON.stringify(docs);
    if (data.docsJson !== target.docsJson) changes.push("مدارک");
  }

  if (body?.newField !== undefined) {
    const nf = body.newField as Record<string, unknown>;
    const name = String(nf?.name ?? "").trim().slice(0, 60);
    const kind = nf?.kind === "send" ? "send" : nf?.kind === "receive" ? "receive" : null;
    const forAll = Boolean(nf?.forAll);
    if (name.length < 2) return apiErr("نام فیلد را وارد کنید (دست‌کم ۲ نویسه).");
    if (!kind) return apiErr("نوع فیلد (ارسالی/دریافتی) را انتخاب کنید.");
    const entry: UserDoc = {
      id: `doc-${Date.now().toString(36)}`,
      name,
      kind,
      global: forAll,
      userFile: null,
      userStatus: "none",
      adminFile: null,
    };
    const own = normalizeDocs(JSON.parse(target.docsJson || "[]")) ?? [];
    if (own.some((d) => d.name === name)) return apiErr("فیلدی با این نام برای این کاربر وجود دارد.");
    data.docsJson = JSON.stringify([...own, entry]);
    changes.push(`فیلد «${name}»`);

    if (forAll) {
      // قالب سراسری + افزودن به همه کاربران بلا استثنا
      const { addDocTemplate } = await import("@/lib/user-docs");
      await addDocTemplate({ id: entry.id, name, kind });
      const others = await db.member.findMany({
        where: { NOT: { id } },
        select: { id: true, docsJson: true },
      });
      for (const m of others) {
        const list = normalizeDocs(JSON.parse(m.docsJson || "[]")) ?? [];
        if (list.some((d) => d.tplId === entry.id || d.name === name)) continue;
        await db.member.update({
          where: { id: m.id },
          data: { docsJson: JSON.stringify([...list, { ...entry, id: entry.id, tplId: entry.id }]) },
        });
      }
      changes.push("برای همه کاربران");
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: true, item: shape(target), unchanged: true });
  }

  try {
    const member = await db.member.update({ where: { id }, data, select: SAFE_SELECT });
    await logAudit(actor, "update", "کاربر", id, `${member.fullName} — ${changes.join("، ")}`);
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
