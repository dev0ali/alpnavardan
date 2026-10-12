/**
 * دفاع درون-حافظه‌ای ضد سوءاستفاده (تک‌نمونه‌ای): بن موقت IP + شمارندهٔ
 * پنجرهٔ لغزان. سیاست‌های عددی (آستانه/بازه) در خودِ routeها تعریف می‌شوند؛
 * اینجا فقط سازوکار عمومی است. مثل rate-limit: پس از ری‌استارت حافظه خالی
 * می‌شود. خودِ IP هرگز لاگ نمی‌شود (فقط هش کوتاه برای دیباگ).
 */

type Stamp = number;

const bans = new Map<string, number>(); // ip -> untilMs
const hits = new Map<string, Stamp[]>(); // key -> timestamps
const uniqueSets = new Map<string, Map<string, number>>(); // key -> member -> lastSeenMs
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, until] of bans) if (until <= now) bans.delete(k);
  for (const [k, arr] of hits) {
    const kept = arr.filter((t) => now - t < 24 * 60 * 60 * 1000);
    if (kept.length === 0) hits.delete(k);
    else hits.set(k, kept);
  }
  for (const [k, set] of uniqueSets) {
    for (const [m, t] of set) if (now - t >= 24 * 60 * 60 * 1000) set.delete(m);
    if (set.size === 0) uniqueSets.delete(k);
  }
  // سقف اضطراری علیه رشد بی‌حد
  if (hits.size > 20_000) {
    const keys = [...hits.keys()].slice(0, 5_000);
    for (const k of keys) hits.delete(k);
  }
}

/** آیا این IP هم‌اکنون بن است؟ (ثانیهٔ باقی‌مانده را هم می‌دهد) */
export function ipBanStatus(ip: string): { banned: boolean; retryAfterSec: number } {
  const now = Date.now();
  sweep(now);
  const until = bans.get(ip) ?? 0;
  if (until <= now) return { banned: false, retryAfterSec: 0 };
  return { banned: true, retryAfterSec: Math.max(1, Math.ceil((until - now) / 1000)) };
}

/** بن IP برای مدت مشخص (میلی‌ثانیه). */
export function banIp(ip: string, durationMs: number): void {
  sweep(Date.now());
  bans.set(ip, Date.now() + durationMs);
}

/** ثبت یک رخداد برای کلید و برگرداندن تعداد رخدادهای داخل پنجره (شامل همین). */
export function addHit(key: string, windowMs: number): number {
  const now = Date.now();
  sweep(now);
  const arr = hits.get(key) ?? [];
  const kept = arr.filter((t) => now - t < windowMs);
  kept.push(now);
  hits.set(key, kept);
  return kept.length;
}

/** شمارش رخدادهای داخل پنجره بدون ثبت جدید (برای تصمیم کپچا/بن). */
export function countHits(key: string, windowMs: number): number {
  const now = Date.now();
  sweep(now);
  const arr = hits.get(key) ?? [];
  const kept = arr.filter((t) => now - t < windowMs);
  if (kept.length !== arr.length) hits.set(key, kept);
  return kept.length;
}

/**
 * ثبت شناسهٔ یکتا (مثل شماره موبایل) برای یک کلید در پنجره — برمی‌گرداند تعداد
 * شناسه‌های یکتا در پنجره. سلاح اصلی ضد SMS-bomber (مهاجم برای قربانی‌های
 * مختلف کد می‌گیرد، نه فقط تکرار روی یک شماره).
 */
export function addUniqueHit(key: string, member: string, windowMs: number): number {
  const now = Date.now();
  sweep(now);
  let set = uniqueSets.get(key);
  if (!set) {
    set = new Map();
    uniqueSets.set(key, set);
  }
  set.set(member, now);
  let live = 0;
  for (const t of set.values()) if (now - t < windowMs) live += 1;
  return live;
}

/** فقط برای تست‌ها. */
export function __resetAbuseForTests(): void {
  bans.clear();
  hits.clear();
  uniqueSets.clear();
}
