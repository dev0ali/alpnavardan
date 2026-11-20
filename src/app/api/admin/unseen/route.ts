import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard } from "@/lib/admin-helpers";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/unseen — شمار ثبت‌نام‌ها، پیام‌ها و دیدگاه‌های خوانده‌نشده (نشان قرمز سایدبار).
 * دیدگاه: هر دیدگاهِ در انتظار تایید به‌جز دیدگاه‌های خودِ کاربرِ لاگین‌شده —
 * تا وقتی مدیر دیدگاه‌ها را تایید نکرده، عدد روی آیتم «دیدگاه‌ها» می‌ماند.
 */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const session = await getSessionUser(req);
  const [unseenBookings, unseenMessages, unseenComments] = await Promise.all([
    db.booking.count({ where: { seenByAdmin: false } }),
    db.contactMessage.count({ where: { seenByAdmin: false } }),
    db.comment.count({
      where: { approved: false, ownerId: session?.id ? { not: session.id } : undefined },
    }),
  ]);
  return NextResponse.json({ ok: true, unseenBookings, unseenMessages, unseenComments });
}
