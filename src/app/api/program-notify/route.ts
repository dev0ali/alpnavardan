import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { effectiveStatus } from "@/lib/status";
import { isValidPhone, normalizeDigits, toFa } from "@/lib/fa";
import { dispatchNotify } from "@/lib/notify-dispatch";

export const dynamic = "force-dynamic";

const MAX_WAITLIST_GUESTS = 8;

/** وضعیت‌های ثبت‌نامی که «فعال» به شمار می‌آیند — داشتن یکی یعنی لیست انتظار بی‌معنی است */
const ACTIVE_BOOKING_STATUSES = ["در حال بررسی", "تاییدشده"];

/**
 * درخواست اطلاع‌رسانی کاربران برای برنامه‌ها:
 *  - kind="notify"   → «خبرم کن» در حالت «به‌زودی» (اطلاع از شروع ثبت‌نام)
 *  - kind="waitlist" → «ثبت در لیست انتظار» در حالت «تکمیل ظرفیت» (اطلاع از بازشدن ظرفیت)
 *
 * اصلاحیهٔ بند ۵:
 *  - kind از «وضعیت سرور» تعیین می‌شود نه از بدنهٔ درخواست
 *    («به‌زودی»=notify، «تکمیل ظرفیت»=waitlist، غیر آن ۴۰۹).
 *  - هر کاربر برای هر برنامه فقط یک ردیف دارد (کلید یکتای دوستونی)؛
 *    ثبت تازه = upsert با notifiedAt=null و createdAt=now.
 *  - اگر کاربر ثبت‌نام فعال در برنامه دارد → ۴۰۹.
 *  - در ثبت‌نام موفق، ردیف لیست انتظار همان کاربر پاک می‌شود (در api/booking).
 */
interface NotifyBody {
  programSlug?: string;
  slug?: string;
  kind?: string;
  fullName?: string;
  phone?: string;
  guests?: number;
  hasVehicle?: boolean;
  note?: string;
}

async function bodyOf(req: NextRequest): Promise<NotifyBody> {
  const fromQuery = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  if (fromQuery) return { programSlug: fromQuery };
  return (await req.json().catch(() => null)) as NotifyBody | null ?? {};
}

const slugOf = (b: NotifyBody): string => String(b.programSlug ?? b.slug ?? "").trim();

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const slug = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  if (!slug) return NextResponse.json({ ok: false, error: "برنامه مشخص نیست." }, { status: 400 });

  // کلید یکتای دوستونی → حداکثر یک ردیف برای هر کاربر/برنامه
  const row = await db.programNotifyRequest.findFirst({
    where: { programSlug: slug, memberId: session.id },
    select: { kind: true },
  });
  return NextResponse.json({
    ok: true,
    subscribed: row?.kind === "notify",
    waitlisted: row?.kind === "waitlist",
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const body = await bodyOf(req);
  const slug = slugOf(body);
  if (!slug) return NextResponse.json({ ok: false, error: "برنامه مشخص نیست." }, { status: 400 });

  const program = await db.program.findUnique({
    where: { slug },
    select: { slug: true, title: true, status: true, startISO: true, endISO: true, durationDays: true, published: true },
  });
  if (!program || program.published === false) {
    return NextResponse.json({ ok: false, error: "برنامه یافت نشد." }, { status: 404 });
  }
  const status = effectiveStatus(program);

  // ── kind از وضعیت سرور تعیین می‌شود (اصلاحیهٔ بند ۵) ──
  if (status !== "به‌زودی" && status !== "تکمیل ظرفیت") {
    return NextResponse.json(
      {
        ok: false,
        error:
          status === "در حال ثبت‌نام"
            ? "ثبت‌نام این برنامه باز است؛ می‌توانید مستقیم ثبت‌نام کنید."
            : "در وضعیت فعلی برنامه، ثبت درخواست اطلاع‌رسانی ممکن نیست.",
      },
      { status: 409 }
    );
  }

  const member = await db.member.findUnique({
    where: { id: session.id },
    select: { fullName: true, phone: true },
  });

  // ── «خبرم کن» — فقط وضعیت «به‌زودی» ──
  if (status === "به‌زودی") {
    // ثبت تازه = upsert؛ ردیف قبلی (مثلاً لیست انتظار) بازنویسی و ضدتکرار ریست می‌شود
    await db.programNotifyRequest.upsert({
      where: { programSlug_memberId: { programSlug: slug, memberId: session.id } },
      create: { programSlug: slug, memberId: session.id, kind: "notify" },
      update: { kind: "notify", notifiedAt: null, createdAt: new Date(), seenByAdmin: false },
    });

    // اعلان به مدیران — «درخواست ثبت‌نام (برنامه: به‌زودی)» (پیامک پیش‌فرض خاموش)
    await dispatchNotify({
      typeKey: "notify-request-new",
      audience: "admins",
      vars: {
        "نام_برنامه": program.title,
        "نام_کاربر": member?.fullName ?? "",
        "موبایل_کاربر": member?.phone ?? "",
        "لینک_پنل": "/admin",
      },
      link: "/admin",
      icon: "bell-ring",
      level: "info",
      actor: member?.fullName ?? "کاربر",
    }).catch(() => undefined);

    return NextResponse.json({ ok: true, subscribed: true });
  }

  // ── لیست انتظار — فقط وضعیت «تکمیل ظرفیت» ──
  const fullName = String(body.fullName ?? "").trim();
  const phone = normalizeDigits(String(body.phone ?? "")).trim();
  const guests = Math.round(Number(body.guests ?? 1));
  const hasVehicle = Boolean(body.hasVehicle);
  const note = String(body.note ?? "").trim().slice(0, 500);

  if (fullName.length < 3) {
    return NextResponse.json({ ok: false, error: "نام و نام خانوادگی الزامی است." }, { status: 400 });
  }
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, error: "شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است." }, { status: 400 });
  }
  if (!Number.isFinite(guests) || guests < 1 || guests > MAX_WAITLIST_GUESTS) {
    return NextResponse.json({ ok: false, error: `تعداد نفرات باید بین ۱ تا ${toFa(MAX_WAITLIST_GUESTS)} باشد.` }, { status: 400 });
  }

  // ثبت‌نام فعال داریم → لیست انتظار بی‌معنی است (اصلاحیهٔ بند ۵)
  const activeBooking = await db.booking.findFirst({
    where: { programSlug: slug, memberId: session.id, status: { in: ACTIVE_BOOKING_STATUSES } },
    select: { id: true },
  });
  if (activeBooking) {
    return NextResponse.json(
      {
        ok: false,
        error: "شما در این برنامه ثبت‌نام فعال دارید؛ در صورت انصراف می‌توانید در لیست انتظار ثبت شوید.",
      },
      { status: 409 }
    );
  }

  // ثبت تازه = upsert — ردیف قبلی (حتی اطلاع‌رسانی‌شده) با اطلاعات تازه و
  // notifiedAt=null بازنویسی می‌شود؛ کاربر دوباره در نوبت اطلاع‌رسانی می‌افتد.
  await db.programNotifyRequest.upsert({
    where: { programSlug_memberId: { programSlug: slug, memberId: session.id } },
    create: { programSlug: slug, memberId: session.id, kind: "waitlist", fullName, phone, guests, hasVehicle, note },
    update: {
      kind: "waitlist",
      fullName,
      phone,
      guests,
      hasVehicle,
      note,
      notifiedAt: null,
      createdAt: new Date(),
      seenByAdmin: false,
    },
  });

  // اعلان به مدیران — «درخواست ثبت‌نام (برنامه: تکمیل ظرفیت)» (پیامک پیش‌فرض روشن)
  await dispatchNotify({
    typeKey: "waitlist-new",
    audience: "admins",
    vars: {
      "نام_برنامه": program.title,
      "نام_کاربر": fullName,
      "موبایل_کاربر": phone,
      "تعداد_نفر": toFa(guests),
      "وضعیت_خودرو": hasVehicle ? "، همراه خودرو" : "",
      ...(note ? { "توضیحات": ` — ${note}` } : {}),
      "لینک_پنل": "/admin",
    },
    link: "/admin",
    icon: "hourglass",
    level: "info",
    actor: fullName,
  }).catch(() => undefined);

  return NextResponse.json({ ok: true, waitlisted: true });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const body = await bodyOf(req);
  const slug = slugOf(body);
  if (!slug) return NextResponse.json({ ok: false, error: "برنامه مشخص نیست." }, { status: 400 });
  const kind = String(body.kind ?? "").trim() === "waitlist" ? "waitlist" : "notify";

  // با کلید یکتای دوستونی فقط یک ردیف هست؛ لغو = حذف کامل همان kind
  // (ردیف «خبرم کن» حتی اگر قبلاً اطلاع‌رسانی شده باشد حذف می‌شود تا حالت
  // دکمهٔ کاربر همیشه با واقعیت هم‌راستا بماند)
  await db.programNotifyRequest.deleteMany({
    where: { programSlug: slug, memberId: session.id, kind },
  });

  return NextResponse.json({ ok: true, ...(kind === "waitlist" ? { waitlisted: false } : { subscribed: false }) });
}
