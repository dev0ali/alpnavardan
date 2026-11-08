import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { verifyVerifyCode } from "@/lib/verify";
import { isValidEmail, normalizeDigits } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/email/confirm — {email, code} → ثبت ایمیل تازه + تیک تأیید.
 * ایمیل همیشه قابل تغییر است، ولی هر بار با کد تازه تأیید می‌شود.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { email?: string; code?: string } | null;
  const email = normalizeDigits(String(body?.email ?? "")).trim().toLowerCase();
  const code = normalizeDigits(String(body?.code ?? "")).trim();
  if (!email || !isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "ایمیل معتبر وارد کنید." }, { status: 400 });
  }
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json({ ok: false, error: "کد ۶ رقمی را کامل وارد کنید." }, { status: 400 });
  }

  const result = await verifyVerifyCode("email", email, code);
  if (!result.ok) {
    if (result.reason === "too_many_attempts") {
      return NextResponse.json({ ok: false, error: "تعداد تلاش‌ها بیش از حد بود؛ کد تازه بگیرید." }, { status: 429 });
    }
    if (result.reason === "reused") {
      return NextResponse.json({ ok: false, error: "این کد همین حالا استفاده شد — کد تازه بگیرید." }, { status: 401 });
    }
    return NextResponse.json({ ok: false, error: "کد واردشده صحیح نیست یا منقضی شده است." }, { status: 401 });
  }

  const clash = await db.member.findMany({ select: { id: true, email: true } });
  if (clash.some((m) => m.id !== session.id && m.email.trim().toLowerCase() === email)) {
    return NextResponse.json({ ok: false, error: "این ایمیل به حساب دیگری تعلق دارد." }, { status: 409 });
  }

  const member = await db.member.update({
    where: { id: session.id },
    data: { email, emailVerified: true },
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
