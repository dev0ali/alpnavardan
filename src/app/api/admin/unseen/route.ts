import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

/** GET /api/admin/unseen — شمار ثبت‌نام‌ها و پیام‌های دیده‌نشده (نشان قرمز سایدبار). */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const [unseenBookings, unseenMessages] = await Promise.all([
    db.booking.count({ where: { seenByAdmin: false } }),
    db.contactMessage.count({ where: { seenByAdmin: false } }),
  ]);
  return NextResponse.json({ ok: true, unseenBookings, unseenMessages });
}
