import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  hideNotificationsForMember,
  listNotificationsForMember,
  markNotificationsRead,
} from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * صندوق اعلانات کاربر واردشده — زنگولهٔ هدر سایت.
 *
 * - GET    /api/notifications  → { items, unread, total } — صفحه‌بندی با limit/offset
 * - POST   /api/notifications  → علامت‌گذاری خوانده‌شده — بدنه: { ids: string[] } یا { all: true }
 * - DELETE /api/notifications  → حذف دستی از صندوق «خودِ کاربر» — بدنه: { ids } یا { all: true }
 *   (اعلان پخش‌شده فقط برای خودش پنهان می‌شود؛ برای بقیهٔ مخاطبان می‌ماند)
 *
 * فقط کاربر واردشده؛ هویت از نشست (getSessionUser) — مخاطب‌های قابل‌مشاهده:
 * همگانی (all/members) + شخصی خودش + اعلان‌های مدیران برای نقش‌های پنلی.
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const limit = Number.parseInt(req.nextUrl.searchParams.get("limit") ?? "30", 10);
  const offset = Number.parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  const data = await listNotificationsForMember(user.id, user.role, {
    limit: Number.isFinite(limit) ? limit : 30,
    offset: Number.isFinite(offset) ? offset : 0,
  });
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { ids?: unknown; all?: unknown } | null;
  const ids = Array.isArray(body?.ids)
    ? body!.ids.filter((v): v is string => typeof v === "string" && v.trim() !== "")
    : undefined;
  // آرایهٔ خالی یعنی «شناسه‌ای نمانده» — قبلاً به‌جای رد، بی‌صدا همهٔ اعلان‌ها
  // را خوانده می‌کرد (undefined = all) و صندوق با ارسال خودکار آرایهٔ خالی،
  // اعلان‌های خوانده‌نشدهٔ صفحات قدیمی را هم بی‌آنکه دیده شوند می‌بست (باگ).
  if ((ids === undefined || ids.length === 0) && body?.all !== true) {
    return NextResponse.json({ ok: false, error: "شناسهٔ اعلان‌ها یا all الزامی است." }, { status: 400 });
  }
  const marked = await markNotificationsRead(user.id, ids ?? undefined);
  return NextResponse.json({ ok: true, marked });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { ids?: unknown; all?: unknown } | null;
  const ids = Array.isArray(body?.ids)
    ? body!.ids.filter((v): v is string => typeof v === "string" && v.trim() !== "")
    : undefined;
  if ((ids === undefined || ids.length === 0) && body?.all !== true) {
    return NextResponse.json({ ok: false, error: "شناسهٔ اعلان‌ها یا all الزامی است." }, { status: 400 });
  }
  // حذف فقط برای خودِ کاربر — اعلان پخش‌شده برای سایر مخاطبان باقی می‌ماند
  const hidden = await hideNotificationsForMember(user.id, user.role, ids ?? undefined);
  return NextResponse.json({ ok: true, hidden });
}
