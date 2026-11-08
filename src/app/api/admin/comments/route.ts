import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guard, auditActor } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { dispatchNotify } from "@/lib/notify-dispatch";

export const dynamic = "force-dynamic";

/**
 * مدیریت دیدگاه‌ها:
 *  GET              → همهٔ دیدگاه‌ها (approved/منتظر تایید) — تازه‌ترین اول
 *  POST {id, approve}  → ادیت تایید/رد دیدگاه
 *  PUT {id, body, name?} → ویرایش متن (و نام نمایشی) دیدگاه
 *  DELETE ?id=      → حذف
 */

const check = (s: unknown): boolean => s === true || s === "true" || s === 1 || s === "1";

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

    // تایید/رد دیدگاه ← اعلان به نویسندهٔ دیدگاه (اگر حساب کاربری دارد) —
    // کانال‌ها و قالب از باکس «نوع ارسال پیام‌ها»؛ فقط وقتی وضعیت واقعاً عوض
    // شده باشد (خواستهٔ کاربر). best-effort و بی‌اثر بر نتیجهٔ ذخیره.
    if (previous.ownerId.trim() && previous.approved !== approve) {
      try {
        const actor = await auditActor(req).catch(() => "مدیر");
        const member = await db.member.findUnique({
          where: { id: previous.ownerId },
          select: { firstName: true, lastName: true, fullName: true, phone: true, email: true },
        });
        // عنوان محتوایی که دیدگاه روی آن است — گزارش یا مقاله
        let contentTitle = previous.reportSlug || previous.articleSlug || "سایت";
        if (previous.reportSlug) {
          const r = await db.report.findUnique({ where: { slug: previous.reportSlug }, select: { title: true } });
          if (r?.title) contentTitle = r.title;
        } else if (previous.articleSlug) {
          const a = await db.article.findUnique({ where: { slug: previous.articleSlug }, select: { title: true } });
          if (a?.title) contentTitle = a.title;
        }
        const first = (member?.firstName || member?.fullName || "").trim().split(/\s+/)[0] || "";
        await dispatchNotify({
          typeKey: "comment-status",
          target: { memberId: previous.ownerId, phone: member?.phone ?? "", email: member?.email ?? "" },
          vars: {
            "نام_کوچک": first,
            "وضعیت_دیدگاه": approve ? "تایید" : "رد",
            "نام_محتوا": contentTitle,
          },
          icon: approve ? "badge-check" : "circle-x",
          level: approve ? "info" : "warning",
          dedupeKey: `comment-status:${id}:${approve ? "approved" : "rejected"}`,
          actor,
        });
      } catch {
        /* ignore — اطلاع‌رسانی نباید تایید/رد را خراب کند */
      }
    }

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
