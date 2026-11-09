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

/** کلید ذخیره‌سازی — برای هر مقاله یک کلید مستقل (کوکی + sessionStorage). */
export const feedbackKey = (slug: string) => `alp_fb_${encodeURIComponent(slug)}`;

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
export function readStoredFeedback(slug: string): FeedbackValue | null {
  const key = feedbackKey(slug);
  return toValue(readSession(key)) ?? toValue(readCookie(key));
}

/** ذخیرهٔ رأی در sessionStorage و کوکی (یک سال) — با رفرش پاک نمی‌شود. */
export function storeFeedback(slug: string, value: FeedbackValue): void {
  const key = feedbackKey(slug);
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
