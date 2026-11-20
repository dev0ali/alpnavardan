import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { normalizeDigits, toFa } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";
import { getSettings } from "@/lib/settings";
import { dispatchNotify } from "@/lib/notify-dispatch";
import { notifyWaitlistCapacityOpened } from "@/lib/program-notify";
import { rateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { bump } from "@/lib/metrics";
import { withBusyRetry } from "@/lib/db-retry";

export const dynamic = "force-dynamic";

const log = logger("booking-cancel");

/**
 * POST /api/booking/cancel — انصراف کاربر از یک ثبت‌نام با کد پیگیری.
 * Frees the reserved seats on the program and marks the booking «لغوشده»
 * so the profile can show its state. Idempotent: cancelling an
 * already-cancelled booking returns success without touching seats again.
 *
 * قانون انصراف: تا لحظهٔ آغاز حرکت برنامه، کاربر خودش از پروفایل انصراف
 * می‌دهد و ظرفیت آزاد می‌شود. پس از آغاز، انصراف خودکار بسته است و فقط
 * ادمین از بخش ثبت‌نام‌های پنل می‌تواند لغو کند (آن مسیر هیچ قید زمانی ندارد).
 *
 * پس از انصراف موفق:
 * - ثبت‌نام «دیده‌نشده» می‌شود (seenByAdmin=false) تا روی آیتم ثبت‌نام‌های
 *   پنل ادمین، نشان قرمزِ تعداد بیاید؛ با باز شدن آن بخش، نشان صفر می‌شود.
 * - کلید activeKey پاک می‌شود تا ثبت‌نام مجدد همان کاربر در همان برنامه باز شود.
 * - اگر برنامه «تکمیل ظرفیت» بود و جا آزاد شده، وضعیت به «در حال ثبت‌نام»
 *   برمی‌گردد (قرینهٔ قاعدهٔ بسته‌شدن خودکار هنگام پر شدن ظرفیت).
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
 * Seat freeing runs as conditional (guarded) updates — the booking-status
 * flip and the seat-decrement each happen at most once even under
 * concurrent cancels (no double-free).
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
    bump("cancelAlreadyDone");
    return NextResponse.json({ ok: true, message: "این ثبت‌نام قبلاً لغو شده است.", alreadyCancelled: true });
  }

  const program = await db.program.findUnique({
    where: { slug: booking.programSlug },
    select: { booked: true, capacity: true, startISO: true, title: true },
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

  // ─── لغو اتمیک و idempotent — سه گام مستقل با گذار شرطی ───
  // ۱) گذار وضعیت ثبت‌نام فقط «یک‌بار» اثر می‌کند: دو لغوی هم‌زمان فقط یکی
  //    count=1 می‌گیرد؛ دیگری پاسخ alreadyCancelled می‌دهد (ظرفیت دوبار آزاد نمی‌شود).
  const flipped = await withBusyRetry(() =>
    db.booking.updateMany({
      where: { id: booking.id, status: { not: "لغوشده" } },
      data: { status: "لغوشده", cancelledAt: new Date(), seenByAdmin: false, activeKey: null },
    })
  );
  if (flipped.count === 0) {
    bump("cancelAlreadyDone");
    return NextResponse.json({ ok: true, message: "این ثبت‌نام قبلاً لغو شده است.", alreadyCancelled: true });
  }

  // ۲) کاهش شرطی ظرفیت — فقط وقتی booked هنوز >= guests است (کف صفر تضمین
  //    می‌شود؛ کاهش دوباره غیرممکن است چون گام ۱ فقط یک‌بار عبور می‌شود).
  if (booking.guests > 0 && program) {
    const freed = await withBusyRetry(() =>
      db.program.updateMany({
        where: { slug: booking.programSlug, booked: { gte: booking.guests } },
        data: { booked: { decrement: booking.guests } },
      })
    );
    if (freed.count === 0) {
      // booked < guests — ناسازگاری تاریخی؛ خودترمیمی: بازمحاسبه از مجموع
      // ثبت‌نام‌های فعال (منبع حقیقت) تا شمارنده با واقعیت هم‌راستا شود.
      const agg = await db.booking.aggregate({
        where: { programSlug: booking.programSlug, status: { not: "لغوشده" } },
        _sum: { guests: true },
      });
      const truth = Math.max(0, agg._sum.guests ?? 0);
      await db.program
        .update({ where: { slug: booking.programSlug }, data: { booked: truth } })
        .catch(() => null);
      log.warn("cancel-booked-recomputed", {
        programSlug: booking.programSlug,
        from: program.booked,
        to: truth,
      });
    }

    // ۳) بازگشایی خودکار ثبت‌نام — قرینهٔ قاعدهٔ «تکمیل ظرفیت» هنگام پر شدن:
    //    اگر برنامه «تکمیل ظرفیت» بود و حالا جا آزاد شده، به «در حال ثبت‌نام»
    //    برمی‌گردد (برنامه‌های لغوشده/بستهٔ دستی تحت‌تأثیر قرار نمی‌گیرند).
    await db.program
      .updateMany({
        where: {
          slug: booking.programSlug,
          status: "تکمیل ظرفیت",
          booked: { lt: program.capacity },
        },
        data: { status: "در حال ثبت‌نام" },
      })
      .catch(() => null);

    // اعلان «بازشدن ظرفیت» به نوبت لیست انتظار — best-effort؛ خودش بررسی
    // می‌کند ظرفیت باقی‌مانده مثبت است و notifiedAt خالی‌ها را می‌فرستد.
    await notifyWaitlistCapacityOpened(booking.programSlug).catch(() => null);
  }

  bump("cancelSuccess");
  log.info("booking-cancelled", {
    bookingId: booking.id,
    programSlug: booking.programSlug,
    guests: booking.guests,
    by: isPanelRole(user.role) ? "panel" : "owner",
  });

  // اطلاع انصراف به مدیران (زنگولهٔ پنل) + پیامک به شمارهٔ تماس تنظیمات سایت —
  // کانال‌ها و قالب از باکس «نوع ارسال پیام‌ها»؛ best-effort و هرگز انصراف را خراب نمی‌کند
  let supervisorNotified = false;
  try {
    const settings = await getSettings();
    const supervisorPhone = normalizeDigits(settings.phone ?? "").trim();
    const res = await dispatchNotify({
      typeKey: "booking-cancelled",
      audience: "admins",
      smsTo: supervisorPhone || undefined,
      vars: {
        "نام_کاربر": booking.fullName,
        "نام_برنامه": program?.title ?? booking.programSlug,
        "تعداد_نفر": toFa(booking.guests),
        "کدپیگیری_رزرو_کاربر": toFa(booking.trackingCode),
      },
      link: `/programs/${booking.programSlug}`,
      icon: "user-minus",
      level: "warning",
      actor: booking.fullName,
    });
    supervisorNotified = res.sms === "sent";
  } catch {
    /* اطلاع‌رسانی بهترین-تلاش است — انصراف قبلاً ثبت و ظرفیت آزاد شده */
  }

  return NextResponse.json({
    ok: true,
    message: "ثبت‌نام شما لغو شد؛ در صورت نیاز دوباره می‌توانید ثبت‌نام کنید.",
    supervisorNotified,
  });
}
