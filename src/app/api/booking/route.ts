import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";
import { isProgramEnded } from "@/lib/status";

export const dynamic = "force-dynamic";

/** POST /api/booking — register for a program. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const programSlug = String(body?.programSlug ?? "").trim();
  const fullName = String(body?.fullName ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const email = String(body?.email ?? "").trim();
  const guests = Math.max(1, Math.min(8, Number(body?.guests ?? 1) || 1));
  const note = String(body?.note ?? "").trim();

  if (!programSlug || !fullName || !isValidPhone(phone)) {
    return NextResponse.json(
      { error: "نام و شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است." },
      { status: 400 }
    );
  }
  if (email && !isValidEmail(email)) {
    return NextResponse.json({ error: "ایمیل واردشده معتبر نیست." }, { status: 400 });
  }
  const program = await db.program.findUnique({ where: { slug: programSlug } });
  if (!program) {
    return NextResponse.json({ error: "برنامه یافت نشد." }, { status: 404 });
  }
  // D6: past-date programs are ended — registration closed server-side too
  if (isProgramEnded(program)) {
    return NextResponse.json(
      { error: "مهلت ثبت‌نام این برنامه پایان یافته است." },
      { status: 409 }
    );
  }
  if (program.capacity - program.booked < guests) {
    return NextResponse.json({ error: "ظرفیت باقی‌مانده کافی نیست." }, { status: 409 });
  }

  const trackingCode = String(Math.floor(1000 + Math.random() * 9000));
  const booking = await db.booking.create({
    data: { programSlug, fullName, phone, email, guests, note, trackingCode },
  });
  await db.program.update({
    where: { slug: programSlug },
    data: { booked: { increment: guests } },
  });

  return NextResponse.json({
    ok: true,
    trackingCode,
    message: `ثبت‌نام شما با موفقیت انجام شد؛ کد پیگیری: ${trackingCode}.`,
    id: booking.id,
  });
}
