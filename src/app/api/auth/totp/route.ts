import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { consumeTotpStep, generateTotpSecret, isValidTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp";
import { rateLimit } from "@/lib/rate-limit";
import { logAuthAttempt } from "@/lib/auth-log";
import { getClientIp } from "@/lib/client-ip";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * کد یکبارمصرف آفلاین (TOTP) — تب «امنیت» پروفایل.
 *
 * GET  → وضعیت: phoneVerified / enabled / رمزِ در انتظار تأیید (pending).
 * POST {action:"setup"}    → رمز تازه + نشانی otpauth برای QR (نیازمند موبایلِ
 *                            تأییدشده با پیامک — خواستهٔ صاحب سایت: بار اول
 *                            حتماً احراز هویت پیامکی، اپلیکیشن فقط بعداً).
 * POST {action:"confirm"}  → تأیید کد تازه از اپلیکیشن → فعال.
 * POST {action:"disable"}  → غیرفعال‌سازی با کد معتبر همان اپلیکیشن/پیامک.
 * POST {action:"cancel"}   → انصراف از فعال‌سازی نیمه‌تمام.
 *
 * الگوریتم دقیقاً همان کد پیامکی ورود است (SHA1/۶رقم/۳۰ثانیه) — پیامکِ ورودِ
 * کاربرِ فعال‌شده هم همین کد را می‌فرستد؛ فرق فقط آفلاین بودن اپلیکیشن است.
 */

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return bad("ابتدا وارد حساب خود شوید.", 401);
  const member = await db.member.findUnique({ where: { id: session.id } });
  if (!member) return bad("حساب یافت نشد.", 404);

  const pending = !member.otpEnabled && isValidTotpSecret(member.otpSecret)
    ? await pendingPayload(member)
    : null;
  return NextResponse.json({
    ok: true,
    phoneVerified: member.phoneVerified,
    enabled: member.otpEnabled,
    enrolledAt: member.otpEnrolledAt?.toISOString() ?? null,
    pending,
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

  /* ── شروع فعال‌سازی — رمز تازه بساز و به انتظار تأیید بگذار ── */
  if (action === "setup") {
    // نکتهٔ امنیتی خواسته‌شده: بار اول حتماً تأیید پیامکی شماره در ثبت‌نام/
    // تنظیمات؛ فقط بعد از آن اپلیکیشن احراز هویت قابل استفاده است.
    if (!member.phoneVerified) {
      return bad("برای فعال‌سازی کد آفلاین، ابتدا شماره موبایل خود را با پیامک تأیید کنید (تب «تنظیمات»).", 403);
    }
    if (member.otpEnabled) {
      return bad("کد یکبارمصرف آفلاین از قبل برای حساب شما فعال است.", 409);
    }
    const secret = generateTotpSecret();
    await db.member.update({
      where: { id: member.id },
      data: { otpSecret: secret, otpEnabled: false, otpEnrolledAt: null, otpLastStep: 0 },
    });
    await logAuthAttempt({
      event: "totp-setup",
      method: "totp",
      username: member.phone || member.email,
      success: true,
      reason: "شروع فعال‌سازی کد آفلاین — در انتظار تأیید کد",
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") ?? "",
    });
    return NextResponse.json({ ok: true, ...(await pendingPayload({ ...member, otpSecret: secret })) });
  }

  /* ── انصراف از فعال‌سازی نیمه‌تمام ── */
  if (action === "cancel") {
    if (member.otpEnabled) return bad("فعال‌سازی نهایی شده — برای حذف از «غیرفعال‌سازی» استفاده کنید.", 409);
    await db.member.update({
      where: { id: member.id },
      data: { otpSecret: "", otpEnabled: false, otpEnrolledAt: null, otpLastStep: 0 },
    });
    return NextResponse.json({ ok: true, message: "فعال‌سازی نیمه‌تمام لغو شد." });
  }

  /* ── تأیید کد تازه → فعال ── */
  if (action === "confirm" || action === "disable") {
    const rl = rateLimit(`totp:${member.id}`, 10, 5 * 60_000);
    if (!rl.ok) {
      return bad(`تلاش‌های زیاد؛ ${toFa(rl.retryAfterSec)} ثانیه دیگر دوباره تلاش کنید.`, 429);
    }
    if (!/^\d{6}$/.test(code)) return bad("کد ۶ رقمی را کامل وارد کنید.");

    if (action === "confirm") {
      if (member.otpEnabled) return bad("کد آفلاین از قبل فعال است.", 409);
      if (!isValidTotpSecret(member.otpSecret)) return bad("فعال‌سازی‌ای در انتظار تأیید نیست — از «فعال‌سازی» شروع کنید.", 404);
      const v = verifyTotp(member.otpSecret, code, { lastStep: member.otpLastStep });
      if (!v.ok) {
        await logAuthAttempt({
          event: "totp-confirm",
          method: "totp",
          username: member.phone || member.email,
          success: false,
          reason: "کد تأیید اشتباه",
          ip: getClientIp(req),
          userAgent: req.headers.get("user-agent") ?? "",
        });
        return bad("کد واردشده صحیح نیست — کد تازهٔ اپلیکیشن را وارد کنید.", 401);
      }
      if (!(await consumeTotpStep(member.id, v.step))) {
        return bad("این کد همین حالا استفاده شد — کد تازهٔ اپلیکیشن را وارد کنید.", 401);
      }
      await db.member.update({
        where: { id: member.id },
        data: { otpEnabled: true, otpEnrolledAt: new Date() },
      });
      await logAuthAttempt({
        event: "totp-confirm",
        method: "totp",
        username: member.phone || member.email,
        success: true,
        reason: "کد یکبارمصرف آفلاین فعال شد",
        ip: getClientIp(req),
        userAgent: req.headers.get("user-agent") ?? "",
      });
      return NextResponse.json({ ok: true, message: "کد یکبارمصرف آفلاین برای حساب شما فعال شد." });
    }

    // disable — حذف با کد معتبر (اپلیکیشن یا همان کدِ پیامکی)
    if (!member.otpEnabled) return bad("کد آفلاین برای حساب شما فعال نیست.", 404);
    const v = verifyTotp(member.otpSecret, code, { lastStep: member.otpLastStep });
    if (!v.ok) {
      await logAuthAttempt({
        event: "totp-disable",
        method: "totp",
        username: member.phone || member.email,
        success: false,
        reason: "کد غیرفعال‌سازی اشتباه",
        ip: getClientIp(req),
        userAgent: req.headers.get("user-agent") ?? "",
      });
      return bad("کد واردشده صحیح نیست.", 401);
    }
    // آبشار: عامل دومِ ورود دومرحله‌ای همین اپلیکیشن است — با حذفش،
    // ورود دومرحله‌ای هم باید خاموش شود تا مسیر رمز بی‌عاملِ دوم نماند
    if (!(await consumeTotpStep(member.id, v.step))) {
      return bad("این کد همین حالا استفاده شد — کد تازهٔ اپلیکیشن را وارد کنید.", 401);
    }
    const cascade2fa = member.twoFactorEnabled;
    await db.member.update({
      where: { id: member.id },
      data: {
        otpSecret: "",
        otpEnabled: false,
        otpEnrolledAt: null,
        ...(cascade2fa ? { twoFactorEnabled: false, twoFactorAt: null } : {}),
      },
    });
    await logAuthAttempt({
      event: "totp-disable",
      method: "totp",
      username: member.phone || member.email,
      success: true,
      reason: cascade2fa ? "کد یکبارمصرف آفلاین غیرفعال شد (ورود دو مرحله‌ای هم خاموش شد)" : "کد یکبارمصرف آفلاین غیرفعال شد",
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") ?? "",
    });
    return NextResponse.json({
      ok: true,
      message: cascade2fa
        ? "کد یکبارمصرف آفلاین غیرفعال شد — ورود دو مرحله‌ای هم (به‌دلیل وابستگی به اپلیکیشن) خاموش شد."
        : "کد یکبارمصرف آفلاین غیرفعال شد.",
    });
  }

  return bad("عملیات نامعتبر است.");
}

/** رمز در انتظار تأیید + نشانی otpauth برای ساخت QR سمت کلاینت. */
async function pendingPayload(member: { otpSecret: string; phone: string; email: string }) {
  const settings = await getSettings().catch(() => null);
  const issuer = (settings?.clubName || "").trim() || "آلپ نوردان";
  const account = member.phone || member.email || "member";
  return {
    secret: member.otpSecret,
    otpauth: otpauthUri(member.otpSecret, account, issuer),
    issuer,
    account,
  };
}
