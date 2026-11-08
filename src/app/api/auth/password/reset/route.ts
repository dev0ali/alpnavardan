import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  findMemberByIdentifier,
  hashPassword,
  createSession,
  MIN_PASSWORD_LEN,
} from "@/lib/auth";
import { revokeAllSessions } from "@/lib/sessions";
import { getClientIp } from "@/lib/client-ip";
import { addHit, ipBanStatus } from "@/lib/abuse";
import { verifyResetCode } from "@/lib/password-reset";
import { isPanelRole } from "@/lib/roles";
import { isValidEmail, normalizeDigits, toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/password/reset — {email, code, newPassword} → تعیین رمز + ورود خودکار.
 * - کد ۸ رقمی با سقف ۵ تلاش و عمر ۱۵ دقیقه (تک‌مصرف)؛ پس از آن باید کد تازه گرفت.
 * - کد غلط = خطای ورود ناموفق برای IP (به استخر بن ۳ ساعته می‌ریزد).
 * - موفق = هش رمز جدید + کوکی نشست (ورود خودکار، مثل ثبت‌نام).
 * - استثنا: اگر ورود دو مرحله‌ای فعال باشد، نشست صادر نمی‌شود (ایمیلِ بازیابی
 *   نباید بتواند عامل دوم را دور بزند) — کاربر با رمز جدید از صفحهٔ ورود
 *   می‌آید و کد اپلیکیشن هم ازش پرسیده می‌شود.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { email?: string; code?: string; newPassword?: string }
    | null;
  const email = normalizeDigits(String(body?.email ?? "")).trim().toLowerCase();
  const code = normalizeDigits(String(body?.code ?? "")).trim();
  const newPassword = String(body?.newPassword ?? "");

  if (!email || !isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "ایمیل معتبر وارد کنید." }, { status: 400 });
  }
  if (!/^\d{8}$/.test(code)) {
    return NextResponse.json({ ok: false, error: "کد ۸ رقمی را کامل وارد کنید." }, { status: 400 });
  }
  if (newPassword.length < MIN_PASSWORD_LEN) {
    return NextResponse.json(
      { ok: false, error: `رمز عبور جدید باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.` },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";
  const ban = ipBanStatus(ip);
  if (ban.banned) {
    return NextResponse.json(
      {
        ok: false,
        error: `فعالیت مشکوک؛ دسترسی شما تا ${ban.retryAfterSec} ثانیهٔ دیگر محدود است.`,
        banned: true,
        retryAfterSec: ban.retryAfterSec,
      },
      { status: 403 }
    );
  }

  const result = await verifyResetCode(email, code);
  if (!result.ok) {
    if (result.reason === "too_many_attempts") {
      return NextResponse.json(
        { ok: false, error: "تعداد تلاش‌ها بیش از حد بود؛ کد تازه بگیرید." },
        { status: 429 }
      );
    }
    if (result.reason === "reused") {
      return NextResponse.json({ ok: false, error: "این کد همین حالا استفاده شد — کد تازه بگیرید." }, { status: 401 });
    }
    // کد غلط/منقضی — مثل ورود ناموفق شمرده می‌شود (ضد brute-force)
    addHit(`loginfail:${ip}`, 15 * 60_000);
    return NextResponse.json(
      { ok: false, error: "کد واردشده صحیح نیست یا منقضی شده است." },
      { status: 401 }
    );
  }

  const member = await findMemberByIdentifier(email);
  if (!member || member.isActive === false) {
    return NextResponse.json({ ok: false, error: "حساب یافت نشد." }, { status: 404 });
  }

  const updated = await db.member.update({
    where: { id: member.id },
    data: { passwordHash: hashPassword(newPassword) },
  });

  // با بازنشانی رمز از ایمیل بازیابی، همهٔ دستگاه‌های قبلی ابطال می‌شوند
  await revokeAllSessions(member.id);

  const user = {
    id: updated.id,
    fullName: updated.fullName,
    firstName: updated.firstName,
    lastName: updated.lastName,
    bio: updated.bio,
    isActive: updated.isActive,
    email: updated.email,
    phone: updated.phone,
    role: updated.role,
    avatar: updated.avatar,
    hasPassword: true,
    label: updated.label,
    labelColor: updated.labelColor,
    phoneVerified: updated.phoneVerified,
    emailVerified: updated.emailVerified,
    notifyNewProgram: updated.notifyNewProgram,
      notifyNewProgramSms: updated.notifyNewProgramSms,
    notifyReminder: updated.notifyReminder,
  };
  const res = NextResponse.json({ ok: true, user, isPanel: isPanelRole(updated.role), loggedIn: !updated.twoFactorEnabled });
  // با بازیابی ایمیلی، همهٔ دستگاه‌های قبلی ابطال شده‌اند؛ نشست تازه فقط برای
  // حساب‌های بدون ورود دومرحله‌ای (وگرنه عامل دوم دور زده می‌شد)
  if (!updated.twoFactorEnabled) {
    res.cookies.set(await createSession(updated, { ip, userAgent }));
  }
  return res;
}
