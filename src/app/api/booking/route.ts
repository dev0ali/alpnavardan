import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { getSessionUser, joinFullName } from "@/lib/auth";
import { isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";
import { hasDeparturePassed, isProgramEnded, PROGRAM_CANCELLED } from "@/lib/status";

export const dynamic = "force-dynamic";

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

/** POST /api/booking — register for a program (login required). */
export async function POST(req: NextRequest) {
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
    return NextResponse.json({ error: "ظرفیت این برنامه تکمیل است." }, { status: 409 });
  }
  if (program.capacity - program.booked < guests) {
    return NextResponse.json({ error: "ظرفیت باقی‌مانده کافی نیست." }, { status: 409 });
  }

  const trackingCode = newTrackingCode();
  const booking = await db.booking.create({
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
    },
  });
  await db.program.update({
    where: { slug: programSlug },
    data: {
      booked: { increment: guests },
      // تکمیل خودکار ظرفیت: با پر شدن آخرین جا، وضعیت به «تکمیل ظرفیت» می‌رود
      ...(program.status === "در حال ثبت‌نام" && program.booked + guests >= program.capacity
        ? { status: "تکمیل ظرفیت" }
        : {}),
    },
  });

  return NextResponse.json({
    ok: true,
    trackingCode,
    message: `ثبت‌نام شما ثبت شد و در حال بررسی است؛ کد پیگیری: ${trackingCode}.`,
    id: booking.id,
  });
}
