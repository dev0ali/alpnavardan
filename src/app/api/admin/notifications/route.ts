import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr, apiOk, dbError, auditActor } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { toFa } from "@/lib/fa";
import { createAdminBroadcast, listNotificationsForMember } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * اعلان‌ها از دید پنل — بخش «اعلان‌ها» مدیریت.
 *
 * - GET  /api/admin/notifications → صندوق خودِ مدیر (audience=admins + همگانی + شخصی)
 *      ?broadcasts=1 → به‌جای صندوق، پیام‌های ارسالی مدیران (kind=admin-message)
 *          با صفحه‌بندی: &limit=6&offset=N → { items, total }
 *          — برای هر پیام شخصی، نام مخاطبان هم حل می‌شود (recipients)
 * - POST /api/admin/notifications → ارسال پیام مدیر به کاربران
 *      بدنه: { title, body, link?, audience: "all"|"specials"|"users", memberIds?, sendEmail? }
 *      — "specials" = اعضای ویژهٔ سایت (ادمین/ویرایشگر/عضو ویژه)
 *      — "users"    = فقط کاربران انتخاب‌شده (memberIds)
 * - DELETE /api/admin/notifications → حذف پیام ارسالی — بدنه: { id } یا { ids: string[] }
 *      — فقط kind=admin-message؛ پیام همراه سطرهای خوانده‌شدن از صندوق همهٔ
 *        مخاطبان حذف می‌شود (خواستهٔ کاربر: ادمین پیام‌های فرستاده را پاک کند).
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  if (req.nextUrl.searchParams.get("broadcasts") === "1") {
    // صفحه‌بندی — پیش‌فرض ۶ پیام در هر صفحه (خواستهٔ کاربر)
    const limitRaw = Number.parseInt(req.nextUrl.searchParams.get("limit") ?? "6", 10);
    const offsetRaw = Number.parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
    const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 6, 1), 50);
    const offset = Math.max(Number.isFinite(offsetRaw) ? offsetRaw : 0, 0);

    const where = { kind: "admin-message" };
    const [rows, total] = await Promise.all([
      db.notification.findMany({
        where,
        // جدیدترین‌ها اول؛ id به‌عنوان tiebreaker برای پایداری صفحه‌بندی
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit,
        skip: offset,
        select: {
          id: true, audience: true, memberId: true, title: true, body: true, link: true,
          channels: true, delivery: true, actor: true, createdAt: true,
        },
      }),
      db.notification.count({ where }),
    ]);

    // حل نام مخاطبان پیام‌های شخصی (user/users) همین صفحه — «مخاطب اعلان‌ها مشخص بشه»
    const idSet = new Set<string>();
    for (const r of rows) {
      if (r.audience === "user" && r.memberId.trim()) idSet.add(r.memberId.trim());
      if (r.audience === "users") {
        for (const id of r.memberId.split(",")) {
          const t = id.trim();
          if (t) idSet.add(t);
        }
      }
    }
    const nameById = new Map<string, string>();
    if (idSet.size > 0) {
      const members = await db.member.findMany({
        where: { id: { in: [...idSet] } },
        select: { id: true, fullName: true },
      });
      for (const m of members) nameById.set(m.id, m.fullName);
    }
    const items = rows.map((r) => ({
      ...r,
      recipients:
        r.audience === "user"
          ? [nameById.get(r.memberId.trim()) ?? "کاربر حذف‌شده"]
          : r.audience === "users"
            ? r.memberId.split(",").map((s) => s.trim()).filter(Boolean).map((id) => nameById.get(id) ?? "کاربر حذف‌شده")
            : [],
    }));
    return NextResponse.json({ ok: true, items, total });
  }

  const user = await requireSession(req);
  if (!user) return apiErr("نشست نامعتبر است؛ دوباره وارد شوید.", 401);
  const data = await listNotificationsForMember(user.id, user.role, { limit: 60 });
  return NextResponse.json({ ok: true, ...data });
}

/** خواندن نشست بدون پاسخ JSON — برای مصرف داخلی همین فایل. */
async function requireSession(req: NextRequest) {
  const { getSessionUser } = await import("@/lib/auth");
  return getSessionUser(req);
}

export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    title?: unknown; body?: unknown; link?: unknown; audience?: unknown;
    memberIds?: unknown; sendEmail?: unknown; sendSms?: unknown; smsText?: unknown;
  } | null;
  const title = String(body?.title ?? "").trim();
  const text = String(body?.body ?? "").trim();
  const link = String(body?.link ?? "").trim();
  const audience =
    body?.audience === "specials" ? "specials" : body?.audience === "users" ? "users" : "all";
  const sendEmail = body?.sendEmail === true;
  const sendSms = body?.sendSms === true;
  const smsText = String(body?.smsText ?? "").trim();
  const memberIds = Array.isArray(body?.memberIds)
    ? Array.from(
        new Set(
          body.memberIds
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
            .map((v) => v.trim())
        )
      ).slice(0, 50)
    : [];

  if (!title) return apiErr("عنوان پیام الزامی است.");
  if (!text) return apiErr("متن پیام الزامی است.");
  if (link && !/^\/[^\s]*$/.test(link)) return apiErr("لینک باید مسیر داخلی سایت باشد (مثل /programs/…).");
  if (audience === "users" && memberIds.length === 0) {
    return apiErr("برای مخاطب شخصی، دست‌کم یک کاربر انتخاب کنید.");
  }
  if (audience === "users") {
    const found = await db.member.count({ where: { id: { in: memberIds } } });
    if (found !== memberIds.length) {
      return apiErr("یک یا چند کاربر انتخاب‌شده یافت نشد — فهرست را تازه کنید.");
    }
  }

  try {
    const result = await createAdminBroadcast({
      title,
      body: text,
      link: link || undefined,
      audience,
      memberIds,
      sendEmail,
      sendSms,
      smsText: smsText || undefined,
      actor: await auditActor(req),
    });
    const audienceFa =
      audience === "specials" ? "اعضای ویژهٔ سایت" : audience === "users" ? `${memberIds.length} کاربر انتخابی` : "همهٔ کاربران";
    await logAudit(
      await auditActor(req),
      "create",
      "اعلان",
      result.notification.id,
      `ارسال پیام به ${audienceFa}${sendEmail ? " + ایمیل" : ""}: ${title.slice(0, 80)}`
    );
    return apiOk({
      notification: result.notification,
      email: result.email,
    });
  } catch (e) {
    return dbError(e);
  }
}

/** حذف پیام ارسالی — پیام از صندوق اعلانات همهٔ مخاطبانش برداشته می‌شود. */
export async function DELETE(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as { id?: unknown; ids?: unknown } | null;
  const ids = Array.from(
    new Set(
      [
        ...(Array.isArray(body?.ids)
          ? body!.ids.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          : []),
        ...(typeof body?.id === "string" && body.id.trim() ? [body.id] : []),
      ].map((v) => v.trim())
    )
  ).slice(0, 100);
  if (ids.length === 0) return apiErr("شناسهٔ پیام ارسالی الزامی است.");

  // فقط پیام‌های ارسالی مدیران — اعلان‌های سیستم/هواشناسی از این باکس حذف نمی‌شوند
  const rows = await db.notification.findMany({
    where: { id: { in: ids }, kind: "admin-message" },
    select: { id: true, title: true },
  });
  if (rows.length === 0) return apiErr("پیام ارسالی‌ای با این شناسه یافت نشد.", 404);

  try {
    const delIds = rows.map((r) => r.id);
    await db.$transaction([
      db.notificationRead.deleteMany({ where: { notificationId: { in: delIds } } }),
      db.notification.deleteMany({ where: { id: { in: delIds } } }),
    ]);
    await logAudit(
      await auditActor(req),
      "delete",
      "اعلان",
      delIds[0],
      `حذف ${toFa(rows.length)} پیام ارسالی: ${rows.map((r) => r.title.slice(0, 40)).join("، ").slice(0, 160)}`
    );
    return apiOk({ deleted: rows.length });
  } catch (e) {
    return dbError(e);
  }
}
