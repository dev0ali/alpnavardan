import { db } from "@/lib/db";
import { legacySessionId } from "@/lib/auth";

/**
 * مدیریت نشست‌های فعال کاربر — تب «امنیت» پروفایل.
 *
 * همهٔ اعتبارسنجی‌ها (مهاجرت تنبل توکن‌های قدیمی، انقضا، ابطال، lastSeenAt)
 * داخل auth.ts انجام می‌شود؛ این ماژول فقط عملیات مدیریتی خودِ کاربر است:
 * فهرست دستگاه‌ها، ابطال یک نشست غیرفعلی، ابطال همهٔ دستگاه‌های دیگر و
 * پاک‌سازی دوره‌ای ردیف‌های منقضی (تا ردیفِ ابطال‌شده‌ی پاک‌شده نتواند
 * با توکنِ منقضی‌نشده احیا شود، فقط ردیف‌های «منقضی‌شده» حذف می‌شوند).
 */

export interface SessionRowView {
  id: string;
  device: string;
  browser: string;
  ip: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
  /** این ردیف از مهاجرت تنبلِ توکن قدیمی آمده (پیش از به‌روزرسانی امنیتی) */
  legacy: boolean;
}

/** فهرست نشست‌های فعال کاربر — مرتب بر اساس آخرین فعالیت (نزولی). */
export async function listSessions(
  memberId: string,
  currentSid: string
): Promise<SessionRowView[]> {
  const now = new Date();
  const rows = await db.memberSession.findMany({
    where: { memberId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { lastSeenAt: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    device: r.device,
    browser: r.browser,
    ip: r.ip,
    createdAt: r.createdAt.toISOString(),
    lastSeenAt: r.lastSeenAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    current: r.id === currentSid,
    legacy: r.id.startsWith("L"),
  }));
}

/** ابطال یک نشست مشخص — شناسهٔ ردیف یا خودِ توکن قدیمی؛ نشست فعلی ممنوع. */
export async function revokeSessionRow(
  memberId: string,
  sid: string | null,
  legacyToken?: string
): Promise<boolean> {
  const id = sid ?? (legacyToken ? legacySessionId(legacyToken) : "");
  if (!id) return false;
  const res = await db.memberSession.updateMany({
    where: { id, memberId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count > 0;
}

/**
 * ابطال همهٔ نشست‌های «دیگر» کاربر — نشست فعلی (keepSid) دست‌نخورده می‌ماند.
 * تعداد ابطال‌شده را برمی‌گرداند.
 */
export async function revokeOtherSessions(memberId: string, keepSid: string): Promise<number> {
  const res = await db.memberSession.updateMany({
    where: { memberId, revokedAt: null, NOT: { id: keepSid } },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/** ابطال همهٔ نشست‌های کاربر — پس از بازنشانی رمز از ایمیل بازیابی. */
export async function revokeAllSessions(memberId: string): Promise<number> {
  const res = await db.memberSession.updateMany({
    where: { memberId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/** حذف ردیف‌های منقضی — فقط expiresAt گذشته (ردیف ابطال‌شدهٔ زودهنگام می‌ماند تا احیا نشود). */
export async function purgeExpiredSessions(now: Date = new Date()): Promise<number> {
  const res = await db.memberSession.deleteMany({ where: { expiresAt: { lt: now } } });
  return res.count;
}

/* ─── زمان‌بند پاک‌سازی — همان الگوی نگهداری IP اعضا ─── */

const TICK_MS = 30 * 60_000; // هر ۳۰ دقیقه بررسی
const ONE_DAY_MS = 24 * 3600_000;
const PURGE_SETTING_KEY = "memberSessionPurge.lastRunAt";

const g = globalThis as typeof globalThis & { __alpSessionRetention?: { started?: boolean } };

async function tick(): Promise<void> {
  try {
    const now = new Date();
    const last = await db.setting.findUnique({ where: { key: PURGE_SETTING_KEY } });
    const lastMs = last ? Date.parse(last.value) : NaN;
    if (Number.isFinite(lastMs) && now.getTime() - lastMs < ONE_DAY_MS) return;
    const removed = await purgeExpiredSessions(now);
    await db.setting.upsert({
      where: { key: PURGE_SETTING_KEY },
      create: { key: PURGE_SETTING_KEY, value: now.toISOString() },
      update: { value: now.toISOString() },
    });
    if (removed > 0) {
      console.log(`[sessions] retention purge: ${removed} expired rows`);
    }
  } catch (e) {
    console.error("[sessions] scheduler tick failed", e);
  }
}

/** شروع زمان‌بند — یک‌بار در هر پردازه از instrumentation صدا زده می‌شود. */
export function startSessionRetention(): void {
  const state = (g.__alpSessionRetention ??= {});
  if (state.started) return;
  state.started = true;
  setTimeout(() => void tick(), 45_000);
  setInterval(() => void tick(), TICK_MS);
}
