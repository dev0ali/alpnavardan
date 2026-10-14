import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findMemberByIdentifier, hashPassword, joinFullName, MIN_PASSWORD_LEN, sessionCookieFor, splitFullName } from "@/lib/auth";
import { defaultDocsFor } from "@/lib/user-docs";
import { isValidEmail, isValidPhone, normalizeDigits, toFa } from "@/lib/fa";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register — ثبت‌نام واقعی از مودال ورود/ثبت‌نام سایت.
 * {name, identifier: phone|email, email?, password} → حساب role=member + نشست.
 * ضد اسپم ساخت حساب: سقف ۱۰ ثبت‌نام در ساعت برای هر IP.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { name?: string; identifier?: string; email?: string; password?: string }
    | null;

  const fullName = String(body?.name ?? "").trim();
  const rawId = normalizeDigits(String(body?.identifier ?? "")).trim();
  const email = String(body?.email ?? "").trim();
  const password = String(body?.password ?? "");

  const rl = rateLimit(`register:${getClientIp(req)}`, 10, 60 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: `ثبت‌نام‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.` },
      { status: 429 }
    );
  }

  const isPhone = isValidPhone(rawId);
  const isEmail = isValidEmail(rawId);
  const finalEmail = isEmail ? rawId : email;

  if (fullName.length < 3) {
    return NextResponse.json({ ok: false, error: "نام و نام خانوادگی را کامل وارد کنید." }, { status: 400 });
  }
  if (!isPhone && !isEmail) {
    return NextResponse.json(
      { ok: false, error: "شماره موبایل (۰۹xxxxxxxxx) یا ایمیل معتبر وارد کنید." },
      { status: 400 }
    );
  }
  if (isPhone && finalEmail && !isValidEmail(finalEmail)) {
    return NextResponse.json({ ok: false, error: "ایمیل واردشده معتبر نیست." }, { status: 400 });
  }
  if (password.length < MIN_PASSWORD_LEN) {
    return NextResponse.json({ ok: false, error: `رمز عبور باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.` }, { status: 400 });
  }

  const existing = await findMemberByIdentifier(rawId);
  if (!existing && finalEmail) {
    const byEmail = await db.member.findFirst({ where: { email: finalEmail } });
    if (byEmail) return NextResponse.json(
      { ok: false, error: "با این ایمیل قبلاً حساب ساخته شده است — وارد شوید." },
      { status: 409 }
    );
  }
  if (existing) {
    return NextResponse.json(
      { ok: false, error: "با این شماره/ایمیل قبلاً حساب ساخته شده است — وارد شوید." },
      { status: 409 }
    );
  }

  const { firstName, lastName } = splitFullName(fullName);

  const member = await db.member.create({
    data: {
      fullName: lastName ? joinFullName(firstName, lastName) : fullName,
      firstName,
      lastName,
      bio: "",
      isActive: true,
      nationalId: "",
      birthLabel: "",
      phone: isPhone ? rawId : "",
      email: finalEmail,
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      role: "member",
      passwordHash: hashPassword(password),
      docsJson: await defaultDocsFor(),
    },
  });

  const user = {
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
    hasPassword: true,
    label: member.label,
    labelColor: member.labelColor,
    phoneVerified: member.phoneVerified,
    emailVerified: member.emailVerified,
    notifyNewProgram: member.notifyNewProgram,
      notifyNewProgramSms: member.notifyNewProgramSms,
    notifyReminder: member.notifyReminder,
  };
  const res = NextResponse.json({ ok: true, user });
  res.cookies.set(sessionCookieFor(member));
  return res;
}
