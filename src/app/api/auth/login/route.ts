import { NextRequest, NextResponse } from "next/server";
import { ensureAdminUser, findMemberByIdentifier, sessionCookieFor, verifyPassword } from "@/lib/auth";
import { normalizeDigits } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";
import { getClientIp } from "@/lib/client-ip";
import { addHit, banIp, countHits, ipBanStatus } from "@/lib/abuse";
import { verifyCaptcha } from "@/lib/captcha";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/login — ورود با رمز عبور از صفحه ورود/ثبت‌نام سایت.
 * {identifier: email|phone, password, captcha?} → کوکی نشست + اطلاعات کاربر.
 *
 * ضد سوءاستفاده (یادداشت امنیتی ۲):
 * - شمارش خطا به‌ازای IP در پنجرهٔ ۱۵ دقیقه‌ای: از خطای ۳ به بعد فقط با
 *   کپچای معتبر؛ شمارش خطا به‌ازای هر حساب هم هست (حملهٔ توزیع‌شده به یک حساب).
 * - رفتار تهاجمی (۲۰ خطا در ۱۰ دقیقه از یک IP) → بن ۳ ساعتهٔ IP.
 * - حساب مدیر اصلی (arminkooh@alpnavardan.ir) در اولین فراخوانی ساخته می‌شود.
 */

const FAIL_WINDOW_MS = 15 * 60_000;
const CAPTCHA_AFTER_FAILS = 3;
const ACCOUNT_CAPTCHA_AFTER = 10;
const BAN_AFTER_FAILS = 20;
const BAN_WINDOW_MS = 10 * 60_000;
const BAN_DURATION_MS = 3 * 60 * 60_000;

type CaptchaInput = { token?: string; answer?: string };

function bannedResponse(retryAfterSec: number) {
  return NextResponse.json(
    {
      ok: false,
      error: `فعالیت مشکوک؛ دسترسی شما تا ${retryAfterSec} ثانیهٔ دیگر محدود است.`,
      banned: true,
      retryAfterSec,
    },
    { status: 403 }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { identifier?: string; password?: string; captcha?: CaptchaInput }
    | null;

  const identifier = String(body?.identifier ?? "").trim();
  const password = String(body?.password ?? "");
  if (!identifier || !password) {
    return NextResponse.json(
      { ok: false, error: "ایمیل/شماره موبایل و رمز عبور الزامی است." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const ban = ipBanStatus(ip);
  if (ban.banned) return bannedResponse(ban.retryAfterSec);

  const normalized = normalizeDigits(identifier).trim();
  const accKey = `loginfail:acc:${normalized.toLowerCase()}`;
  const fails = countHits(`loginfail:${ip}`, FAIL_WINDOW_MS);
  const accFails = countHits(accKey, FAIL_WINDOW_MS);
  if (fails >= CAPTCHA_AFTER_FAILS || accFails >= ACCOUNT_CAPTCHA_AFTER) {
    const c = body?.captcha;
    if (!c?.token || !c?.answer || !verifyCaptcha(c.token, c.answer).ok) {
      // رد شدن پشت دروازهٔ کپچا هم «تلاش» شمرده می‌شود (اسکریپتِ بدون کپچا می‌سوزد)
      // و رفتار تهاجمیِ خالص هم به بن ۳ ساعته می‌رسد
      addHit(`loginfail:${ip}`, FAIL_WINDOW_MS);
      if (countHits(`loginfail:${ip}`, BAN_WINDOW_MS) >= BAN_AFTER_FAILS) {
        banIp(ip, BAN_DURATION_MS);
        return bannedResponse(3 * 60 * 60);
      }
      return NextResponse.json(
        { ok: false, error: "برای ادامه، کد امنیتی تصویری را وارد کنید.", captchaRequired: true },
        { status: 429 }
      );
    }
  }

  await ensureAdminUser();

  const member = await findMemberByIdentifier(normalized);
  // حساب موجود ولی بدون رمز — پیام روشن به‌جای «رمز اشتباه» گمراه‌کننده
  if (member && !member.passwordHash) {
    return NextResponse.json(
      {
        ok: false,
        error: "این حساب رمز عبور ندارد؛ از ورود با «کد یکبارمصرف» استفاده کنید.",
        noPassword: true,
      },
      { status: 401 }
    );
  }
  if (!member || !verifyPassword(password, member.passwordHash)) {
    const n = addHit(`loginfail:${ip}`, FAIL_WINDOW_MS);
    addHit(accKey, FAIL_WINDOW_MS);
    if (countHits(`loginfail:${ip}`, BAN_WINDOW_MS) >= BAN_AFTER_FAILS) {
      banIp(ip, BAN_DURATION_MS);
      return bannedResponse(3 * 60 * 60);
    }
    return NextResponse.json(
      {
        ok: false,
        error: "ایمیل/شماره موبایل یا رمز عبور اشتباه است.",
        ...(n >= CAPTCHA_AFTER_FAILS ? { captchaRequired: true } : {}),
      },
      { status: 401 }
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
    hasPassword: true,
    label: member.label,
    labelColor: member.labelColor,
    phoneVerified: member.phoneVerified,
    emailVerified: member.emailVerified,
    notifyNewProgram: member.notifyNewProgram,
      notifyNewProgramSms: member.notifyNewProgramSms,
    notifyReminder: member.notifyReminder,
  };
  const res = NextResponse.json({ ok: true, user, isPanel: isPanelRole(member.role) });
  res.cookies.set(sessionCookieFor(member));
  return res;
}
