import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getClientIp } from "@/lib/client-ip";
import { sendGate } from "@/lib/send-gate";
import { issueVerifyCode, VerifyError, VERIFY_TTL_SEC } from "@/lib/verify";
import { sendMail } from "@/lib/messaging";
import { renderSecurityMessage } from "@/lib/notify-dispatch";
import { isValidEmail, normalizeDigits, toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/email/request — {email, captcha?} → کد ۶ رقمی ایمیلی (۱۰ دقیقه).
 * نشست معتبر الزامی است. ایمیل نباید متعلق به حساب دیگری باشد (بدون حساسیت به حروف).
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as
    | { email?: string; captcha?: { token?: string; answer?: string } }
    | null;
  const email = normalizeDigits(String(body?.email ?? "")).trim().toLowerCase();
  if (!email || !isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "ایمیل معتبر وارد کنید." }, { status: 400 });
  }

  const ip = getClientIp(req);
  const gate = sendGate({ bucket: "mailsend", windowMs: 60 * 60_000, ip, captcha: body?.captcha });
  if (gate) return gate;

  const clash = await db.member.findMany({ select: { id: true, email: true } });
  if (clash.some((m) => m.id !== session.id && m.email.trim().toLowerCase() === email)) {
    return NextResponse.json({ ok: false, error: "این ایمیل به حساب دیگری تعلق دارد." }, { status: 409 });
  }

  const dayCount = await db.verifyChallenge.count({
    where: { kind: "email", targetKey: email, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } },
  });
  if (dayCount >= 10) {
    return NextResponse.json(
      { ok: false, error: "سقف روزانهٔ ارسال کد برای این ایمیل تمام شده است." },
      { status: 429 }
    );
  }

  let issued;
  try {
    issued = await issueVerifyCode("email", email);
  } catch (e) {
    if (e instanceof VerifyError) {
      return NextResponse.json(
        {
          ok: false,
          error:
            e.code === "cooldown"
              ? `کد قبلاً ارسال شده؛ ${toFa(e.retryAfterSec)} ثانیه دیگر تلاش کنید.`
              : "تعداد درخواست‌ها زیاد است؛ بعداً تلاش کنید.",
        },
        { status: 429 }
      );
    }
    return NextResponse.json({ ok: false, error: "خطای سرور؛ دوباره تلاش کنید." }, { status: 500 });
  }

  // قالب ایمیل از باکس «نوع ارسال پیام‌ها» + قالب HTML ایمیل (تنظیمات)
  const tpl = await renderSecurityMessage("email-verify", issued.code, "۱۰", 6);
  const result = await sendMail({
    to: email,
    subject: tpl.title,
    text: tpl.body,
    html: tpl.html,
    section: "تایید ایمیل",
  });
  if (result.ok) {
    return NextResponse.json({ ok: true, expiresInSec: VERIFY_TTL_SEC });
  }
  if (result.skipped && process.env.NODE_ENV !== "production") {
    console.log(`[verify] DEV-ONLY email code for ${email}: ${issued.code}`);
    return NextResponse.json({ ok: true, expiresInSec: VERIFY_TTL_SEC });
  }
  return NextResponse.json({ ok: false, error: result.message }, { status: 503 });
}
