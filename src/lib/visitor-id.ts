import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

/**
 * شناسهٔ بازدیدکننده — کوکی اول‌شخص «alenord_vid».
 *
 * مستقل از IP و مخصوص همان مرورگر است؛ برای شمارش بازدید سایت
 * (POST /api/track-visit) و برای «یک رأی برای هر بازدیدکننده» در بازخورد
 * مقاله‌ها استفاده می‌شود. عمر کوکی ۴۰۰ روز (سقف قانونی IETF 6265bis).
 */
export const VID_COOKIE = "alenord_vid";
export const VID_MAX_AGE = 400 * 24 * 3600;

/** شناسهٔ ۳۲ رقمی hex — همان قالب UUID بدون خط تیره. */
export const newVisitorId = () => randomUUID().replace(/-/g, "");

export const isVisitorId = (v: unknown): v is string =>
  typeof v === "string" && /^[a-f0-9]{32}$/.test(v);

/** ویژگی‌های مشترک کوکی اول‌شخص سایت. */
export const visitorCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

/**
 * شناسهٔ بازدیدکننده از روی کوکی — اگر نبود یا نامعتبر بود، تازه ساخته می‌شود
 * و `fresh` پرچم می‌خورد تا مسیر فراخوان کوکی را تازه کند.
 */
export function resolveVisitorId(req: NextRequest): { vid: string; fresh: boolean } {
  const current = req.cookies.get(VID_COOKIE)?.value;
  if (isVisitorId(current)) return { vid: current, fresh: false };
  return { vid: newVisitorId(), fresh: true };
}
