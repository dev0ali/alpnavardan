import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, auditActor, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { getSessionUser, hashPassword, joinFullName, MAX_BIO_LEN, MIN_PASSWORD_LEN } from "@/lib/auth";
import { isValidEmail, isValidPhone, normalizeDigits, toFa } from "@/lib/fa";
import { PANEL_ROLES, type PanelRole } from "@/lib/roles";
import { defaultDocsFor, normalizeDocs, type UserDoc } from "@/lib/user-docs";
import { sendWelcomeNotification, dispatchNotify } from "@/lib/notify-dispatch";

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
  /** نام ثبت‌نام‌کننده */
  fullName: string;
  /** اعضای همراه ثبت‌نام‌شده (به‌جز خود ثبت‌نام‌کننده) */
  companions: { firstName: string; lastName: string }[];
  hasVehicle: boolean;
}

const SAFE_SELECT = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  bio: true,
  teamRole: true,
  isActive: true,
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
  id: string; fullName: string; firstName: string; lastName: string; bio: string; teamRole: string;
  isActive: boolean; email: string; phone: string; role: string;
  avatar: string; label: string; labelColor: string; docsJson: string;
  plan: string; city: string; experience: string; trackingCode: string;
  createdAt: Date; passwordHash: string;
};

const shape = (m: MemberRow) => ({
  id: m.id,
  fullName: m.fullName,
  firstName: m.firstName,
  lastName: m.lastName,
  bio: m.bio,
  teamRole: m.teamRole,
  isActive: m.isActive,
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

/** ثبت‌نام‌های کاربر — تطبیق با شناسهٔ حساب و در نبودن آن با ایمیل/موبایل. */
async function bookingsFor(member: MemberRow): Promise<BookingRow[]> {
  const ids = [member.phone, member.email].map((v) => v.trim()).filter(Boolean);
  const bookings = await db.booking.findMany({
    where: {
      OR: [
        { memberId: member.id },
        ...(ids.length > 0 ? ids.flatMap((v) => [{ phone: v }, { email: v }]) : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    distinct: ["id"],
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
    fullName: b.fullName,
    companions: parseCompanions(b.companionsJson),
    hasVehicle: b.hasVehicle,
  }));
}

/** اعضای همراه ذخیره‌شده در JSON — هر خرابی داده → لیست خالی. */
function parseCompanions(json: string): { firstName: string; lastName: string }[] {
  try {
    const raw = JSON.parse(json || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .map((c) => ({ firstName: String(c.firstName ?? "").trim(), lastName: String(c.lastName ?? "").trim() }))
      .filter((c) => c.firstName || c.lastName);
  } catch {
    return [];
  }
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

/** اعتبارسنجی مشترک نام/ایمیل/موبایل — هر دو بخش نام الزامی‌اند. */
const checkName = (firstName: string, lastName: string): string | null => {
  if (firstName.trim().length < 2) return "نام را کامل وارد کنید.";
  if (lastName.trim().length < 2) return "نام خانوادگی را کامل وارد کنید.";
  return null;
};

const checkEmail = (email: string): string | null => {
  if (!email.trim()) return "ایمیل الزامی است.";
  if (!isValidEmail(email)) return "ایمیل واردشده معتبر نیست.";
  return null;
};

const checkPhone = (phone: string): string | null => {
  if (!phone.trim()) return "شماره موبایل الزامی است.";
  if (!isValidPhone(phone)) return "شماره موبایل معتبر نیست (۰۹xxxxxxxxx).";
  return null;
};

const checkPasswordPair = (password: string, confirm: unknown): string | null => {
  if (password.length < MIN_PASSWORD_LEN) return `رمز عبور باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.`;
  if (password !== String(confirm ?? "")) return "تکرار رمز عبور با رمز عبور یکسان نیست.";
  return null;
};

/** POST /api/admin/users — ساخت حساب جدید (مدیر، ویرایشگر یا عضو) با رمز. */
export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const firstName = String(body?.firstName ?? "").trim();
  const lastName = String(body?.lastName ?? "").trim();
  const bio = String(body?.bio ?? "").trim().slice(0, MAX_BIO_LEN);
  const teamRole = String(body?.teamRole ?? "").trim().slice(0, 60);
  const isActive = body?.isActive === undefined ? true : Boolean(body.isActive);
  const email = String(body?.email ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const password = String(body?.password ?? "");
  const role = parseRole(body?.role);

  // سازگاری با کلاینت قدیمی: اگر firstName/lastName نیامده ولی fullName آمده، همان را مبنا بگیر
  let fn = firstName;
  let ln = lastName;
  if ((!fn || !ln) && typeof body?.fullName === "string") {
    const legacy = String(body.fullName).trim().split(/\s+/).filter(Boolean);
    if (!fn && legacy.length > 0) fn = legacy[0];
    if (!ln && legacy.length > 1) ln = legacy.slice(1).join(" ");
  }

  const nameErr = checkName(fn, ln);
  if (nameErr) return apiErr(nameErr);
  const emailErr = checkEmail(email);
  if (emailErr) return apiErr(emailErr);
  const phoneErr = checkPhone(phone);
  if (phoneErr) return apiErr(phoneErr);
  const pwErr = checkPasswordPair(password, body?.confirmPassword ?? body?.passwordConfirm ?? password);
  if (pwErr) return apiErr(pwErr);
  if (!role) return apiErr("سطح دسترسی معتبر نیست.");

  const dup = await db.member.findFirst({ where: { OR: [{ email }, { phone }] } });
  if (dup) return apiErr("حسابی با این ایمیل/شماره قبلاً ثبت شده است.", 409);

  try {
    const member = await db.member.create({
      data: {
        fullName: joinFullName(fn, ln),
        firstName: fn,
        lastName: ln,
        bio,
        teamRole,
        isActive,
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
    // پیام خوش‌آمدگویی در صندوق اعلانات کاربرِ تازه‌ساخته‌شده (idempotent با dedupeKey)
    await sendWelcomeNotification(member.id, member.fullName);
    await logAudit(actor, "create", "کاربر", member.id, `ساخت حساب ${member.fullName} با نقش ${role}`);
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
  /** نام مدارکی که ادمین در همین ذخیره برای کاربر ارسال کرده — پس از ذخیره اعلان می‌شوند */
  let docsSentNames: string[] = [];

  if (body?.firstName !== undefined || body?.lastName !== undefined || body?.fullName !== undefined) {
    // سازگاری با کلاینت قدیمی (fullName تکی) — اولویت با فیلدهای جدا
    let fn = body?.firstName !== undefined ? String(body.firstName).trim() : target.firstName;
    let ln = body?.lastName !== undefined ? String(body.lastName).trim() : target.lastName;
    if ((body?.firstName === undefined || body?.lastName === undefined) && typeof body?.fullName === "string") {
      const legacy = String(body.fullName).trim().split(/\s+/).filter(Boolean);
      if (body?.firstName === undefined && legacy.length > 0) fn = legacy[0];
      if (body?.lastName === undefined && legacy.length > 1) ln = legacy.slice(1).join(" ");
    }
    // رکوردهای قدیمیِ بدون نام جدا — همان fullName ذخیره‌شده مبناست
    if (!target.firstName && !target.lastName && !body?.firstName && !body?.lastName && body?.fullName === undefined) {
      const legacy = target.fullName.trim().split(/\s+/).filter(Boolean);
      if (legacy.length > 0) fn = fn || legacy[0];
      if (legacy.length > 1) ln = ln || legacy.slice(1).join(" ");
    }
    const nameErr = checkName(fn, ln);
    if (nameErr) return apiErr(nameErr);
    const composed = joinFullName(fn, ln);
    if (fn !== target.firstName || ln !== target.lastName || composed !== target.fullName) {
      data.firstName = fn;
      data.lastName = ln;
      data.fullName = composed;
      changes.push("نام");
    }
  }

  if (body?.bio !== undefined) {
    const bio = String(body.bio).trim().slice(0, MAX_BIO_LEN);
    if (bio !== target.bio) { data.bio = bio; changes.push("معرفی کوتاه"); }
  }

  if (body?.teamRole !== undefined) {
    const teamRole = String(body.teamRole).trim().slice(0, 60);
    if (teamRole !== target.teamRole) { data.teamRole = teamRole; changes.push(teamRole ? `نقش «${teamRole}»` : "حذف نقش کاربر"); }
  }

  if (body?.isActive !== undefined) {
    const isActive = Boolean(body.isActive);
    if (isActive !== target.isActive) {
      if (!isActive) {
        if (me && me.id === id) return apiErr("نمی‌توانید حساب خودتان را غیرفعال کنید.");
        if (target.role === "admin") {
          const activeAdmins = await db.member.count({ where: { role: "admin", isActive: true } });
          if (activeAdmins <= 1) return apiErr("حداقل یک مدیر فعال باید باقی بماند.");
        }
      }
      data.isActive = isActive;
      changes.push(isActive ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب");
    }
  }

  if (body?.email !== undefined) {
    const email = String(body.email).trim();
    const emailErr = checkEmail(email);
    if (emailErr) return apiErr(emailErr);
    if (email !== target.email) {
      const dup = await db.member.findFirst({ where: { email, NOT: { id } } });
      if (dup) return apiErr("ایمیل واردشده متعلق به حساب دیگری است.", 409);
      data.email = email;
      changes.push("ایمیل");
    }
  }

  if (body?.phone !== undefined) {
    const phone = normalizeDigits(String(body.phone)).trim();
    const phoneErr = checkPhone(phone);
    if (phoneErr) return apiErr(phoneErr);
    if (phone !== target.phone) {
      const dup = await db.member.findFirst({ where: { phone, NOT: { id } } });
      if (dup) return apiErr("شماره موبایل متعلق به حساب دیگری است.", 409);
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
      const pwErr = checkPasswordPair(password, body?.confirmPassword ?? body?.passwordConfirm ?? password);
      if (pwErr) return apiErr(pwErr);
      data.passwordHash = hashPassword(password);
      changes.push("بازنشانی رمز");
    }
  }

  if (body?.avatar !== undefined) {
    const avatar = String(body.avatar);
    if (avatar !== "" && !avatar.startsWith("data:image/") && !avatar.startsWith("/uploads/avatars/"))
      return apiErr("آواتار فقط تصویر مجاز است.");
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
    if (data.docsJson !== target.docsJson) {
      changes.push("مدارک");
      // مدارک تازه‌ارسالیِ ادمین → اعلان صندوق برای کاربر (خواستهٔ کاربر)
      const prevDocs = normalizeDocs(JSON.parse(target.docsJson || "[]")) ?? [];
      const prevById = new Map(prevDocs.map((d) => [d.id, d]));
      docsSentNames = docs
        .filter((d) => d.adminFile && d.adminFile.url !== (prevById.get(d.id)?.adminFile?.url ?? ""))
        .map((d) => d.name)
        .slice(0, 10);
    }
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
    // اعلان «مدرک برای شما ارسال شد» — فقط برای مدارک تازه‌ارسالی (best-effort)
    // کانال‌ها و قالب متن از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها)
    for (const name of docsSentNames) {
      await dispatchNotify({
        typeKey: "doc-sent",
        target: { memberId: id, phone: member.phone, email: member.email },
        vars: {
          "نام_کوچک": (member.firstName || member.fullName).trim().split(/\s+/)[0] || "",
          "نام_مدرک": name,
        },
        link: "/profile",
        icon: "file-check",
        level: "info",
        actor,
      }).catch(() => null);
    }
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
    // لاگ IP اعضا هم‌زمان با حساب صاحبش پاک می‌شود (سیاست حریم خصوصی نسخهٔ ۴)
    await db.memberIpLog.deleteMany({ where: { userId: id } });
    await db.member.delete({ where: { id } });
    await logAudit(actor, "delete", "کاربر", id, `حذف حساب ${target.fullName}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
