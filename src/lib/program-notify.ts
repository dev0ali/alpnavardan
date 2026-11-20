import { db } from "@/lib/db";
import { dispatchNotify } from "@/lib/notify-dispatch";

/**
 * اطلاع‌رسانی رویدادهای برنامه — هستهٔ مشترک مسیرهای ادمین.
 *
 * ۱) «شروع ثبت‌نام» به کاربرانی که در حالت «به‌زودی» درخواست داده‌اند (kind="notify").
 * ۲) «لغو برنامه» به درخواست‌دهنده‌های اطلاع‌رسانی (notify + waitlist).
 * ۳) «تغییر تاریخ برنامه» به ثبت‌نام‌شده‌های فعال + لیست انتظار اطلاع‌نشده.
 * ۴) «بازشدن ظرفیت» به نوبت لیست انتظار (kind="waitlist" و notifiedAt خالی).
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
      where: { programSlug, kind: "notify", notifiedAt: null },
      select: { id: true, memberId: true, createdAt: true },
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
        kind: "program",
        // createdAt در کلید هست: ثبتِ تازه (upsert) createdAt را ریست می‌کند و
        // اعلانِ دورِ بعدیِ اشتراک با کلید تازه می‌رود؛ تکرارِ همان دور رد می‌شود.
        dedupeKey: `program-open:${programSlug}:${req.memberId}:${new Date(req.createdAt).getTime()}`,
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
 * «لغو برنامه» به کاربرانی که برایش درخواست داده‌اند (notify + waitlist).
 * شامل درخواست‌های قبلاً ارسال‌شده هم هست — لغو رویداد تازه‌ای است؛ ضدتکرار
 * با dedupeKey اختصاصی لغو انجام می‌شود. پس از اطلاع‌رسانی، ردیف‌ها مهر
 * notifiedAt می‌خورند تا اعلان‌های بعدی (ظرفیت/تاریخ) برای برنامهٔ لغوشده نرود.
 */
export async function notifyProgramCancelledToRequesters(slug: string, title?: string): Promise<number> {
  const programSlug = (slug ?? "").trim();
  if (!programSlug) return 0;
  const programTitle = (title ?? "").trim() || programSlug;

  try {
    const requests = await db.programNotifyRequest.findMany({
      where: { programSlug },
      select: { id: true, memberId: true, createdAt: true },
    });
    let created = 0;
    const notifiedIds: string[] = [];
    for (const req of requests) {
      const res = await dispatchNotify({
        // قالب درخواست‌دهنده‌ها جدا است (اصلاحیهٔ بند ۷) — بدون کد پیگیری و نام کوچک
        typeKey: "program-cancel-requesters",
        target: { memberId: req.memberId },
        vars: { "نام_برنامه": programTitle, "لینک_برنامه": `/programs/${programSlug}` },
        link: `/programs/${programSlug}`,
        icon: "calendar-x",
        level: "warning",
        kind: "program",
        dedupeKey: `program-cancel-requesters:${programSlug}:${req.memberId}:${new Date(req.createdAt).getTime()}`,
      });
      if (res.inbox || res.sms === "sent" || res.email === "sent") {
        created += 1;
        notifiedIds.push(req.id);
      }
    }
    // ردیف‌های اطلاع‌رسانی‌شده مهر می‌خورند — برنامه لغو شده و اعلان بعدی معنا ندارد
    if (notifiedIds.length > 0) {
      await db.programNotifyRequest.updateMany({
        where: { id: { in: notifiedIds } },
        data: { notifiedAt: new Date() },
      });
    }
    return created;
  } catch {
    return 0;
  }
}

/**
 * «تغییر تاریخ برنامه» به ثبت‌نام‌شده‌های فعال + لیست انتظار اطلاع‌نشده.
 * dedupeKey شامل memberId است → کسی که هم ثبت‌نام‌شده و هم لیست‌انتظاری است
 * فقط یک پیام می‌گیرد (نوبت دوم با کلید تکراری رد می‌شود).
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
    const [bookings, waitlist] = await Promise.all([
      db.booking.findMany({
        where: { programSlug, status: { in: ACTIVE_BOOKING_STATUSES } },
        select: { memberId: true, phone: true, email: true, fullName: true },
      }),
      db.programNotifyRequest.findMany({
        where: { programSlug, kind: "waitlist", notifiedAt: null },
        select: { memberId: true },
      }),
    ]);

    let created = 0;
    const seen = new Set<string>();

    // قالب لیست‌انتظاری‌ها جدا است (اصلاحیهٔ بند ۷) — «ثبت‌نام شما معتبر است»
    // دربارهٔ ایشان درست نیست؛ آن‌ها هنوز ثبت‌نام نکرده‌اند.
    const send = async (
      memberId: string,
      phone?: string,
      email?: string,
      fullName?: string,
      waitlist = false
    ) => {
      if (!memberId || seen.has(memberId)) return; // ثبت‌نام‌شده + لیست‌انتظاری → یک پیام
      seen.add(memberId);
      const res = await dispatchNotify({
        typeKey: waitlist ? "program-date-waitlist" : "program-date",
        target: { memberId, phone: phone ?? "", email: email ?? "" },
        vars: {
          ...(waitlist ? {} : { "نام_کوچک": firstNameOf(fullName ?? "") }),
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
    };

    for (const b of bookings) {
      const memberId = await resolveBookingMemberId(b);
      await send(memberId, b.phone, b.email, b.fullName);
    }
    for (const w of waitlist) {
      await send(w.memberId, undefined, undefined, undefined, true);
    }
    return created;
  } catch {
    return 0;
  }
}

/**
 * «بازشدن ظرفیت» به نوبت لیست انتظار (سند بند ۷).
 *
 * - فقط وقتی ظرفیت باقی‌مانده (capacity - booked) مثبت است اجرا می‌شود.
 * - درخواست‌های kind="waitlist" با notifiedAt خالی، به‌ترتیب createdAt اطلاع‌رسانی
 *   می‌شوند و پس از ارسال موفق notifiedAt می‌خورند (در همان جریان ظرفیت).
 * - dedupeKey یکتا (شامل requestId) از ارسال دوباره جلوگیری می‌کند.
 * - اعلان فقط خبر می‌دهد و ظرفیتی رزرو نمی‌کند — متنش هم همین را می‌گوید.
 */
export async function notifyWaitlistCapacityOpened(slug: string): Promise<{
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
      select: { title: true, slug: true, capacity: true, booked: true },
    });
    if (!program || program.capacity - program.booked <= 0) {
      return { checked: 0, sent: 0, skipped: 0, failed: 0 };
    }

    const requests = await db.programNotifyRequest.findMany({
      where: { programSlug, kind: "waitlist", notifiedAt: null },
      orderBy: { createdAt: "asc" },
      select: { id: true, memberId: true, createdAt: true },
    });
    if (requests.length === 0) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const notifiedIds: string[] = [];

    for (const req of requests) {
      const member = await db.member.findUnique({
        where: { id: req.memberId },
        select: { phone: true, email: true, isActive: true, fullName: true },
      });
      if (!member || member.isActive === false) {
        skipped += 1;
        continue;
      }
      const res = await dispatchNotify({
        typeKey: "program-capacity",
        target: { memberId: req.memberId, phone: member.phone, email: member.email },
        vars: {
          "نام_کوچک": firstNameOf(member.fullName),
          "نام_برنامه": program.title,
          "لینک_برنامه": `/programs/${program.slug}`,
        },
        link: `/programs/${program.slug}`,
        icon: "bell-ring",
        level: "info",
        kind: "program",
        // createdAt در کلید هست: ثبت مجدد لیست انتظار (upsert) createdAt را ریست
        // می‌کند و اعلانِ بازشدنِ ظرفیتِ بعدی با کلید تازه می‌رود.
        dedupeKey: `program-capacity:${programSlug}:${req.memberId}:${req.id}:${new Date(req.createdAt).getTime()}`,
      });
      if (res.inbox || res.sms === "sent" || res.email === "sent") {
        sent += 1;
        notifiedIds.push(req.id);
      } else {
        failed += 1;
      }
    }

    if (notifiedIds.length > 0) {
      await db.programNotifyRequest.updateMany({
        where: { id: { in: notifiedIds } },
        data: { notifiedAt: new Date() },
      });
    }
    return { checked: requests.length, sent, skipped, failed };
  } catch {
    return { checked: 0, sent: 0, skipped: 0, failed: 0 };
  }
}

