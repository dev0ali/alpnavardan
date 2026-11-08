import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isPanelRole } from "@/lib/roles";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { upsertMemberIp } from "@/lib/member-ip";
import { ownReferrerDomains, EXCLUDED_MEMBER_PATHS } from "@/lib/visit-filters";
import { createHash, randomUUID } from "node:crypto";
import { isVisitBot, parseVisitBotName, parseVisitBrowser, parseVisitDevice, parseVisitReferrer } from "@/lib/visit-agent";

export const dynamic = "force-dynamic";

/**
 * POST /api/track-visit — ثبت یک بازدید صفحه (آمار بازدید سایت، نسخهٔ ۴).
 *
 * کلاینت فقط «مسیر» و «نام میزبان referrer» را می‌فرستد؛ بقیه سمت سرور:
 *  - کاربر واردشده از نشست cg_session خوانده می‌شود.
 *  - بازدیدکنندهٔ یکتا با کوکی first-party «alenord_vid» (httpOnly، ۴۰۰ روز)
 *    شناسایی می‌شود — مستقل از IP.
 *  - نشست با کوکی «alenord_sid» — پنجرهٔ ۳۰ دقیقه‌ای لغزنده: هر بازدید
 *    عمر کوکی را دوباره به ۳۰ دقیقه تمدید می‌کند؛ بعد از ۳۰ دقیقه
 *    غیرفعالی نشست بعدی شناسهٔ تازه می‌گیرد.
 *  - سیاست IP (نسخهٔ ۴ — تصمیم صاحب سایت): IP در PageVisit ذخیره نمی‌شود.
 *    فقط برای «اعضای واردشده و غیرربات» در جدول جداگانهٔ MemberIpLog با
 *    نگهداری ۹۰ روزه upsert می‌شود؛ شکست نوشتن IP، ثبت بازدید را خراب
 *    نمی‌کند. IP مهمان/ربات فقط گذرا برای محدودساز نرخ است.
 *  - مدیران (admin/editor) از این پس اصلاً ثبت نمی‌شوند — نه ردیف PageVisit
 *    و نه IP در MemberIpLog (سیاست ۲۰۲۶-۱۱-۰۵: آمار = بازدیدکنندهٔ واقعی).
 *  - ربات‌ها (از روی User-Agent) با isBot=true ثبت می‌شوند تا در پنل جدا
 *    دیده شوند؛ نام ربات (Googlebot/Bingbot/…) هم در botName ذخیره می‌شود.
 *    به ربات‌ها کوکی داده نمی‌شود — شناسهٔ پایدارشان هش UA است.
 *  - دستگاه/مرورگر در همین لحظه تحلیل و فقط برچسبش ذخیره می‌شود؛ خودِ
 *    User-Agent خام هرگز در دیتابیس نوشته نمی‌شود.
 *
 * مسیرهای مستثنا از آمار بازدید سایت (خواستهٔ صاحب سایت):
 *  - پنل‌های مدیریت (cgpanel/admin)
 *  - صفحات مخصوص کاربر واردشده: notifications / profile / favorites
 * محدودساز نرخ: ۱۲۰ درخواست در دقیقه برای هر IP (سرریز = بی‌صدا رد می‌شود).
 */

/** نام کوکی‌ها — اول‌شخص، بدون وابستگی به IP. */
const VID_COOKIE = "alenord_vid";
const SID_COOKIE = "alenord_sid";
/** عمر شناسهٔ بازدیدکننده — سقف قانونی کوکی‌ها (۴۰۰ روز IETF 6265bis). */
const VID_MAX_AGE = 400 * 24 * 3600;
/** پنجرهٔ نشست — ۳۰ دقیقه غیرفعالی. */
const SESSION_WINDOW = 30 * 60;

/** شناسهٔ ۳۲ رقمی hex — همان قالب UUID بدون خط تیره. */
const newId = () => randomUUID().replace(/-/g, "");
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{32}$/.test(v);

/** مسیر مستثنا از آمار؟ — پنل‌ها و صفحات مخصوص کاربر واردشده. */
function isExcludedPath(path: string): boolean {
  if (path === "cgpanel" || path.startsWith("cgpanel/") || path === "admin" || path.startsWith("admin/")) {
    return true;
  }
  return EXCLUDED_MEMBER_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { path?: string; ref?: string } | null;
  // مسیر نرمال — بدون اسلش ابتدا/انتها؛ مسیر api/خارجی ثبت نمی‌شود
  const path = String(body?.path ?? "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .slice(0, 300);
  if (path.startsWith("api/") || path.split("/").length > 6) {
    return NextResponse.json({ ok: false, error: "invalid-path" }, { status: 400 });
  }
  // پنل مدیریت و صفحات مخصوص کاربر — در آمار بازدید صفحات سایت ثبت نمی‌شوند
  if (isExcludedPath(path)) {
    return NextResponse.json({ ok: true, skipped: "admin-panel" });
  }

  // IP فقط گذرا: محدودساز نرخ + (برای اعضا) لاگ MemberIpLog
  const ip = getClientIp(req);
  const rl = rateLimit(`visit:${ip}`, 120, 60_000);
  if (!rl.ok) return NextResponse.json({ ok: true, throttled: true });

  const ua = req.headers.get("user-agent") ?? "";
  const bot = isVisitBot(ua);
  const device = parseVisitDevice(ua);
  const browser = parseVisitBrowser(ua);

  // شناسهٔ بازدیدکننده و نشست — از کوکی؛ نبود/نامعتبر = تازه
  let vid = req.cookies.get(VID_COOKIE)?.value;
  let sid = req.cookies.get(SID_COOKIE)?.value;
  let freshVid = false;
  let freshSid = false;

  if (bot) {
    // ربات‌ها کوکی نمی‌گیرند — شناسهٔ پایدار پشت‌صحنه: هش User-Agent
    vid = `bot:${createHash("sha256").update(ua).digest("hex").slice(0, 24)}`;
    sid = vid;
  } else {
    if (!isId(vid)) {
      vid = newId();
      freshVid = true;
    }
    if (!isId(sid)) {
      sid = newId();
      freshSid = true;
    }
  }

  // منبع ورود — فقط hostname از کلاینت می‌رسد؛ داخل/خارج دسته‌بندی می‌شود.
  // دامنه‌های خودی صریح (پیش‌نمایش/localhost/env) هم «internal» می‌شوند تا
  // پشت پروکسی دامنهٔ عمومی گم نشود.
  const referrer = parseVisitReferrer(
    String(body?.ref ?? "").slice(0, 200),
    req.nextUrl.origin,
    ownReferrerDomains()
  );

  const user = await getSessionUser(req).catch(() => null);

  // مدیران از آمار بازدید سایت خارج‌اند — نه ردیف PageVisit و نه IP (سیاست ۲۰۲۶-۱۱-۰۵).
  // نقش از دیتابیس خوانده می‌شود (getSessionUser) تا تغییر سطح دسترسی بی‌درنگ اثر کند.
  if (user && isPanelRole(user.role)) {
    return NextResponse.json({ ok: true, skipped: "admin-user" });
  }

  const now = new Date();
  try {
    await db.pageVisit.create({
      data: {
        path,
        visitorId: vid,
        sessionId: sid,
        userId: user?.id ?? "",
        actor: user?.fullName?.trim() ? user.fullName.trim().slice(0, 80) : "مهمان",
        isBot: bot,
        device,
        browser,
        referrer,
        botName: bot ? parseVisitBotName(ua) : "",
      },
    });
  } catch (e) {
    console.error("[track-visit]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  // سیاست IP نسخهٔ ۴ — فقط عضو واردشدهٔ غیرربات؛ شکستش ثبت بازدید را
  // خراب نمی‌کند (upsertMemberIp خودش try/catch است)
  if (user && !bot && ip && ip !== "unknown") {
    void upsertMemberIp(user.id, ip.slice(0, 45), device, browser, now);
  }

  const res = NextResponse.json({ ok: true });
  if (!bot) {
    const common = {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    } as const;
    if (freshVid) {
      res.cookies.set(VID_COOKIE, vid, { ...common, maxAge: VID_MAX_AGE });
    }
    // نشست لغزنده — هر بازدیدِ درون ۳۰ دقیقه، پنجره را تمدید می‌کند
    res.cookies.set(SID_COOKIE, sid, { ...common, maxAge: SESSION_WINDOW });
  }
  return res;
}
