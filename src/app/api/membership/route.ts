import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isValidNationalId, isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";

export const dynamic = "force-dynamic";

const PLANS = ["عادی", "ویژه", "خانوادگی"];

/** POST /api/membership — club membership application. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const fullName = String(body?.fullName ?? "").trim();
  const nationalId = normalizeDigits(String(body?.nationalId ?? "")).trim();
  const birthLabel = String(body?.birthLabel ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const email = String(body?.email ?? "").trim();
  const plan = String(body?.plan ?? "").trim();
  const city = String(body?.city ?? "").trim();
  const experience = String(body?.experience ?? "").trim();

  if (!fullName || !isValidNationalId(nationalId) || !isValidPhone(phone)) {
    return NextResponse.json(
      { error: "نام، کد ملی ۱۰ رقمی و شماره موبایل معتبر الزامی است." },
      { status: 400 }
    );
  }
  if (!PLANS.includes(plan)) {
    return NextResponse.json({ error: "طرح عضویت را انتخاب کنید." }, { status: 400 });
  }
  if (email && !isValidEmail(email)) {
    return NextResponse.json({ error: "ایمیل واردشده معتبر نیست." }, { status: 400 });
  }

  const trackingCode = String(Math.floor(1000 + Math.random() * 9000));
  const member = await db.member.create({
    data: { fullName, nationalId, birthLabel, phone, email, plan, city, experience, trackingCode },
  });

  return NextResponse.json({
    ok: true,
    trackingCode,
    message: `ثبت‌نام شما با موفقیت انجام شد؛ کد پیگیری: ${trackingCode}.`,
    id: member.id,
  });
}
