import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { consumeTotpStep, isValidTotpSecret, verifyTotp } from "@/lib/totp";
import { verifyPending2fa } from "@/lib/twofactor";
import { rateLimit } from "@/lib/rate-limit";
import { logAuthAttempt } from "@/lib/auth-log";
import { getClientIp } from "@/lib/client-ip";
import { isPanelRole } from "@/lib/roles";
import { addHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";
import { normalizeDigits, toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/2fa/verify — تکمیل مرحلهٔ دومِ ورود دو مرحله‌ای.
 *
 * {token, code}     → عامل اول رمز عبور بود؛ کد ۶ رقمی اپلیکیشن/پیامک می‌خواهد.
 * {token, password} → عامل اول کد یکبارمصرف بود؛ رمز عبور می‌خواهد.
 *
 * توکنِ نیمه‌وارد فقط بعد از تأیید عامل اول صادر شده (امضای HMAC، عمر ۵
 * دقیقه، گره به اثرانگشت رمز). اینجا فقط عامل دوم بررسی و در صورت درستی،
 * نشست واقعی صادر می‌شود.
 *
 * ضد brute-force: سقف ۱۰ تلاش/۵ دقیقه برای هر کاربر + شمارش خطای IP در
 * استخر بن ۳ ساعتهٔ ورود (همان سیاست مسیرهای دیگر).
 */

const FAIL_WINDOW_MS = 15 * 60_000;
const BAN_AFTER_FAILS = 20;
const BAN_WINDOW_MS = 10 * 60_000;
const BAN_DURATION_MS = 3 * 60 * 60_000;

function bad(error: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

function bannedResponse(retryAfterSec: number) {
  return NextResponse.json(
    {
      ok: false,
      error: `فعالیت مشکوک؛ دسترسی شما تا ${toFa(retryAfterSec)} ثانیهٔ دیگر محدود است.`,
      banned: true,
      retryAfterSec,
    },
    { status: 403 }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { token?: string; code?: string; password?: string }
    | null;
  const token = String(body?.token ?? "");
  const code = normalizeDigits(String(body?.code ?? "")).trim();
  const password = String(body?.password ?? "");

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";
  const ban = ipBanStatus(ip);
  if (ban.banned) return bannedResponse(ban.retryAfterSec);

  /* مرحلهٔ نخست: بازکردن توکن نیمه‌وارد — uid از توکن می‌آید، نه از بدنهٔ
   * درخواست (کلاینت نمی‌تواند ادعای کاربر دیگری کند). */
  const [body64] = token.split(".");
  let previewUid = "";
  try {
    const parsed = JSON.parse(Buffer.from(body64, "base64url").toString("utf8")) as { uid?: string };
    previewUid = String(parsed?.uid ?? "");
  } catch {
    /* امضا در گام بعد چک می‌شود */
  }

  const member = previewUid ? await db.member.findUnique({ where: { id: previewUid } }) : null;
  if (!member) return bad("درخواست نامعتبر است — از ابتدا وارد شوید.", 400);

  const v = verifyPending2fa(token, member);
  if (!v.ok) {
    await logAuthAttempt({
      event: "login-2fa",
      method: v.reason === "password_changed" ? "password" : "totp",
      username: member.phone || member.email,
      success: false,
      reason:
        v.reason === "password_changed"
          ? "رمز در میانهٔ ورود عوض شد — شروع دوباره لازم است"
          : v.reason === "expired"
            ? "مهلت تأیید عامل دوم (۵ دقیقه) گذشته بود"
            : "توکن نیمه‌وارد نامعتبر",
      ip,
      userAgent,
    });
    return bad(
      v.reason === "password_changed"
        ? "رمز عبور در میانهٔ ورود تغییر کرده است — از ابتدا وارد شوید."
        : v.reason === "expired"
          ? "مهلت تأیید (۵ دقیقه) گذشته است — از ابتدا وارد شوید."
          : "درخواست نامعتبر است — از ابتدا وارد شوید.",
      400
    );
  }
  if (member.isActive === false) {
    return bad("حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید.", 403);
  }

  const rl = rateLimit(`2faver:${member.id}`, 10, 5 * 60_000);
  if (!rl.ok) {
    return bad(`تلاش‌های زیاد؛ ${toFa(rl.retryAfterSec)} ثانیه دیگر دوباره تلاش کنید.`, 429);
  }

  const username = member.phone || member.email;
  const maybeBan = () => {
    if (countHits(`loginfail:${ip}`, BAN_WINDOW_MS) >= BAN_AFTER_FAILS) {
      banIp(ip, BAN_DURATION_MS);
      return bannedResponse(3 * 60 * 60);
    }
    return null;
  };

  /* ── عامل دوم: کد ۶ رقمی اپلیکیشن/پیامک ── */
  if (v.payload.needs === "totp") {
    if (!/^\d{6}$/.test(code)) return bad("کد ۶ رقمی را کامل وارد کنید.");
    if (!member.otpEnabled || !isValidTotpSecret(member.otpSecret)) {
      return bad("اپلیکیشن احراز هویت برای این حساب تنظیم نیست — از ابتدا وارد شوید.", 400);
    }
    const t = verifyTotp(member.otpSecret, code, { lastStep: member.otpLastStep });
    if (!t.ok) {
      addHit(`loginfail:${ip}`, FAIL_WINDOW_MS);
      await logAuthAttempt({ event: "login-2fa", method: "totp", username, success: false, reason: "کد اپلیکیشن مرحلهٔ دوم اشتباه", ip, userAgent });
      return bad("کد واردشده صحیح نیست یا منقضی شده است.", 401);
    }
    // مصرف اتمیک گام — درخواست موازی دیگر با همین کد رد می‌شود (۲-۱)
    if (!(await consumeTotpStep(member.id, t.step))) {
      await logAuthAttempt({ event: "login-2fa", method: "totp", username, success: false, reason: "گام TOTP هم‌زمان توسط درخواست دیگری مصرف شد", ip, userAgent });
      return bad("این کد همین حالا استفاده شد — از ابتدا وارد شوید.", 401);
    }
    await logAuthAttempt({
      event: "login-2fa",
      method: "totp",
      username,
      success: true,
      reason: isPanelRole(member.role) ? "ورود دومرحله‌ای کامل شد (رمز + کد اپلیکیشن — پنل)" : "ورود دومرحله‌ای کامل شد (رمز + کد اپلیکیشن)",
      ip,
      userAgent,
      role: member.role,
    });
    const res = NextResponse.json({ ok: true, user: publicUser(member), isPanel: isPanelRole(member.role) });
    res.cookies.set(await createSession(member, { ip, userAgent }));
    return res;
  }

  /* ── عامل دوم: رمز عبور ── */
  if (!password) return bad("رمز عبور را وارد کنید.");
  if (!member.passwordHash || !verifyPassword(password, member.passwordHash)) {
    addHit(`loginfail:${ip}`, FAIL_WINDOW_MS);
    addHit(`loginfail:acc:${username.toLowerCase()}`, FAIL_WINDOW_MS);
    await logAuthAttempt({ event: "login-2fa", method: "password", username, success: false, reason: "رمز عبور مرحلهٔ دوم اشتباه", ip, userAgent });
    const banned = maybeBan();
    if (banned) return banned;
    return bad("رمز عبور اشتباه است.", 401);
  }
  await logAuthAttempt({
    event: "login-2fa",
    method: "password",
    username,
    success: true,
    reason: isPanelRole(member.role) ? "ورود دومرحله‌ای کامل شد (کد یکبارمصرف + رمز — پنل)" : "ورود دومرحله‌ای کامل شد (کد یکبارمصرف + رمز)",
    ip,
    userAgent,
    role: member.role,
  });
  const res = NextResponse.json({ ok: true, user: publicUser(member), isPanel: isPanelRole(member.role) });
  res.cookies.set(await createSession(member, { ip, userAgent }));
  return res;
}

/** فرم عمومی کاربر برای پاسخ ورود (بدون داده‌های حساس) — هم‌شکل مسیرهای دیگر. */
function publicUser(member: {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  bio: string;
  isActive: boolean;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  passwordHash: string;
  label: string;
  labelColor: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  notifyNewProgram: boolean;
  notifyNewProgramSms: boolean;
  notifyReminder: boolean;
}) {
  return {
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
  };
}
