import { NextRequest, NextResponse } from "next/server";
import { findMemberByIdentifier, sessionCookieFor } from "@/lib/auth";
import { normalizeDigits } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/otp — ورود با کد یک‌بارمصرف نمایشی (دمو — کد ۱۲۳۴ سمت کلاینت
 * بررسی می‌شود). حساب‌های رمزدار باید با رمز عبور وارد شوند.
 * {identifier: phone|email} → نشست یا خطای راهنما.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { identifier?: string } | null;
  const identifier = normalizeDigits(String(body?.identifier ?? "")).trim();
  if (!identifier) {
    return NextResponse.json({ ok: false, error: "شماره موبایل یا ایمیل الزامی است." }, { status: 400 });
  }

  const member = await findMemberByIdentifier(identifier);
  if (!member) {
    return NextResponse.json(
      { ok: false, error: "حسابی با این شماره/ایمیل یافت نشد — ابتدا ثبت‌نام کنید." },
      { status: 404 }
    );
  }
  if (member.passwordHash) {
    return NextResponse.json(
      { ok: false, error: "این حساب با رمز عبور محافظت می‌شود — از ورود با رمز عبور استفاده کنید." },
      { status: 403 }
    );
  }

  const user = {
    id: member.id,
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    role: member.role,
    avatar: member.avatar,
    hasPassword: false,
    label: member.label,
    labelColor: member.labelColor,
  };
  const res = NextResponse.json({ ok: true, user, isPanel: isPanelRole(member.role) });
  res.cookies.set(sessionCookieFor(member));
  return res;
}
