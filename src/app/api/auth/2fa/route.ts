import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { consumeTotpStep, isValidTotpSecret, verifyTotp } from "@/lib/totp";
import { rateLimit } from "@/lib/rate-limit";
import { logAuthAttempt } from "@/lib/auth-log";
import { getClientIp } from "@/lib/client-ip";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * تنظیمات «ورود دو مرحله‌ای» — تب «امنیت» پروفایل.
 *
 * GET  → وضعیت: enabled / hasPassword / hasTotp (پیش‌نیازها برای UI).
 * POST {action:"enable",  code} → فعال‌سازی — نیازمند رمز عبور + کد آفلاین
 *      اپلیکیشنِ فعال + کد ۶ رقمی درست (اپلیکیشن یا همان کدِ پیامکی — یکی‌اند).
 * POST {action:"disable", code} → غیرفعال‌سازی با کد ۶ رقمی درست.
 *
 * چرا کد می‌خواهیم؟ تغییر سیاست ورود کاری حساس است — نشست ربوده‌شده نباید
 * بتواند بی‌سروصدا قفل دومرحله‌ای را باز کند (یا بی‌اجازه قفل بگذارد).
 */

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return bad("ابتدا وارد حساب خود شوید.", 401);
  const member = await db.member.findUnique({ where: { id: session.id } });
  if (!member) return bad("حساب یافت نشد.", 404);
  return NextResponse.json({
    ok: true,
    enabled: member.twoFactorEnabled,
    enabledAt: member.twoFactorAt?.toISOString() ?? null,
    hasPassword: member.passwordHash !== "",
    hasTotp: member.otpEnabled && isValidTotpSecret(member.otpSecret),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return bad("ابتدا وارد حساب خود شوید.", 401);

  const body = (await req.json().catch(() => null)) as { action?: string; code?: string } | null;
  const action = String(body?.action ?? "");
  const code = String(body?.code ?? "").trim();

  const member = await db.member.findUnique({ where: { id: session.id } });
  if (!member) return bad("حساب یافت نشد.", 404);

  const rl = rateLimit(`2fa:${member.id}`, 10, 5 * 60_000);
  if (!rl.ok) {
    return bad(`تلاش‌های زیاد؛ ${toFa(rl.retryAfterSec)} ثانیه دیگر دوباره تلاش کنید.`, 429);
  }
  if (!/^\d{6}$/.test(code)) return bad("کد ۶ رقمی را کامل وارد کنید.");

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";
  const username = member.phone || member.email;

  /* ── فعال‌سازی ── */
  if (action === "enable") {
    // خواستهٔ صاحب سایت: بدون رمز عبور، ورود دو مرحله‌ای ممکن نیست
    if (!member.passwordHash) {
      return bad("برای فعال‌سازی ورود دو مرحله‌ای، ابتدا رمز عبور تعیین کنید (بخش «تغییر رمز عبور» همین تب).", 403);
    }
    // عامل دومِ مسیر رمز، کد اپلیکیشن است (بدون پیامک) — پس اپلیکیشن هم لازم است
    if (!member.otpEnabled || !isValidTotpSecret(member.otpSecret)) {
      return bad("برای فعال‌سازی ورود دو مرحله‌ای، ابتدا «کد یکبارمصرف آفلاین (اپلیکیشن)» را فعال کنید.", 403);
    }
    if (member.twoFactorEnabled) return bad("ورود دو مرحله‌ای از قبل فعال است.", 409);

    const v = verifyTotp(member.otpSecret, code, { lastStep: member.otpLastStep });
    if (!v.ok) {
      await logAuthAttempt({ event: "2fa-enable", method: "totp", username, success: false, reason: "کد تأیید فعال‌سازی اشتباه", ip, userAgent });
      return bad("کد واردشده صحیح نیست — کد تازهٔ اپلیکیشن را وارد کنید.", 401);
    }
    if (!(await consumeTotpStep(member.id, v.step))) {
      return bad("این کد همین حالا استفاده شد — کد تازهٔ اپلیکیشن را وارد کنید.", 401);
    }
    await db.member.update({
      where: { id: member.id },
      data: { twoFactorEnabled: true, twoFactorAt: new Date() },
    });
    await logAuthAttempt({ event: "2fa-enable", method: "totp", username, success: true, reason: "ورود دو مرحله‌ای فعال شد", ip, userAgent });
    return NextResponse.json({ ok: true, message: "ورود دو مرحله‌ای فعال شد — از این به بعد هر دو مسیر ورود، دو عامل می‌خواهند." });
  }

  /* ── غیرفعال‌سازی ── */
  if (action === "disable") {
    if (!member.twoFactorEnabled) return bad("ورود دو مرحله‌ای برای حساب شما فعال نیست.", 404);
    const v = verifyTotp(member.otpSecret, code, { lastStep: member.otpLastStep });
    if (!v.ok) {
      await logAuthAttempt({ event: "2fa-disable", method: "totp", username, success: false, reason: "کد غیرفعال‌سازی اشتباه", ip, userAgent });
      return bad("کد واردشده صحیح نیست.", 401);
    }
    if (!(await consumeTotpStep(member.id, v.step))) {
      return bad("این کد همین حالا استفاده شد — کد تازهٔ اپلیکیشن را وارد کنید.", 401);
    }
    await db.member.update({
      where: { id: member.id },
      data: { twoFactorEnabled: false, twoFactorAt: null },
    });
    await logAuthAttempt({ event: "2fa-disable", method: "totp", username, success: true, reason: "ورود دو مرحله‌ای غیرفعال شد", ip, userAgent });
    return NextResponse.json({ ok: true, message: "ورود دو مرحله‌ای غیرفعال شد." });
  }

  return bad("عملیات نامعتبر است.");
}
