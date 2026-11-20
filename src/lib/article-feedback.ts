"use client";

/**
 * یادآوری بازخورد مقاله در مرورگر.
 *
 * انتخاب کاربر («مفید بود / نبود») هم در sessionStorage و هم در کوکی نگه‌داری
 * می‌شود تا با رفرش صفحه پاک نشود — دقیقاً مثل رفتار «علاقه‌مندی‌ها» که بدون
 * ورود به حساب کاربری هم کار می‌کند. شمارش واقعی رأی‌ها سمت سرور و بر پایهٔ
 * شناسهٔ بازدیدکننده انجام می‌شود (POST /api/articles/[slug]/feedback).
 */

export type FeedbackValue = 1 | -1;

/**
 * پیشوند کلید ذخیره‌سازی — هر نوع محتوا کلید مستقل دارد تا رأی مقاله و گزارش
 * با اسلاگ یکسان روی هم نیفتند (کوکی + sessionStorage).
 */
export const FEEDBACK_PREFIX = {
  article: "alp_fb_",
  report: "alp_rfb_",
} as const;

export type FeedbackKind = keyof typeof FEEDBACK_PREFIX;

/** کلید ذخیره‌سازی — برای هر محتوا یک کلید مستقل (کوکی + sessionStorage). */
export const feedbackKey = (slug: string, prefix: string = FEEDBACK_PREFIX.article) =>
  `${prefix}${encodeURIComponent(slug)}`;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

function readSession(name: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(name);
  } catch {
    return null; // حالت مرورگر خصوصی / کوکی‌های مسدود
  }
}

const toValue = (raw: string | null): FeedbackValue | null => {
  if (raw === "1") return 1;
  if (raw === "-1") return -1;
  return null;
};

/** رأی ذخیره‌شدهٔ این مرورگر — sessionStorage اول، بعد کوکی. */
export function readStoredFeedback(
  slug: string,
  prefix: string = FEEDBACK_PREFIX.article
): FeedbackValue | null {
  const key = feedbackKey(slug, prefix);
  return toValue(readSession(key)) ?? toValue(readCookie(key));
}

/** ذخیرهٔ رأی در sessionStorage و کوکی (یک سال) — با رفرش پاک نمی‌شود. */
export function storeFeedback(
  slug: string,
  value: FeedbackValue,
  prefix: string = FEEDBACK_PREFIX.article
): void {
  const key = feedbackKey(slug, prefix);
  const raw = String(value);
  try {
    window.sessionStorage.setItem(key, raw);
  } catch {
    /* مرورگر اجازهٔ ذخیره در sessionStorage نداد — کوکی کافی است */
  }
  try {
    document.cookie = `${key}=${raw}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* کوکی مسدود است — بازخورد همان بار ثبت می‌شود */
  }
}
