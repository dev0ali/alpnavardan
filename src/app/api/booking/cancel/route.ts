import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeDigits } from "@/lib/fa";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST /api/booking/cancel — cancel a registration by tracking code + phone.
 * Frees the reserved seats on the program (booked decremented, floored at 0)
 * and marks the booking «لغوشده» so the profile can show its state.
 * Idempotent: cancelling an already-cancelled booking returns success.
 *
 * Defense-in-depth: the 7-day cutoff mirrors the client rule in
 * views/profile.tsx (CANCEL_CUTOFF_DAYS) — a request that slips past the UI
 * (e.g. crafted fetch, stale tab) still gets rejected here, because close to
 * departure the club must handle logistics (catering, transport, permits).
 * Seat freeing runs in a transaction so booking-update and seat-decrement
 * can't diverge under concurrent requests.
 */
const CANCEL_CUTOFF_DAYS = 7;

function canSelfCancel(startISO: string | undefined | null): boolean {
  if (!startISO) return true;
  const start = new Date(startISO).getTime();
  if (!Number.isFinite(start)) return true;
  return start - Date.now() > CANCEL_CUTOFF_DAYS * 86_400_000;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const trackingCode = String(body?.trackingCode ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();

  if (!trackingCode || !/^09\d{9}$/.test(phone)) {
    return NextResponse.json(
      { error: "کد پیگیری و شماره موبایل معتبر الزامی است." },
      { status: 400 }
    );
  }

  // محدودیت نرخ per-phone — حدس کد پیگیری (مخصوصاً کدهای ۴ رقمی قدیمی) را عملاً می‌بندد؛
  // تلاش‌های ناموفق هم در سطل شمرده می‌شوند.
  const rl = rateLimit(`cancel:${phone}`, 8, 15 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: `تلاش‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.` },
      { status: 429 }
    );
  }

  const booking = await db.booking.findFirst({
    where: { trackingCode, phone },
  });
  if (!booking) {
    return NextResponse.json(
      { error: "ثبت‌نامی با این کد پیگیری و شماره یافت نشد." },
      { status: 404 }
    );
  }
  if (booking.status === "لغوشده") {
    return NextResponse.json({ ok: true, message: "این ثبت‌نام قبلاً لغو شده است.", alreadyCancelled: true });
  }

  const program = await db.program.findUnique({
    where: { slug: booking.programSlug },
    select: { booked: true, startISO: true },
  });

  if (!canSelfCancel(program?.startISO)) {
    return NextResponse.json(
      {
        error:
          "به حرکت این برنامه کمتر از ۷ روز مانده و لغو خودکار ممکن نیست؛ لطفاً با گروه (۰۲۱-۸۸۷۷۶۶۵۵) هماهنگ کنید.",
        reason: "cutoff",
      },
      { status: 409 }
    );
  }

  await db.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "لغوشده", cancelledAt: new Date() },
    });
    if (booking.guests > 0 && program) {
      await tx.program.update({
        where: { slug: booking.programSlug },
        data: { booked: Math.max(0, program.booked - booking.guests) },
      });
    }
  });

  return NextResponse.json({
    ok: true,
    message: "ثبت‌نام شما لغو شد؛ در صورت نیاز دوباره می‌توانید ثبت‌نام کنید.",
  });
}
