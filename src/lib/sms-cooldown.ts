import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { toFa } from "@/lib/fa";

/**
 * کول‌داون تدریجی ارسال پیامک (سیاست صاحب سایت — ۲۰۲۶-۱۱-۰۸):
 *
 *   بعد از ارسالِ اول  → حداقل ۱ دقیقه صبر تا ارسال بعدی
 *   بعد از ارسالِ دوم  → حداقل ۳ دقیقه
 *   بعد از ارسالِ سوم  → حداقل ۵ دقیقه
 *   بعد از ارسالِ چهارم → ۳۰ دقیقه قفل
 *
 * - کلید شمارش «هم IP و هم نشست مرورگر» است: تغییر IP به‌تنهایی (موبایل/وی‌پی‌ان)
 *   یا تعویض مرورگر/کوکی محدودیت را دور نمی‌زند؛ محدودترینِ دو کلید اعمال می‌شود.
 * - همهٔ مسیرهای پیامکِ کاربرمحور (ورود با کد، کد ثبت‌نام، تأیید شماره در
 *   تنظیمات حساب) از یک شمارندهٔ مشترک می‌خوانند — بمبر نمی‌تواند بین مسیرها بپرد.
 * - فقط ارسالِ واقعی (موفق یا dev-log) شمرده می‌شود؛ ارسال ناموفق (خطای API)
 *   هزینه‌ای نداشته پس شمرده نمی‌شود.
 * - ۳۰ دقیقه پس از آخرین ارسال، پیشرفت شمارنده آرام آرام صفر می‌شود (بازگشت به
 *   «ارسال اول»).
 * - حافظه درون‌فرایندی مثل abuse.ts است: تک‌نمونه‌ای، با ری‌استارت خالی می‌شود؛
 *   سقف‌های پایدارتر (هر شماره در DB) در خودِ مسیرها هستند و سر جایشان می‌مانند.
 * - این سیاست «جایگزین» شمارندهٔ قدیمی otpsend (۳ ارسال/۱۰ دقیقه → کپچا) شد؛
 *   کپچای کاوش انبوه شناسه‌ها، سقف روزانهٔ هر شماره و بنِ الگوی بمبر (۸ شمارهٔ
 *   یکتا در ۲۴ ساعت) تغییری نمی‌کنند.
 * - پیامک‌های سیستمی/مدیریتی (خوش‌آمدگویی، اطلاع‌رسانی برنامه و…) مشمول این
 *   کول‌داون نیستند — فرستندهٔ آن‌ها مدیر/زمان‌بند است نه بازدیدکنندهٔ ناشناس.
 */

/** صبر بعد از ارسال n-اُم (ایندکس ۰ = بعد از ارسال اول؛ سقف = ۳۰ دقیقه). */
const WAIT_MS = [60_000, 3 * 60_000, 5 * 60_000, 30 * 60_000] as const;
/** بعد از این مقدار سکوت، شمارنده از نو شروع می‌شود (برابر با بلندترین انتظار). */
const RESET_AFTER_MS = 30 * 60_000;

type State = { count: number; lastAt: number };

/** وضعیت مشترک تک‌نمونه‌ای — مثل abuse.ts روی globalThis تا HMR دوباره‌سازی نکند. */
const g = globalThis as typeof globalThis & { __smsCooldownStates?: Map<string, State> };
const states: Map<string, State> = (g.__smsCooldownStates ??= new Map());

let lastSweep = Date.now();
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, st] of states) if (now - st.lastAt >= 24 * 60 * 60_000) states.delete(k);
  if (states.size > 20_000) {
    const keys = [...states.keys()].slice(0, 5_000);
    for (const k of keys) states.delete(k);
  }
}

/** کلیدهای شمارش برای یک IP + نشست (نشست فقط وقتی کوکی شناسا داریم). */
export function smsCooldownKeys(ip: string, dev: SmsDevice): string[] {
  const keys = [`smsc:ip:${ip}`];
  if (dev.key) keys.push(`smsc:dev:${dev.key}`);
  return keys;
}

/**
 * وضعیت کول‌داون برای کلیدها: اگر هر کلیدی در پنجرهٔ انتظارش باشد، مسدود است
 * (طولانی‌ترین انتظار برمی‌گردد). now برای تست قابل تزریق است.
 */
export function smsCooldownStatus(
  keys: string[],
  now: number = Date.now()
): { blocked: boolean; retryAfterSec: number } {
  sweep(now);
  let blocked = false;
  let retry = 0;
  for (const key of keys) {
    const st = states.get(key);
    if (!st) continue;
    if (now - st.lastAt >= RESET_AFTER_MS) {
      states.delete(key); // سکوت بلندمدت — شمارندهٔ این کلید از نو
      continue;
    }
    if (st.count <= 0) continue;
    const wait = WAIT_MS[Math.min(st.count, WAIT_MS.length) - 1];
    const until = st.lastAt + wait;
    if (now < until) {
      blocked = true;
      retry = Math.max(retry, Math.ceil((until - now) / 1000));
    }
  }
  return { blocked, retryAfterSec: retry };
}

/** ثبت یک ارسال موفق برای همهٔ کلیدها (شمارندهٔ هر کلید جلو می‌رود). */
export function smsCooldownRecord(ip: string, dev: SmsDevice, now: number = Date.now()): void {
  sweep(now);
  for (const key of smsCooldownKeys(ip, dev)) {
    const st = states.get(key);
    if (!st || now - st.lastAt >= RESET_AFTER_MS) {
      states.set(key, { count: 1, lastAt: now });
      continue;
    }
    st.count += 1;
    st.lastAt = now;
  }
}

/** «حدود ۳ دقیقه» / «۴۵ ثانیه» — زمان باقی‌مانده به فارسی. */
function waitFa(sec: number): string {
  if (sec >= 60) return `حدود ${toFa(Math.ceil(sec / 60))} دقیقه`;
  return `${toFa(sec)} ثانیه`;
}

/* ── نشست مرورگر (کوکی) ── */

const SMS_DEV_COOKIE = "alenord_smsdev";
/** کوکی بازدیدکنندهٔ آمار — اگر از قبل باشد از همان استفاده می‌کنیم. */
const VID_COOKIE = "alenord_vid";
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{32}$/.test(v);

export interface SmsDevice {
  /** شناسهٔ نشست (کوکی موجود یا تازه‌ساخته) — null فقط در نبود crypto */
  key: string | null;
  /** اگر کوکی تازه ساخته شده، روی پاسخ ست می‌شود تا درخواست‌های بعدی شمرده شوند */
  newCookie: { name: string; value: string } | null;
}

/**
 * شناسهٔ نشست مرورگر برای کول‌داون: اول کوکی اختصاصی خودمان، بعد کوکی
 * بازدیدکنندهٔ آمار (alenord_vid) و در نبود هر دو، شناسهٔ تازه + کوکی جدید.
 */
export function smsDevice(req: NextRequest): SmsDevice {
  const own = req.cookies.get(SMS_DEV_COOKIE)?.value;
  if (isId(own)) return { key: own, newCookie: null };
  const vid = req.cookies.get(VID_COOKIE)?.value;
  if (isId(vid)) return { key: vid, newCookie: null };
  const id = randomUUID().replace(/-/g, "");
  return { key: id, newCookie: { name: SMS_DEV_COOKIE, value: id } };
}

/** ست‌کردن کوکی نشست روی پاسخ (فقط وقتی تازه ساخته شده باشد). */
export function withSmsDevice<T extends NextResponse>(res: T, dev: SmsDevice): T {
  if (dev.newCookie) {
    res.cookies.set(dev.newCookie.name, dev.newCookie.value, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      // سقف قانونی کوکی‌ها (۴۰۰ روز IETF 6265bis) — مثل کوکی بازدید آمار
      maxAge: 400 * 24 * 3600,
    });
  }
  return res;
}

/**
 * دروازهٔ کول‌داون — قبل از هر ارسال پیامکِ کاربرمحور صدا زده می‌شود.
 * پاسخ غیر-null یعنی «فعلاً مسدود» (۴۲۹ با زمان باقی‌ماندهٔ فارسی).
 */
export function smsCooldownGate(ip: string, dev: SmsDevice): NextResponse | null {
  const st = smsCooldownKeys(ip, dev);
  const status = smsCooldownStatus(st);
  if (!status.blocked) return null;
  return withSmsDevice(
    NextResponse.json(
      {
        ok: false,
        error: `ارسال پیامک جدید فعلاً محدود است — ${waitFa(status.retryAfterSec)} دیگر دوباره تلاش کنید.`,
        cooldown: true,
        retryAfterSec: status.retryAfterSec,
      },
      { status: 429 }
    ),
    dev
  );
}

/** فقط برای تست‌های درون‌فرایندی. */
export function __resetSmsCooldownForTests(): void {
  states.clear();
}
