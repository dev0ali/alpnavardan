import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { getSessionUser, joinFullName } from "@/lib/auth";
import { isValidPhone, isValidEmail, normalizeDigits, toFa } from "@/lib/fa";
import { dispatchNotify } from "@/lib/notify-dispatch";
import { hasDeparturePassed, isProgramEnded, PROGRAM_CANCELLED } from "@/lib/status";
import { logger, safeErr } from "@/lib/logger";
import { bump } from "@/lib/metrics";
import { withBusyRetry } from "@/lib/db-retry";
import {
  acquireBookingOp,
  confirmOp,
  failOp,
  normalizeIdempotencyKey,
  releaseOpCapacity,
  reserveCapacity,
} from "@/lib/booking/booking-op";

export const dynamic = "force-dynamic";

const log = logger("booking");

/**
 * کد پیگیری ۱۰ نویسه‌ای تصادفی (crypto) بدون نویسه‌های مبهم (0/O/1/I/L).
 * کدهای ۴ رقمی قدیمی در مسیر لغو همچنان معتبرند — این فرمت فقط برای ثبت‌نام‌های
 * جدید است تا حدس‌زدن کد + لغو ثبت‌نام دیگران عملاً ناممکن شود.
 */
const TRACK_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newTrackingCode(): string {
  const bytes = randomBytes(10);
  return Array.from(bytes, (b) => TRACK_ALPHABET[b % TRACK_ALPHABET.length]).join("");
}

export interface CompanionInput {
  firstName: string;
  lastName: string;
}

/** وضعیت پیش‌فرض ثبت‌نام تازه — ادمین بعداً تایید/لغو می‌کند. */
export const BOOKING_PENDING = "در حال بررسی";
export const BOOKING_CONFIRMED = "تاییدشده";
export const BOOKING_CANCELLED = "لغوشده";

const MAX_PEOPLE = 8;
const CANCELLED = "لغوشده";

/**
 * POST /api/booking — ثبت‌نام در برنامه (نیازمند ورود).
 *
 * مسیر اجرا (هر مرحله وضعیت مشخص و قابل بازیابی دارد):
 *   1. نشست معتبر؟           → 401
 *   2. اعتبارسنجی ورودی       → 400
 *   3. برنامه/تاریخ/انتشار    → 404/409
 *   4. ثبت‌نام فعال تکراری؟   → 409 (سد دیتابیسی activeKey هم در پس‌زمینه فعال است)
 *   5. عملیات (BookingOp)     → شروع/ادامه/replay بر اساس کلید Idempotency
 *   6. رزرو اتمیک ظرفیت       → تراکنش: رزرو + وضعیت reserved (یا 409)
 *   7. ساخت رکورد ثبت‌نام     → با opId پیوند می‌خورد؛ خطا → آزادسازی فوری ظرفیت
 *   8. تأیید عملیات           → confirmed
 *   9. تکمیل خودکار وضعیت برنامه + اطلاع مدیران (best-effort)
 *  10. پاسخ نهایی
 *
 * Idempotency: هدر «Idempotency-Key» (یا فیلد idempotencyKey) — تکرار درخواست
 * با همان کلید، ثبت‌نام جدید نمی‌سازد؛ پاسخ ثبت‌نام اصلی بازگردانده می‌شود.
 */
export async function POST(req: NextRequest) {
  const t0 = Date.now();
  // ثبت‌نام نیازمند ورود/عضویت است — بدون نشست معتبر، ۴۰۱
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json(
      { error: "برای ثبت‌نام ابتدا وارد حساب خود شوید." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const programSlug = String(body?.programSlug ?? "").trim();
  const firstName = String(body?.firstName ?? "").trim();
  const lastName = String(body?.lastName ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const email = String(body?.email ?? "").trim();
  const hasVehicle = Boolean(body?.hasVehicle);
  const note = String(body?.note ?? "").trim();
  const idempotencyKey = normalizeIdempotencyKey(
    req.headers.get("idempotency-key") ?? body?.idempotencyKey
  );

  // سازگاری با کلاینت قدیمی (fullName تکی)
  let fn = firstName;
  let ln = lastName;
  if ((!fn || !ln) && typeof body?.fullName === "string") {
    const parts = String(body.fullName).trim().split(/\s+/).filter(Boolean);
    if (!fn && parts.length > 0) fn = parts[0];
    if (!ln && parts.length > 1) ln = parts.slice(1).join(" ");
  }

  const rawCompanions = Array.isArray(body?.companions) ? body.companions : [];
  const companions: CompanionInput[] = rawCompanions
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({ firstName: String(c.firstName ?? "").trim(), lastName: String(c.lastName ?? "").trim() }))
    .filter((c) => c.firstName || c.lastName)
    .slice(0, MAX_PEOPLE - 1);

  if (!programSlug) {
    return NextResponse.json({ error: "برنامه مشخص نیست." }, { status: 400 });
  }
  if (fn.length < 2 || ln.length < 2) {
    return NextResponse.json({ error: "نام و نام خانوادگی ثبت‌نام‌کننده الزامی است." }, { status: 400 });
  }
  for (const c of companions) {
    if (c.firstName.length < 2 || c.lastName.length < 2) {
      return NextResponse.json({ error: "نام و نام خانوادگی همهٔ همراهان الزامی است." }, { status: 400 });
    }
  }
  if (!isValidPhone(phone)) {
    return NextResponse.json({ error: "شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است." }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "ایمیل معتبر الزامی است." }, { status: 400 });
  }
  const guests = 1 + companions.length;

  const program = await db.program.findUnique({ where: { slug: programSlug } });
  if (!program) {
    return NextResponse.json({ error: "برنامه یافت نشد." }, { status: 404 });
  }
  // D6: past-date programs are ended — registration closed server-side too
  if (isProgramEnded(program) || hasDeparturePassed(program.startISO)) {
    return NextResponse.json(
      { error: "مهلت ثبت‌نام این برنامه پایان یافته است." },
      { status: 409 }
    );
  }
  if (program.status === PROGRAM_CANCELLED) {
    return NextResponse.json(
      { error: "این برنامه لغو شده است و امکان ثبت‌نام وجود ندارد." },
      { status: 409 }
    );
  }
  // برنامهٔ منتشرنشده (پیش‌نویس) — ثبت‌نام بسته است
  if (program.published === false) {
    return NextResponse.json({ error: "ثبت‌نام این برنامه هنوز باز نشده است." }, { status: 409 });
  }
  // وضعیت دستی یا خودکار «تکمیل ظرفیت» — ثبت‌نام بسته است
  if (program.status === "تکمیل ظرفیت" || program.capacity - program.booked <= 0) {
    bump("bookingCapacityConflict");
    return NextResponse.json({ error: "ظرفیت این برنامه تکمیل است." }, { status: 409 });
  }
  if (program.capacity - program.booked < guests) {
    bump("bookingCapacityConflict");
    return NextResponse.json({ error: "ظرفیت باقی‌مانده کافی نیست." }, { status: 409 });
  }

  // ─── عملیات ثبت‌نام: شروع / ادامه / replay ───
  // نکتهٔ ترتیب: Idempotency «قبل از» سد تکراری بررسی می‌شود تا Retry با همان
  // کلید، پاسخ موفق اصلی را بگیرد (replay) نه خطای ۴۰۹ تکراری.
  const acquired = await acquireBookingOp({
    memberId: session.id,
    programSlug,
    guests,
    idempotencyKey,
  });

  if (acquired.kind === "conflict") {
    return NextResponse.json({ error: acquired.message }, { status: 422 });
  }

  if (acquired.kind === "inflight") {
    return NextResponse.json(
      { error: "درخواست قبلی شما با همین کلید هنوز در حال پردازش است؛ چند لحظه بعد دوباره تلاش کنید." },
      { status: 409 }
    );
  }

  if (acquired.kind === "replay") {
    const booking = await db.booking.findUnique({
      where: { id: acquired.bookingId },
      select: { id: true, trackingCode: true, status: true, guests: true },
    });
    if (booking && booking.status !== CANCELLED) {
      bump("bookingIdempotentReplay");
      log.info("idempotent-replay", { opId: acquired.opId, bookingId: booking.id, durMs: Date.now() - t0 });
      return NextResponse.json({
        ok: true,
        trackingCode: booking.trackingCode,
        message: `این ثبت‌نام قبلاً با همین کلید ثبت شده است؛ کد پیگیری: ${booking.trackingCode}.`,
        id: booking.id,
        idempotentReplay: true,
      });
    }
    // ثبت‌نام اصلی لغو شده — با همان کلید، ثبت‌نام مجدد مجاز است:
    // عملیات قدیمی «جایگزین» (superseded) می‌شود و کلید آزاد می‌گردد؛ سپس
    // عملیات تازه‌ای با همان کلید ساخته می‌شود (رکورد قدیمی opId خودش را نگه می‌دارد).
    await db.bookingOp
      .update({
        where: { id: acquired.opId },
        data: { idempotencyKey: null, note: "جایگزین شد — ثبت‌نام اصلی لغو شده و کلید برای تلاش جدید آزاد شد" },
      })
      .catch((e) => log.warn("supersede-op-failed", { err: safeErr(e) }));
    const fresh = await db.bookingOp.create({
      data: {
        memberId: session.id,
        programSlug,
        guests,
        status: "reserving",
        idempotencyKey: idempotencyKey || null,
      },
    });
    acquired.opId = fresh.id;
  } else if (acquired.kind === "resumed") {
    // تلاش مجدد روی عملیات کهنه (failed/released یا نیمه‌تمام پس از Crash) —
    // اگر opId آن به رکورد فعالی وصل است، همان نتیجه برگردانده می‌شود.
    const resumedExisting = await db.booking.findUnique({
      where: { opId: acquired.opId },
      select: { id: true, trackingCode: true, status: true },
    });
    if (resumedExisting && resumedExisting.status !== CANCELLED) {
      await confirmOp(acquired.opId, resumedExisting.id).catch(() => null);
      bump("bookingIdempotentReplay");
      return NextResponse.json({
        ok: true,
        trackingCode: resumedExisting.trackingCode,
        message: `این ثبت‌نام قبلاً ثبت شده است؛ کد پیگیری: ${resumedExisting.trackingCode}.`,
        id: resumedExisting.id,
        idempotentReplay: true,
      });
    }
    if (resumedExisting) {
      // رکوردِ لغوشده به این عملیات وصل است (opId یکتاست) — عملیات تازه لازم است؛
      // قدیمی «جایگزین» و کلیدش آزاد می‌شود.
      await db.bookingOp
        .update({
          where: { id: acquired.opId },
          data: { idempotencyKey: null, note: "جایگزین شد — رکورد وصل به این عملیات لغو شده بود" },
        })
        .catch((e) => log.warn("supersede-op-failed", { err: safeErr(e) }));
      const fresh = await db.bookingOp.create({
        data: { memberId: session.id, programSlug, guests, status: "reserving", idempotencyKey: idempotencyKey || null },
      });
      acquired.opId = fresh.id;
    } else {
      // بدون رکورد — فقط اگر failed/released باشد ری‌ست می‌شود؛ op «reserved»
      // یعنی ظرفیت قبلاً گرفته شده و reserveCapacity خودش تشخیص می‌دهد (بدون
      // گرفتن دوبارهٔ ظرفیت) — ری‌ستِ آنجا باعث رزرو دوباره می‌شد.
      const cur = await db.bookingOp.findUnique({
        where: { id: acquired.opId },
        select: { status: true },
      });
      if (cur?.status !== "reserved") {
        await db.bookingOp
          .update({ where: { id: acquired.opId }, data: { status: "reserving", note: "" } })
          .catch((e) => log.warn("reset-op-failed", { err: safeErr(e) }));
      }
    }
  }

  const opId = acquired.opId;

  // ─── سد ثبت‌نام فعال تکراری (هر کاربر در هر برنامه یک ثبت‌نام فعال) ───
  // ایندکس یکتای activeKey همین را در سطح دیتابیس هم تضمین می‌کند؛ این بررسی
  // پیام خطای شفاف فارسی می‌دهد. پس از لغو، ثبت‌نام مجدد آزاد است.
  // (فقط برای عملیاتِ واقعاً جدید اجرا می‌شود — replay بالاتر برگشته است.)
  const activeExisting = await db.booking.findFirst({
    where: { memberId: session.id, programSlug, status: { not: CANCELLED } },
    select: { id: true, trackingCode: true },
  });
  if (activeExisting) {
    bump("bookingDuplicate");
    await failOp(opId, "ثبت‌نام فعال تکراری").catch(() => null);
    return NextResponse.json(
      {
        error: "شما قبلاً در این برنامه ثبت‌نام کرده‌اید؛ برای ثبت‌نام مجدد ابتدا ثبت‌نام فعلی را لغو کنید.",
        existingTrackingCode: activeExisting.trackingCode,
      },
      { status: 409 }
    );
  }

  // ─── رزرو اتمیک ظرفیت (به همراه گذار عملیات به reserved در همان تراکنش) ───
  const reserved = await reserveCapacity(opId, programSlug, guests, program.capacity);
  if (!reserved) {
    bump("bookingFailed");
    return NextResponse.json(
      { error: "ظرفیت این برنامه در همین لحظه تکمیل شد؛ لطفاً دوباره تلاش کنید." },
      { status: 409 }
    );
  }

  // ─── ساخت رکورد ثبت‌نام — با جبران خودکار ───
  // اگر ساخت رکورد شکست بخورد، ظرفیتِ رزروشده بلافاصله آزاد می‌شود تا شمارنده
  // با واقعیت ناهماهنگ نماند (الگوی Saga). اگر حتی همین جبران هم اجرا نشود،
  // Recovery Worker پس از راه‌اندازی مجدد عملیات را تعیین تکلیف می‌کند.
  const trackingCode = newTrackingCode();
  let booking;
  try {
    booking = await withBusyRetry(() =>
      db.booking.create({
        data: {
          memberId: session.id,
          programSlug,
          fullName: joinFullName(fn, ln),
          phone,
          email,
          guests,
          companionsJson: JSON.stringify(companions),
          hasVehicle,
          note,
          trackingCode,
          status: BOOKING_PENDING,
          opId,
          activeKey: `${session.id}:${programSlug}`,
        },
      })
    );
  } catch (e) {
    const err = e as { code?: string };
    // سد دیتابیسی ثبت‌نام فعال تکراری (پنجرهٔ narrow بین بررسی بالا و ساخت رکورد)
    if (err.code === "P2002") {
      bump("bookingDuplicate");
      await releaseOpCapacity(opId, programSlug, guests).catch(() => null);
      await failOp(opId, "ثبت‌نام فعال تکراری").catch(() => null);
      log.warn("duplicate-active-blocked", { memberId: session.id.slice(0, 8), programSlug });
      return NextResponse.json(
        { error: "شما قبلاً در این برنامه ثبت‌نام کرده‌اید؛ ابتدا ثبت‌نام فعلی را لغو کنید." },
        { status: 409 }
      );
    }
    console.error("[booking:create]", e);
    log.error("booking-create-failed", { opId, err: safeErr(e) });
    // جبران فوری: آزادسازی ظرفیت + عملیات failed
    await releaseOpCapacity(opId, programSlug, guests).catch(() => null);
    await failOp(opId, `خطای ساخت رکورد: ${safeErr(e).name}`).catch(() => null);
    bump("bookingFailed");
    return NextResponse.json({ error: "ثبت ثبت‌نام انجام نشد؛ لطفاً دوباره تلاش کنید." }, { status: 500 });
  }

  // ─── تأیید عملیات (پس از این نقطه، Crash فقط تأیید را عقب می‌اندازد که Recovery completes) ───
  await confirmOp(opId, booking.id).catch((e) =>
    log.warn("confirm-op-failed-recovery-will-fix", { opId, err: safeErr(e) })
  );

  // ─── تکمیل خودکار وضعیت با پر شدن آخرین جا ───
  // شرط روی «مقادیر تازه» اعمال می‌شود (booked >= capacity) نه مقادیر خوانده‌شدهٔ قدیمی.
  await db.program
    .updateMany({
      where: { slug: programSlug, booked: { gte: program.capacity }, status: "در حال ثبت‌نام" },
      data: { status: "تکمیل ظرفیت" },
    })
    .catch(() => null);

  // ── حذف ردیف لیست انتظار همین کاربر (اصلاحیهٔ بند ۵) ──
  // ثبت‌نام موفق = دیگر نیازی به اطلاعِ بازشدن ظرفیت نیست. best-effort.
  await db.programNotifyRequest
    .deleteMany({ where: { programSlug, memberId: session.id, kind: "waitlist" } })
    .catch(() => null);

  // اطلاع ثبت‌نام جدید به مدیران — کانال‌ها و قالب از «نوع ارسال پیام‌ها» (best-effort)
  await dispatchNotify({
    typeKey: "booking-new",
    audience: "admins",
    vars: {
      "نام_کاربر": booking.fullName,
      "نام_برنامه": program.title,
      "تعداد_نفر": toFa(guests),
      "کدپیگیری_رزرو_کاربر": toFa(trackingCode),
    },
    link: `/programs/${programSlug}`,
    icon: "clipboard-check",
    level: "info",
    actor: booking.fullName,
  });

  bump("bookingSuccess");
  log.info("booking-created", {
    opId,
    bookingId: booking.id,
    programSlug,
    guests,
    idempotent: !!idempotencyKey,
    durMs: Date.now() - t0,
  });

  return NextResponse.json({
    ok: true,
    trackingCode,
    message: `ثبت‌نام شما ثبت شد و در حال بررسی است؛ کد پیگیری: ${trackingCode}.`,
    id: booking.id,
  });
}
