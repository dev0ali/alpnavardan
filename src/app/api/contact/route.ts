import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isValidEmail, normalizeDigits } from "@/lib/fa";
import { getClientIp } from "@/lib/client-ip";
import { verifyCaptcha } from "@/lib/captcha";
import { addHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";

export const dynamic = "force-dynamic";

const SUBJECTS = ["ثبت‌نام برنامه", "پشتیبانی عضویت", "همکاری", "سایر"];

/** سقف ارسال پیام از هر IP در یک ساعت */
const RATE_WINDOW_MS = 60 * 60_000;
const RATE_LIMIT = 10;
/** پس از این تعداد تلاش ناموفق، IP یک ساعت بن می‌شود */
const BAN_AT = 20;

type CaptchaInput = { token?: string; answer?: string };

function needCaptcha(error: string) {
  return NextResponse.json(
    { ok: false, error, captchaRequired: true },
    { status: 429 }
  );
}

/**
 * POST /api/contact — contact form.
 * کپچای تصویری از ابتدا **الزامی** است (بدون استثنا) و محدودیت نرخ روی IP
 * هم اعمال می‌شود تا صندوق پیام اسپم نشود.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | {
        name?: string;
        email?: string;
        phone?: string;
        subject?: string;
        message?: string;
        captcha?: CaptchaInput;
      }
    | null;

  const ip = getClientIp(req);
  const ban = ipBanStatus(ip);
  if (ban.banned) {
    return NextResponse.json(
      {
        ok: false,
        error: `فعالیت مشکوک؛ دسترسی شما تا ${ban.retryAfterSec} ثانیهٔ دیگر محدود است.`,
        banned: true,
      },
      { status: 403 }
    );
  }

  // ── دروازهٔ کپچا — همیشه لازم است ──
  const c = body?.captcha;
  if (!c?.token || !c?.answer) {
    addHit(`contact:${ip}`, RATE_WINDOW_MS);
    return needCaptcha("برای ارسال پیام، کد امنیتی تصویری را وارد کنید.");
  }
  const verdict = verifyCaptcha(c.token, c.answer);
  if (!verdict.ok) {
    // پاسخ غلط هم «تلاش» شمرده می‌شود تا حدس‌وگمان روی کپچا ممکن نباشد
    addHit(`contact:${ip}`, RATE_WINDOW_MS);
    if (countHits(`contact:${ip}`, RATE_WINDOW_MS) >= BAN_AT) {
      banIp(ip, RATE_WINDOW_MS);
      return NextResponse.json(
        { ok: false, error: "فعالیت مشکوک؛ دسترسی شما یک ساعت محدود شد.", banned: true },
        { status: 403 }
      );
    }
    return needCaptcha(
      verdict.reason === "expired"
        ? "کد امنیتی منقضی شده است؛ کد تازه بگیرید."
        : "پاسخ کد امنیتی درست نیست؛ کد تازه بگیرید."
    );
  }

  // ── محدودیت نرخ — سقف ساعتی ارسال ──
  const sent = addHit(`contact-sent:${ip}`, RATE_WINDOW_MS);
  if (sent > RATE_LIMIT) {
    return NextResponse.json(
      {
        ok: false,
        error: "تعداد پیام‌های ارسالی از این دستگاه بیش از حد مجاز است؛ لطفاً کمی بعد دوباره تلاش کنید.",
      },
      { status: 429 }
    );
  }

  const name = String(body?.name ?? "").trim();
  const email = String(body?.email ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const subject = String(body?.subject ?? "").trim();
  const message = String(body?.message ?? "").trim();

  if (!name || !isValidEmail(email) || message.length < 10) {
    return NextResponse.json(
      { ok: false, error: "نام، ایمیل معتبر و پیام (حداقل ۱۰ نویسه) الزامی است." },
      { status: 400 }
    );
  }
  const safeSubject = SUBJECTS.includes(subject) ? subject : SUBJECTS[0];
  const row = await db.contactMessage.create({
    data: { name, email, phone, subject: safeSubject, message },
  });
  return NextResponse.json({ ok: true, message: "پیام شما با موفقیت ارسال شد.", id: row.id });
}
