import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { normalizeDigits } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/**
 * GET /api/bookings?phone=09xxxxxxxxx — ثبت‌نام‌های یک شماره موبایل.
 *
 * امنیتی (رفع حفرهٔ قبلی): این مسیر بدون احراز هویت، همهٔ ثبت‌نام‌های هر شماره
 * (شامل کد پیگیری که کلید لغو ثبت‌نام است) را برمی‌گرداند. اکنون:
 * - بدون نشست معتبر → 401
 * - کاربر عادی فقط ثبت‌نام‌های شمارهٔ خودش را می‌بیند؛ عدم تطابق → 403
 * - admin/editor برای پشتیبانی به همهٔ شماره‌ها دسترسی دارند
 * بدنهٔ خطا هم `items: []` دارد تا فرانت‌های فعلی بدون crash پردازش کنند.
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, items: [], total: 0, error: "برای دیدن ثبت‌نام‌ها ابتدا وارد حساب خود شوید." },
      { status: 401 }
    );
  }

  const phone = normalizeDigits(req.nextUrl.searchParams.get("phone") ?? "").trim();
  if (!phone || !/^09\d{9}$/.test(phone)) {
    return NextResponse.json({ items: [], total: 0 });
  }

  const isSelf = normalizeDigits(user.phone ?? "").trim() === phone;
  if (!isSelf && !isPanelRole(user.role)) {
    return NextResponse.json(
      { ok: false, items: [], total: 0, error: "دسترسی به ثبت‌نام‌های این شماره مجاز نیست." },
      { status: 403 }
    );
  }

  const bookings = await db.booking.findMany({
    where: { phone },
    orderBy: { createdAt: "desc" },
  });

  const items = await Promise.all(
    bookings.map(async (b) => {
      const program = await db.program.findUnique({
        where: { slug: b.programSlug },
        select: {
          slug: true,
          title: true,
          peakName: true,
          image: true,
          startDateLabel: true,
          endDateLabel: true,
          startISO: true,
          status: true,
          difficulty: true,
          durationDays: true,
          priceMember: true,
          maxAlt: true,
          guide: true,
        },
      });
      return { ...b, program };
    })
  );

  return NextResponse.json({ items: items.filter((i) => i.program), total: items.length });
}
