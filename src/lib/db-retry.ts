import { logger, safeErr } from "@/lib/logger";
import { bump } from "@/lib/metrics";

/**
 * تلاش مجدد خودکار برای خطاهای گذرای قفل SQLite — SQLITE_BUSY / database is
 * locked / P2024 (تایم‌اوت گرفتن اتصال از pool). busy_timeout پیش‌فرض
 * Prisma (۵ ثانیه) بیشترِ موارد را حل می‌کند؛ این لایه برای فشارهای
 * لحظه‌ای (مثل پایان ثانیه با ده‌ها ثبت‌نام هم‌زمان) شبکهٔ ایمنی است.
 *
 * فقط خطاهای «گذرا» دوباره تلاش می‌شوند؛ خطای منطقی (ظرفیت، اعتبارسنجی…)
 * بلافاصله برمی‌گردد تا دوباره‌کاری بی‌معنی نشود.
 */

const log = logger("db-retry");

export function isTransientDbError(e: unknown): boolean {
  if (!(e instanceof Error)) return false;
  const msg = `${e.name}: ${e.message}`.toLowerCase();
  if (msg.includes("database is locked") || msg.includes("sqlite_busy") || msg.includes("sqlite_locked")) return true;
  // Prisma P2024: Timed out fetching a new connection / connection closed
  const code = (e as { code?: string }).code;
  if (code === "P2024" || code === "P1001" || code === "P1002") return true;
  return false;
}

export async function withBusyRetry<T>(fn: () => Promise<T>, tries = 3, baseDelayMs = 150): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      return await fn();
    } catch (e) {
      if (!isTransientDbError(e) || attempt === tries) throw e;
      lastError = e;
      bump("dbBusyRetries");
      const delay = baseDelayMs * attempt; // 150ms، 300ms، …
      log.warn("busy-retry", { attempt, delayMs: delay, err: safeErr(e) });
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}
