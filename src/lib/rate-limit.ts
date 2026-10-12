/**
 * محدودساز نرخ درون-حافظه‌ای (پنجرهٔ ثابت) — برای استقرار تک‌نمونه‌ای کافی است.
 * کلید باید شامل منبع محدودشده باشد (مثلاً شماره موبایل)؛ مقادیر هرگز لاگ نمی‌شوند.
 * پس از ری‌استارت سرور سطل‌ها خالی می‌شوند (رفتار قابل‌قبول برای دفاع اولیه).
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

/** پاک‌سازی دوره‌ای سطل‌های منقضی — از رشد بی‌حد حافظه جلوگیری می‌کند. */
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

export interface RateLimitResult {
  ok: boolean;
  /** ثانیه تا باز شدن پنجرهٔ بعدی (فقط وقتی ok=false) */
  retryAfterSec: number;
  remaining: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0, remaining: limit - 1 };
  }
  if (b.count >= limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
      remaining: 0,
    };
  }
  b.count += 1;
  return { ok: true, retryAfterSec: 0, remaining: limit - b.count };
}

/** فقط برای تست‌ها — خالی‌کردن همهٔ سطل‌ها (هیچ‌گاه در کد محصول صدا زده نشود). */
export function __resetRateLimitsForTests(): void {
  buckets.clear();
}
