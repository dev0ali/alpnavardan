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
 * - کاربر عادی فقط ثبت‌نام‌های شمارهٔ خودش + شناسهٔ حساب خودش را می‌بیند؛
 *   شمارهٔ دیگری → 403. تطبیق با شناسهٔ حساب باعث می‌شود کاربران قدیمیِ
 *   بدون موبایل هم ثبت‌نام‌هایشان را ببینند.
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
  const ownPhone = normalizeDigits(user.phone ?? "").trim();
  const phoneValid = /^09\d{9}$/.test(phone);
  const isSelf = !!phone && phone === ownPhone;
  // شمارهٔ دیگری برای غیرپنلی‌ها ممنوع؛ ولی شمارهٔ خالی/نامعتبر دیگر به‌معنی
  // «هیچ‌چیز» نیست — ثبت‌نام‌های شناسهٔ حساب همیشه برگردانده می‌شوند تا برای
  // همهٔ کاربران (قدیمی و جدید، با موبایل یا بدون آن) کار کند
  if (phone && !isSelf && !isPanelRole(user.role)) {
    return NextResponse.json(
      { ok: false, items: [], total: 0, error: "دسترسی به ثبت‌نام‌های این شماره مجاز نیست." },
      { status: 403 }
    );
  }

  const ors: { phone?: string; memberId?: string }[] = [];
  if (phoneValid && (isSelf || isPanelRole(user.role))) ors.push({ phone });
  // مدیر در حال دیدن شمارهٔ دیگری: فقط همان شماره (بدون قاطی شدن مال خودش)
  if (!phoneValid || isSelf) ors.push({ memberId: user.id });
  if (ors.length === 0) {
    return NextResponse.json({ items: [], total: 0 });
  }

  const bookings = await db.booking.findMany({
    where: { OR: ors },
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
