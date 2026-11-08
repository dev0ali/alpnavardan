import { db } from "@/lib/db";
import { dispatchNotify } from "@/lib/notify-dispatch";

/**
 * اطلاع‌رسانی رویدادهای برنامه — هستهٔ مشترک مسیرهای ادمین.
 *
 * ۱) «شروع ثبت‌نام» به کاربرانی که در حالت «به‌زودی» درخواست داده‌اند.
 * ۲) «لغو برنامه» به درخواست‌دهنده‌های اطلاع‌رسانی (تیک‌خورده‌ها).
 * ۳) «تغییر تاریخ برنامه» به ثبت‌نام‌شده‌های فعال.
 *
 * همه از dispatchNotify می‌گذرند: کانال‌ها (اعلان/پیامک/ایمیل) و قالب متن
 * هر کانال از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها) خوانده می‌شود.
 * همه best-effort هستند: هرگز throw نمی‌کنند تا مسیر ذخیرهٔ ادمین خراب نشود.
 */

/** وضعیت‌های فعال ثبت‌نام — همین‌ها مخاطب اطلاع‌رسانی تاریخ/لغو هستند. */
const ACTIVE_BOOKING_STATUSES = ["در حال بررسی", "تاییدشده"];

export async function notifyProgramRegistrationOpened(slug: string): Promise<{
  checked: number;
  sent: number;
  skipped: number;
  failed: number;
}> {
  const programSlug = (slug ?? "").trim();
  if (!programSlug) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

  try {
    const program = await db.program.findUnique({
      where: { slug: programSlug },
      select: { title: true, slug: true },
    });
    if (!program) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

    const requests = await db.programNotifyRequest.findMany({
      where: { programSlug, notifiedAt: null },
      select: { id: true, memberId: true },
    });
    if (requests.length === 0) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const req of requests) {
      const member = await db.member.findUnique({
        where: { id: req.memberId },
        select: { phone: true, email: true, isActive: true },
      });
      if (!member || member.isActive === false) {
        skipped += 1;
        continue;
      }

      // کانال‌ها و قالب‌ها از «نوع ارسال پیام‌ها» — موفقیت هر کانالی کافی است
      const res = await dispatchNotify({
        typeKey: "program-open",
        target: { memberId: req.memberId, phone: member.phone, email: member.email },
        vars: {
          "نام_برنامه": program.title,
          "لینک_برنامه": `/programs/${program.slug}`,
        },
        link: `/programs/${program.slug}`,
        icon: "bell-ring",
        level: "info",
        dedupeKey: `program-open:${programSlug}:${req.memberId}`,
      });

      if (res.inbox || res.sms === "sent" || res.email === "sent") {
        sent += 1;
        await db.programNotifyRequest.update({ where: { id: req.id }, data: { notifiedAt: new Date() } });
      } else {
        failed += 1;
      }
    }

    return { checked: requests.length, sent, skipped, failed };
  } catch {
    return { checked: 0, sent: 0, skipped: 0, failed: 0 };
  }
}

/** یافتن حساب کاربرِ یک ثبت‌نام — با شناسهٔ حساب یا تطبیق موبایل/ایمیل (ثبت‌نام‌های قدیمی). */
export async function resolveBookingMemberId(b: {
  memberId?: string | null;
  phone?: string;
  email?: string;
}): Promise<string> {
  const direct = (b.memberId ?? "").trim();
  if (direct) return direct;
  const phone = (b.phone ?? "").trim();
  const email = (b.email ?? "").trim().toLowerCase();
  if (!phone && !email) return "";
  try {
    const m = await db.member.findFirst({
      where: {
        OR: [
          ...(phone ? [{ phone }] : []),
          ...(email ? [{ email }] : []),
        ],
      },
      select: { id: true },
    });
    return m?.id ?? "";
  } catch {
    return "";
  }
}

/** نام کوچک ثبت‌نام‌کننده — اولین واژهٔ نام کامل. */
const firstNameOf = (fullName: string): string => fullName.trim().split(/\s+/)[0] || "";

/**
 * «لغو برنامه» به کاربرانی که برایش درخواست اطلاع‌رسانی داده‌اند (تیک‌خورده‌ها).
 * شامل درخواست‌های قبلاً ارسال‌شده هم هست — لغو رویداد تازه‌ای است؛ ضدتکرار
 * با dedupeKey اختصاصی لغو انجام می‌شود.
 */
export async function notifyProgramCancelledToRequesters(slug: string, title?: string): Promise<number> {
  const programSlug = (slug ?? "").trim();
  if (!programSlug) return 0;
  const programTitle = (title ?? "").trim() || programSlug;

  try {
    const requests = await db.programNotifyRequest.findMany({
      where: { programSlug },
      select: { memberId: true },
    });
    let created = 0;
    for (const req of requests) {
      const res = await dispatchNotify({
        typeKey: "program-cancel",
        target: { memberId: req.memberId },
        vars: { "نام_برنامه": programTitle, "لینک_برنامه": `/programs/${programSlug}` },
        link: `/programs/${programSlug}`,
        icon: "calendar-x",
        level: "warning",
        dedupeKey: `program-cancel-notify:${programSlug}:${req.memberId}`,
      });
      if (res.inbox || res.sms === "sent" || res.email === "sent") created += 1;
    }
    return created;
  } catch {
    return 0;
  }
}

/**
 * «تغییر تاریخ برنامه» به ثبت‌نام‌شده‌های فعال همان برنامه.
 * ضدتکرار با تاریخ جدید: ذخیره‌های تکراریِ یک تاریخ، اعلان دوم نمی‌سازند؛
 * هر تغییر تاریخ تازه، یک اعلان تازه می‌گیرد.
 */
export async function notifyProgramDateChanged(
  slug: string,
  title: string,
  newDateLabel: string,
  endDateLabel?: string
): Promise<number> {
  const programSlug = (slug ?? "").trim();
  if (!programSlug) return 0;
  const programTitle = (title ?? "").trim() || programSlug;
  const label = (newDateLabel ?? "").trim();
  if (!label) return 0;

  try {
    const bookings = await db.booking.findMany({
      where: { programSlug, status: { in: ACTIVE_BOOKING_STATUSES } },
      select: { id: true, memberId: true, phone: true, email: true, fullName: true },
    });
    if (bookings.length === 0) return 0;

    let created = 0;
    for (const b of bookings) {
      const memberId = await resolveBookingMemberId(b);
      if (!memberId) continue;
      const res = await dispatchNotify({
        typeKey: "program-date",
        target: { memberId, phone: b.phone, email: b.email },
        vars: {
          "نام_کوچک": firstNameOf(b.fullName),
          "نام_برنامه": programTitle,
          "تاریخ_رفت_برنامه": label,
          ...(endDateLabel?.trim() ? { "تاریخ_برگشت_برنامه": endDateLabel.trim() } : {}),
          "لینک_برنامه": `/programs/${programSlug}`,
        },
        link: `/programs/${programSlug}`,
        icon: "calendar-clock",
        level: "warning",
        kind: "program",
        // کلید ضدتکرار باید «به ازای هر عضو» یکتا باشد — dedupeKey سراسری
        // است؛ بدون memberId فقط اولین عضو اعلان می‌گرفت و بقیه بی‌خبر
        // می‌ماندند (باگ). الگوی همانند بقیهٔ اعلان‌های همین فایل.
        dedupeKey: `program-date:${programSlug}:${memberId}:${label}`,
      });
      if (res.inbox || res.sms === "sent" || res.email === "sent") created += 1;
    }
    return created;
  } catch {
    return 0;
  }
}
