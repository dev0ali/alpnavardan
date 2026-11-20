import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { PROGRAM_CANCELLED } from "@/lib/status";
import { dispatchNotify } from "@/lib/notify-dispatch";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/reminders?key=CRON_SECRET — یادآوری ۸ ساعت پیش از آغاز (کانال‌ها از «نوع ارسال پیام‌ها»).
 *
 * - فقط ثبت‌نام‌های لغونشدهٔ برنامه‌هایی که شروع‌شان در ۸ ساعت آینده است و
 *   هنوز یادآوری نگرفته‌اند (reminderSentAt) — ضد تکرار در اجراهای بعدی.
 * - فقط اگر عضو، یادآوری را غیرفعال نکرده باشد (پیش‌فرض: فعال).
 * - احراز: ?key= برابر CRON_SECRET (مقایسهٔ زمان‌ثابت)؛ بدون CRON_SECRET در
 *   environment، همیشه ۵۰۳ — fail-closed تا کسی نتواند اسپم پیامکی راه بیندازد.
 *
 * اجرا: هر ۱۵ تا ۳۰ دقیقه با Task Scheduler/کرون:
 *   curl "https://DOMAIN/api/cron/reminders?key=SECRت"
 */
const HORIZON_MS = 8 * 60 * 60_000;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) return false;
  const key = req.nextUrl.searchParams.get("key") ?? "";
  const a = Buffer.from(createHmac("sha256", secret).update(key).digest("hex"), "hex");
  const b = Buffer.from(createHmac("sha256", secret).update(secret).digest("hex"), "hex");
  // مقایسهٔ هش‌ها (طول ثابت) به‌جای خودِ رشته‌ها — مقاوم به timing
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    const hasSecret = !!(process.env.CRON_SECRET?.trim() ?? "");
    return NextResponse.json(
      {
        ok: false,
        error: hasSecret ? "کلید نامعتبر است." : "CRON_SECRET در سرور تنظیم نشده است.",
      },
      { status: hasSecret ? 403 : 503 }
    );
  }

  const now = Date.now();
  const horizon = now + HORIZON_MS;

  const programs = await db.program.findMany({
    select: { slug: true, title: true, startISO: true, startDateLabel: true, status: true },
  });
  const upcoming = programs.filter((p) => {
    if (!p.startISO || p.status === PROGRAM_CANCELLED) return false;
    const t = Date.parse(p.startISO);
    return Number.isFinite(t) && t > now && t <= horizon;
  });
  if (upcoming.length === 0) {
    return NextResponse.json({ ok: true, checked: 0, sent: 0, skipped: 0, failed: 0 });
  }
  const bySlug = new Map(upcoming.map((p) => [p.slug, p]));

  const bookings = await db.booking.findMany({
    where: {
      programSlug: { in: upcoming.map((p) => p.slug) },
      status: { not: "لغوشده" },
      reminderSentAt: null,
    },
    select: {
      id: true,
      memberId: true,
      programSlug: true,
      fullName: true,
      phone: true,
      email: true,
      trackingCode: true,
    },
  });

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const b of bookings) {
    const program = bySlug.get(b.programSlug);
    if (!program) {
      skipped += 1;
      continue;
    }
    if (!(b.phone ?? "").trim() && !(b.memberId ?? "").trim()) {
      // بدون موبایل و بدون حساب — هیچ کانالی ممکن نیست
      skipped += 1;
      continue;
    }
    // ترجیح عضو: فقط با شناسهٔ حساب یا تطبیق موبایل/ایمیل (خالی‌ها نادیده)
    let optedOut = false;
    try {
      const member = b.memberId
        ? await db.member.findUnique({ where: { id: b.memberId }, select: { notifyReminder: true } })
        : await (async () => {
            const ors = [
              ...(b.phone.trim() ? [{ phone: b.phone.trim() }] : []),
              ...(b.email.trim() ? [{ email: b.email.trim() }] : []),
            ];
            if (ors.length === 0) return null;
            return db.member.findFirst({ where: { OR: ors }, select: { notifyReminder: true } });
          })();
      optedOut = member?.notifyReminder === false;
    } catch {
      /* DB hiccup → احتیاط: ارسال نکن */
      skipped += 1;
      continue;
    }
    if (optedOut) {
      skipped += 1;
      continue;
    }
    // کانال‌ها و قالب از باکس «نوع ارسال پیام‌ها» — موفقیت هر کانالی کافی است
    const memberId = b.memberId?.trim() || "";
    const res = await dispatchNotify({
      typeKey: "booking-reminder",
      target: { memberId: memberId || undefined, phone: b.phone, email: b.email },
      vars: {
        "نام_کوچک": b.fullName.trim().split(/\s+/)[0] || "",
        "نام_برنامه": program.title,
        "تاریخ_رفت_برنامه": program.startDateLabel,
        "کدپیگیری_رزرو_کاربر": b.trackingCode,
      },
      link: `/programs/${b.programSlug}`,
      icon: "alarm-clock",
      level: "info",
      actor: "یادآور خودکار",
    });
    if (res.inbox || res.sms === "sent" || res.email === "sent") {
      sent += 1;
      await db.booking.update({ where: { id: b.id }, data: { reminderSentAt: new Date() } });
    } else {
      failed += 1;
    }
  }

  return NextResponse.json({ ok: true, checked: bookings.length, sent, skipped, failed });
}
