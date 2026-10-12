import { NextRequest, NextResponse } from "next/server";
import { findMemberByIdentifier, sessionCookieFor } from "@/lib/auth";
import { issueOtp, verifyOtp, OtpError } from "@/lib/otp";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeDigits, isValidEmail } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/otp — ورود واقعی با کد یک‌بارمصرف (دو مرحله‌ای، سمت سرور).
 *
 * امنیتی (رفع حفرهٔ قبلی): نسخهٔ قدیمی هیچ کدی را سمت سرور بررسی نمی‌کرد (کد
 * نمایشی ۱۲۳۴ سمت کلاینت بود) و همین endpoint بلافاصله نشست صادر می‌کرد؛ یعنی
 * تصاحب هر حساب بدون رمز با یک درخواست. اکنون:
 * - مرحلهٔ ۱ (درخواست): {identifier} → چالش ۶ رقمی با HMAC هش و عمر ۵ دقیقه
 *   ساخته می‌شود؛ تحویل فقط از مجرای پیامک (SMS_WEBHOOK_URL) یا — فقط در حالت
 *   توسعه — لاگ سرور. کد و نشست هرگز در پاسخ HTTP برنمی‌گردند.
 * - مرحلهٔ ۲ (تأیید): {identifier, code} → پس از تطبیق هش، نشست صادر می‌شود.
 * - محدودیت نرخ: ۵ درخواست/۱۰ دقیقه، ۶۰ ثانیه فاصلهٔ ارسال مجدد، ۵ تلاش برای
 *   هر کد و ۱۰ فراخوانی تأیید/۵ دقیقه برای هر شناسه.
 * حساب‌های رمزدار باید با رمز عبور وارد شوند (این endpoint نشست آن‌ها نمی‌دهد).
 */

const validIdentifier = (v: string) => /^09\d{9}$/.test(v) || isValidEmail(v);

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { identifier?: string; code?: string }
    | null;
  const identifier = normalizeDigits(String(body?.identifier ?? "")).trim();
  const code = normalizeDigits(String(body?.code ?? "")).trim();

  if (!identifier || !validIdentifier(identifier)) {
    return NextResponse.json(
      { ok: false, error: "شماره موبایل (۰۹xxxxxxxxx) یا ایمیل معتبر الزامی است." },
      { status: 400 }
    );
  }

  /* ── مرحلهٔ ۲ — تأیید کد و صدور نشست ── */
  if (code) {
    const rl = rateLimit(`otpver:${identifier}`, 10, 5 * 60_000);
    if (!rl.ok) {
      return NextResponse.json(
        { ok: false, error: `تلاش‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.` },
        { status: 429 }
      );
    }
    let result;
    try {
      result = await verifyOtp(identifier, code);
    } catch {
      return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
    }
    if (!result.ok) {
      if (result.reason === "too_many_attempts") {
        return NextResponse.json(
          { ok: false, error: "تعداد تلاش‌ها بیش از حد مجاز بود؛ کد جدید بگیرید." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { ok: false, error: "کد واردشده صحیح نیست یا منقضی شده است." },
        { status: 401 }
      );
    }

    const member = await findMemberByIdentifier(identifier);
    if (!member || member.passwordHash) {
      return NextResponse.json(
        { ok: false, error: "ورود با کد برای این حساب ممکن نیست — از رمز عبور استفاده کنید." },
        { status: 403 }
      );
    }
    if (member.isActive === false) {
      return NextResponse.json(
        { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
        { status: 403 }
      );
    }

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
      hasPassword: false,
      label: member.label,
      labelColor: member.labelColor,
    };
    const res = NextResponse.json({ ok: true, user, isPanel: isPanelRole(member.role) });
    res.cookies.set(sessionCookieFor(member));
    return res;
  }

  /* ── مرحلهٔ ۱ — درخواست کد ── */
  const member = await findMemberByIdentifier(identifier);
  if (!member) {
    return NextResponse.json(
      { ok: false, error: "حسابی با این شماره/ایمیل یافت نشد — ابتدا ثبت‌نام کنید." },
      { status: 404 }
    );
  }
  if (member.isActive === false) {
    return NextResponse.json(
      { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
      { status: 403 }
    );
  }
  if (member.passwordHash) {
    return NextResponse.json(
      { ok: false, error: "این حساب با رمز عبور محافظت می‌شود — از ورود با رمز عبور استفاده کنید." },
      { status: 403 }
    );
  }

  const rl = rateLimit(`otpreq:${identifier}`, 5, 10 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: `درخواست‌های زیاد؛ ${rl.retryAfterSec} ثانیه دیگر تلاش کنید.` },
      { status: 429 }
    );
  }

  let issued;
  try {
    issued = await issueOtp(identifier);
  } catch (e) {
    if (e instanceof OtpError) {
      if (e.code === "cooldown") {
        return NextResponse.json(
          { ok: false, error: `کد قبلاً ارسال شده؛ ${e.retryAfterSec} ثانیه دیگر برای ارسال مجدد تلاش کنید.` },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { ok: false, error: "تعداد درخواست‌های کد بیش از حد مجاز است؛ بعداً تلاش کنید." },
        { status: 429 }
      );
    }
    return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
  }

  const delivered = await deliverOtp(member, issued.code);
  if (delivered === "none") {
    return NextResponse.json(
      { ok: false, error: "سرویس پیامک تنظیم نشده است — از ورود با رمز عبور استفاده کنید یا با گروه تماس بگیرید." },
      { status: 503 }
    );
  }
  return NextResponse.json({ ok: true, delivered, expiresInSec: issued.expiresInSec });
}

type Delivery = "sms" | "dev-log" | "none";

/**
 * تحویل کد فقط از مجرای خارج از HTTP:
 * - SMS_WEBHOOK_URL تنظیم شده → POST {to, message} (با Bearer اختیاری SMS_API_KEY).
 * - در حالت توسعه بدون سرویس پیامک → کد فقط در لاگ سرور نوشته می‌شود تا بتوان
 *   جریان را تست کرد؛ در production بدون سرویس پیامک → "none" (OTP غیرفعال).
 */
async function deliverOtp(member: { phone: string; email: string }, code: string): Promise<Delivery> {
  const webhook = process.env.SMS_WEBHOOK_URL?.trim();
  if (webhook) {
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      const apiKey = process.env.SMS_API_KEY?.trim();
      if (apiKey) headers.authorization = `Bearer ${apiKey}`;
      await fetch(webhook, {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: member.phone || member.email,
          message: `کد ورود آلپ نوردان: ${code}\nاعتبار: ۵ دقیقه`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      return "sms";
    } catch {
      return "none"; // ارسال ناموفق — کد در هیچ پاسخی افشا نمی‌شود
    }
  }
  if (process.env.NODE_ENV !== "production") {
    console.log(`[otp] DEV-ONLY login code for ${member.phone || member.email}: ${code}`);
    return "dev-log";
  }
  return "none";
}
