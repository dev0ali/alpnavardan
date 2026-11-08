import { NextRequest, NextResponse } from "next/server";
import { guardAdmin } from "@/lib/admin-helpers";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/logs — خواندن لاگ‌های سیستم برای پنل ادمین.
 * ?type=messages&channel=sms | messages&channel=email | weather | auth
 * ?take=200 (سقف ۵۰۰) — تازه‌ترین‌ها اول.
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const type = req.nextUrl.searchParams.get("type") ?? "messages";
  const channel = req.nextUrl.searchParams.get("channel") ?? "";
  const take = Math.min(Number(req.nextUrl.searchParams.get("take") ?? 200) || 200, 500);

  if (type === "messages") {
    const items = await db.messageLog.findMany({
      where: channel === "sms" || channel === "email" ? { channel } : undefined,
      orderBy: { createdAt: "desc" },
      take,
    });
    return NextResponse.json({ items, total: items.length });
  }
  if (type === "weather") {
    const items = await db.weatherLog.findMany({
      orderBy: { createdAt: "desc" },
      take,
    });
    return NextResponse.json({ items, total: items.length });
  }
  if (type === "auth") {
    const items = await db.authLog.findMany({
      orderBy: { createdAt: "desc" },
      take,
    });
    return NextResponse.json({ items, total: items.length });
  }
  return NextResponse.json({ ok: false, error: "نوع لاگ نامعتبر است." }, { status: 400 });
}
