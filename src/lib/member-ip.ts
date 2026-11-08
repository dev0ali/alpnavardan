import { db } from "@/lib/db";

/**
 * member-ip — نگهداری لاگ IP اعضای واردشده (سیاست حریم خصوصی نسخهٔ ۴).
 *
 *  - IP فقط برای اعضای واردشده (نه مهمان، نه ربات) در MemberIpLog ذخیره
 *    می‌شود؛ کلید یکتا (userId, ip, device, browser) یعنی upsert و بدون
 *    رشد خطی — فقط firstSeenAt/lastSeenAt/hits به‌روز می‌شوند.
 *  - نگهداری: IP_RETENTION_DAYS (پیش‌فرض ۹۰ روز) — job روزانه ردیف‌های با
 *    lastSeenAt قدیمی‌تر را حذف می‌کند (همان الگوی زمان‌بند بکاپ: تیک
 *    دوره‌ای + ثبت آخرین اجرا در Setting برای idempotency).
 *  - شکست نوشتن/حذف IP هرگز نباید ثبت بازدید یا مسیر اصلی را خراب کند —
 *    همهٔ عملیات‌ها try/catch و فقط لاگ کنسول‌اند.
 */

/** مدت نگهداری IP اعضا — روز؛ با env «ALP_IP_RETENTION_DAYS» قابل تنظیم. */
export const IP_RETENTION_DAYS = (() => {
  const n = Number(process.env.ALP_IP_RETENTION_DAYS);
  return Number.isFinite(n) && n >= 1 ? Math.min(3650, Math.round(n)) : 90;
})();

/** کلید Setting برای آخرین اجرای پاک‌سازی — idempotency و دیده‌شدن وضعیت. */
const PURGE_SETTING_KEY = "memberIpPurge.lastRunAt";

/** آپدیت/درج لاگ IP یک عضو — fail-safe (هرگز throw نمی‌کند). */
export async function upsertMemberIp(
  userId: string,
  ip: string,
  device: string,
  browser: string,
  at: Date = new Date()
): Promise<void> {
  try {
    await db.memberIpLog.upsert({
      where: { userId_ip_device_browser: { userId, ip, device, browser } },
      create: { userId, ip, device, browser, firstSeenAt: at, lastSeenAt: at, hits: 1 },
      update: { lastSeenAt: at, hits: { increment: 1 } },
    });
  } catch (e) {
    // ثبت بازدید نباید به خاطر IP خراب شود — فقط لاگ
    console.error("[member-ip] upsert failed", e);
  }
}

/** حذف ردیف‌های IP قدیمی‌تر از سیاست نگهداری — تعداد حذف‌شده را برمی‌گرداند. */
export async function purgeExpiredMemberIps(now: Date = new Date()): Promise<number> {
  try {
    const cutoff = new Date(now.getTime() - IP_RETENTION_DAYS * 86_400_000);
    const res = await db.memberIpLog.deleteMany({ where: { lastSeenAt: { lt: cutoff } } });
    return res.count;
  } catch (e) {
    console.error("[member-ip] purge failed", e);
    return -1;
  }
}

/* ─── زمان‌بند روزانه — الگوی تیک دوره‌ای بکاپ خودکار ─── */

const TICK_MS = 30 * 60_000; // هر ۳۰ دقیقه بررسی — اجرای واقعی روزانه
const ONE_DAY_MS = 24 * 3600_000;

interface SchedulerState {
  started?: boolean;
  running?: boolean;
}

const g = globalThis as typeof globalThis & { __alpMemberIpRetention?: SchedulerState };

async function shouldRunToday(now: Date): Promise<boolean> {
  const last = await db.setting.findUnique({ where: { key: PURGE_SETTING_KEY } });
  const lastMs = last ? Date.parse(last.value) : NaN;
  if (!Number.isFinite(lastMs)) return true;
  return now.getTime() - lastMs >= ONE_DAY_MS;
}

async function markRun(now: Date): Promise<void> {
  await db.setting.upsert({
    where: { key: PURGE_SETTING_KEY },
    create: { key: PURGE_SETTING_KEY, value: now.toISOString() },
    update: { value: now.toISOString() },
  });
}

async function tick(state: SchedulerState): Promise<void> {
  if (state.running) return;
  state.running = true;
  try {
    const now = new Date();
    if (!(await shouldRunToday(now))) return;
    const removed = await purgeExpiredMemberIps(now);
    await markRun(now);
    if (removed > 0) {
      console.log(`[member-ip] retention purge: ${removed} rows older than ${IP_RETENTION_DAYS}d`);
    }
  } catch (e) {
    console.error("[member-ip] scheduler tick failed", e);
  } finally {
    state.running = false;
  }
}

/**
 * شروع زمان‌بند نگهداری IP — یک‌بار در هر پردازه از instrumentation صدا
 * زده می‌شود. بعد از ۳۰ ثانیهٔ اول یک بار چک می‌کند (پاک‌سازی سریع پس از
 * ری‌استارت/ریستور بکاپ) و بعد هر ۳۰ دقیقه؛ اجرای واقعی روزانه یک‌بار
 * است (Setting key سد تکرار است) پس idempotent است.
 */
export function startMemberIpRetention(): void {
  const state = (g.__alpMemberIpRetention ??= {});
  if (state.started) return;
  state.started = true;
  setTimeout(() => void tick(state), 30_000);
  setInterval(() => void tick(state), TICK_MS);
}
