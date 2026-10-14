import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { normalizeDigits, toFa } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";
import { getSettings } from "@/lib/settings";
import { sendSms } from "@/lib/messaging";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST /api/booking/cancel — انصراف کاربر از یک ثبت‌نام با کد پیگیری.
 * Frees the reserved seats on the program (booked decremented, floored at 0)
 * and marks the booking «لغوشده» so the profile can show its state.
 * Idempotent: cancelling an already-cancelled booking returns success.
 *
 * قانون انصراف: تا لحظهٔ آغاز حرکت برنامه، کاربر خودش از پروفایل انصراف
 * می‌دهد و ظرفیت آزاد می‌شود. پس از آغاز، انصراف خودکار بسته است و فقط
 * ادمین از بخش ثبت‌نام‌های پنل می‌تواند لغو کند (آن مسیر هیچ قید زمانی ندارد).
 *
 * پس از انصراف موفق:
 * - ثبت‌نام «دیده‌نشده» می‌شود (seenByAdmin=false) تا روی آیتم ثبت‌نام‌های
 *   پنل ادمین، نشان قرمزِ تعداد بیاید؛ با باز شدن آن بخش، نشان صفر می‌شود.
 * - برای سرپرست گروه (شماره تماس تنظیمات سایت) پیامک اطلاع‌رسانی می‌رود.
 *   خرابی/نبود پیامک هرگز باعث شکست انصراف نمی‌شود.
 *
 * Auth is session-based (the `cg_session` cookie): the booking must belong
 * to the logged-in account — matched by `memberId` or by the account's own
 * phone — so accounts without a mobile number (email-only) can withdraw too.
 * Panel roles keep their support access. The phone is no longer required in
 * the request body.
 *
 * Rate limiting counts only suspicious attempts (unknown codes or someone
 * else's booking — this is what protects the old 4-digit tracking codes
 * from guessing). The owner's own actions never consume the budget, so a
 * user retrying their own withdrawal is never locked out.
 *
 * Seat freeing runs in a transaction so booking-update and seat-decrement
 * can't diverge under concurrent requests.
 */

/** حرکت آغاز شده؟ — نامشخص (startISO نامعتبر) یعنی «نه»، تا کاربر بلاک نشود. */
function hasStarted(startISO: string | undefined | null): boolean {
  if (!startISO) return false;
  const start = new Date(startISO).getTime();
  if (!Number.isFinite(start)) return false;
  return Date.now() >= start;
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json(
      { error: "برای انصراف ابتدا وارد حساب خود شوید." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const trackingCode = String(body?.trackingCode ?? "").trim();

  if (!trackingCode) {
    return NextResponse.json(
      { error: "کد پیگیری الزامی است." },
      { status: 400 }
    );
  }

  const booking = await db.booking.findFirst({
    where: { trackingCode },
  });

  // مالکیت: شناسهٔ حساب یا موبایل خودِ حساب (کاربران بدون موبایل هم پوشش داده می‌شوند)؛
  // نقش‌های پنل برای پشتیبانی دسترسی دارند.
  // کد ناموجود و ثبت‌نامِ دیگری عمداً یک پاسخ می‌گیرند تا وجود کد لو نرود —
  // و فقط همین تلاش‌های مشکوک در سطل ریت‌لیمیت شمرده می‌شوند.
  const ownPhone = normalizeDigits(user.phone ?? "").trim();
  const isOwner =
    !!booking &&
    ((!!booking.memberId && booking.memberId === user.id) ||
      (!!ownPhone && normalizeDigits(booking.phone ?? "").trim() === ownPhone));
  if (!booking || (!isOwner && !isPanelRole(user.role))) {
    // حدس کد پیگیری (مخصوصاً کدهای ۴ رقمی قدیمی) را عملاً می‌بندد؛
    // تلاش‌های ناموفق هم در سطل شمرده می‌شوند.
    const rl = rateLimit(`cancel:${user.id}`, 8, 15 * 60_000);
    if (!rl.ok) {
      return NextResponse.json(
        { error: `تلاش‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.` },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: "ثبت‌نامی با این کد پیگیری یافت نشد." },
      { status: 404 }
    );
  }

  if (booking.status === "لغوشده") {
    return NextResponse.json({ ok: true, message: "این ثبت‌نام قبلاً لغو شده است.", alreadyCancelled: true });
  }

  const program = await db.program.findUnique({
    where: { slug: booking.programSlug },
    select: { booked: true, startISO: true, title: true },
  });

  // پس از آغاز حرکت، انصراف خودکار بسته است — فقط ادمین از پنل لغو می‌کند.
  if (program && hasStarted(program.startISO)) {
    const settings = await getSettings();
    const contact = settings.phone?.trim() || "۰۲۱-۸۸۷۷۶۶۵۵";
    return NextResponse.json(
      {
        error: `حرکت این برنامه آغاز شده و انصراف خودکار ممکن نیست؛ لطفاً با گروه (${toFa(contact)}) هماهنگ کنید تا ادمین بررسی کند.`,
        reason: "started",
      },
      { status: 409 }
    );
  }

  await db.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "لغوشده", cancelledAt: new Date(), seenByAdmin: false },
    });
    if (booking.guests > 0 && program) {
      await tx.program.update({
        where: { slug: booking.programSlug },
        data: { booked: Math.max(0, program.booked - booking.guests) },
      });
    }
  });

  // اطلاع به سرپرست گروه (شماره تماس تنظیمات سایت) — خرابی پیامک نباید انصراف را خراب کند.
  let supervisorNotified = false;
  try {
    const settings = await getSettings();
    const to = normalizeDigits(settings.phone ?? "").trim();
    if (to) {
      const result = await sendSms({
        to,
        message: `آلپ نوردان: ${booking.fullName} (${toFa(booking.guests)} نفر، کد ${booking.trackingCode}) از برنامه «${program?.title ?? booking.programSlug}» انصراف داد. ظرفیت آزاد شد.`,
      });
      supervisorNotified = result.ok;
    }
  } catch {
    /* پیامک بهترین-تلاش است — انصراف قبلاً ثبت و ظرفیت آزاد شده */
  }

  return NextResponse.json({
    ok: true,
    message: "ثبت‌نام شما لغو شد؛ در صورت نیاز دوباره می‌توانید ثبت‌نام کنید.",
    supervisorNotified,
  });
}
