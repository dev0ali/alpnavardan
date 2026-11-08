import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { verifyVerifyCode } from "@/lib/verify";
import { isValidPhone, normalizeDigits } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/phone/confirm — {phone, code} → ثبت موبایل + تیک تأیید.
 * هر تغییر شماره با کد ۶ رقمی تازه تأیید می‌شود — برمی‌گرداند user تازه.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { phone?: string; code?: string } | null;
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const code = normalizeDigits(String(body?.code ?? "")).trim();
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, error: "شماره موبایل معتبر الزامی است." }, { status: 400 });
  }
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json({ ok: false, error: "کد ۶ رقمی را کامل وارد کنید." }, { status: 400 });
  }

  const result = await verifyVerifyCode("phone", phone, code);
  if (!result.ok) {
    if (result.reason === "too_many_attempts") {
      return NextResponse.json({ ok: false, error: "تعداد تلاش‌ها بیش از حد بود؛ کد تازه بگیرید." }, { status: 429 });
    }
    if (result.reason === "reused") {
      return NextResponse.json({ ok: false, error: "این کد همین حالا استفاده شد — کد تازه بگیرید." }, { status: 401 });
    }
    return NextResponse.json({ ok: false, error: "کد واردشده صحیح نیست یا منقضی شده است." }, { status: 401 });
  }

  const taken = await db.member.findFirst({ where: { phone }, select: { id: true } });
  if (taken && taken.id !== session.id) {
    return NextResponse.json({ ok: false, error: "این شماره به حساب دیگری تعلق دارد." }, { status: 409 });
  }

  const member = await db.member.update({
    where: { id: session.id },
    data: { phone, phoneVerified: true },
  });

  return NextResponse.json({
    ok: true,
    user: {
      id: member.id,
      fullName: member.fullName,
      firstName: member.firstName,
      lastName: member.lastName,
      bio: member.bio,
      isActive: member.isActive,
      email: member.email,
      phone: member.phone,
      role: member.role,
      avatar: member.avatar,
      hasPassword: member.passwordHash !== "",
      label: member.label,
      labelColor: member.labelColor,
      phoneVerified: member.phoneVerified,
      emailVerified: member.emailVerified,
      notifyNewProgram: member.notifyNewProgram,
      notifyNewProgramSms: member.notifyNewProgramSms,
      notifyReminder: member.notifyReminder,
    },
  });
}
