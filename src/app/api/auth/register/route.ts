import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findMemberByIdentifier, hashPassword, joinFullName, MIN_PASSWORD_LEN, createSession, splitFullName } from "@/lib/auth";
import { verifyVerifyCode } from "@/lib/verify";
import { defaultDocsFor } from "@/lib/user-docs";
import { isValidEmail, isValidPhone, normalizeDigits, toFa } from "@/lib/fa";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { logAuthAttempt } from "@/lib/auth-log";
import { sendWelcomeNotification } from "@/lib/notify-dispatch";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register — ثبت‌نام واقعی از مودال ورود/ثبت‌نام سایت.
 * {name, identifier: phone|email, email?, password, code?} → حساب role=member + نشست.
 *
 * نکتهٔ امنیتی (خواستهٔ صاحب سایت): ثبت‌نام با «شماره موبایل» فقط با تأیید
 * پیامکی همان شماره کامل می‌شود — کد ۶ رقمی از /api/auth/register/code.
 * حساب تازه با phoneVerified=true ساخته می‌شود تا همیشه اولین احراز هویت
 * از مجرای پیامک گذشته باشد؛ اپلیکیشن احراز هویت (کد آفلاین) فقط بعداً از
 * تب «امنیت» قابل فعال‌سازی است. ثبت‌نام با ایمیل مثل قبل بدون کد است.
 * ضد اسپم ساخت حساب: سقف ۱۰ ثبت‌نام در ساعت برای هر IP.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { name?: string; identifier?: string; email?: string; password?: string; code?: string }
    | null;

  const fullName = String(body?.name ?? "").trim();
  const rawId = normalizeDigits(String(body?.identifier ?? "")).trim();
  const email = String(body?.email ?? "").trim();
  const password = String(body?.password ?? "");
  const code = normalizeDigits(String(body?.code ?? "")).trim();

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";
  const rl = rateLimit(`register:${ip}`, 10, 60 * 60_000);
  if (!rl.ok) {
    await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "سقف ثبت‌نام هر IP پر شد", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: `ثبت‌نام‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.` },
      { status: 429 }
    );
  }

  const isPhone = isValidPhone(rawId);
  const isEmail = isValidEmail(rawId);
  const finalEmail = isEmail ? rawId : email;

  if (fullName.length < 3) {
    await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "نام و نام خانوادگی ناقص بود", ip, userAgent });
    return NextResponse.json({ ok: false, error: "نام و نام خانوادگی را کامل وارد کنید." }, { status: 400 });
  }
  if (!isPhone && !isEmail) {
    await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "شناسه (موبایل/ایمیل) نامعتبر بود", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: "شماره موبایل (۰۹xxxxxxxxx) یا ایمیل معتبر وارد کنید." },
      { status: 400 }
    );
  }
  if (isPhone && finalEmail && !isValidEmail(finalEmail)) {
    await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "ایمیل تکمیلی نامعتبر بود", ip, userAgent });
    return NextResponse.json({ ok: false, error: "ایمیل واردشده معتبر نیست." }, { status: 400 });
  }
  if (password.length < MIN_PASSWORD_LEN) {
    await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "رمز عبور کوتاه بود", ip, userAgent });
    return NextResponse.json({ ok: false, error: `رمز عبور باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.` }, { status: 400 });
  }

  const existing = await findMemberByIdentifier(rawId);
  if (!existing && finalEmail) {
    const byEmail = await db.member.findFirst({ where: { email: finalEmail } });
    if (byEmail) {
      await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "ایمیل قبلاً ثبت شده بود", ip, userAgent });
      return NextResponse.json(
        { ok: false, error: "با این ایمیل قبلاً حساب ساخته شده است — وارد شوید." },
        { status: 409 }
      );
    }
  }
  if (existing) {
    await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: "شماره/ایمیل قبلاً ثبت شده بود", ip, userAgent });
    return NextResponse.json(
      { ok: false, error: "با این شماره/ایمیل قبلاً حساب ساخته شده است — وارد شوید." },
      { status: 409 }
    );
  }

  /* تأیید پیامکی اجباری مالکیت شماره — پیش از ساخت حساب (نکتهٔ امنیتی) */
  if (isPhone) {
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { ok: false, error: "کد ۶ رقمی پیامک‌شده به شماره موبایل شما را وارد کنید." },
        { status: 400 }
      );
    }
    const v = await verifyVerifyCode("phone", rawId, code);
    if (!v.ok) {
      await logAuthAttempt({ event: "register", method: "password", username: rawId, success: false, reason: v.reason === "reused" ? "کد تأیید هم‌زمان استفاده شد" : "کد تأیید پیامکی نامعتبر بود", ip, userAgent });
      return NextResponse.json(
        { ok: false, error: v.reason === "reused" ? "این کد همین حالا استفاده شد — کد تازه بگیرید." : "کد واردشده صحیح نیست یا منقضی شده است — کد تازه بگیرید." },
        { status: 401 }
      );
    }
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
      phoneVerified: isPhone, // مالکیت شماره با پیامک تأیید شده است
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
  // پیام خوش‌آمدگویی در صندوق اعلانات تازه‌وارد — خطای داخلی خودش بلعیده می‌شود
  await sendWelcomeNotification(member.id, member.fullName);
  await logAuthAttempt({
    event: "register",
    method: "password",
    username: rawId,
    success: true,
    reason: isPhone ? "ثبت‌نام موفق با تأیید پیامکی شماره + ورود خودکار" : "ثبت‌نام موفق و ورود خودکار",
    ip,
    userAgent,
    role: member.role,
  });
  const res = NextResponse.json({ ok: true, user });
  res.cookies.set(await createSession(member, { ip, userAgent }));
  return res;
}
