import { db } from "@/lib/db";
import { logger, safeErr } from "@/lib/logger";
import { bump, metricValue } from "@/lib/metrics";
import {
  OP_CONFIRMED,
  OP_FAILED,
  OP_RELEASED,
  OP_RESERVED,
  OP_RESERVING,
  KEEP_CONFIRMED_DAYS,
  KEEP_DEAD_DAYS,
  STALE_AFTER_MS,
  releaseOpCapacity,
} from "./booking-op";

/**
 * Recovery Worker — تعیین تکلیف عملیات‌های ثبت‌نامِ نیمه‌تمام.
 *
 * چه زمانی؟
 *  - بوت سرور (۵ ثانیه بعد از راه‌اندازی — instrumentation)
 *  - هر ۵ دقیقه (بازبینی دوره‌ای)
 *  - دستی از پنل (POST /api/admin/ops-recovery با force)
 *
 * چه می‌کند؟ (فقط عملیات‌های کهنه‌تر از STALE_AFTER_MS یا force)
 *  - reserving بدون رکورد → failed  (Crash قبل/حین رزرو — ظرفیتی گرفته نشده)
 *  - reserved بدون رکورد → released + آزادسازی ظرفیت (گذار شرطی + کاهش شرطی)
 *  - reserved با رکورد    → confirmed (Crash بین ساخت رکورد و تأیید عملیات)
 *  - confirmed            → دست نمی‌خورد (هرگز Rollback نمی‌شود)
 *
 * Idempotency: همهٔ گذارها UPDATE شرطی‌اند؛ اجرای هم‌زمان/متوالی/چندباره
 * نتیجه را خراب نمی‌کند.
 *
 * چند-Instance: گرفتن lease کوتاه‌مدت با الگوی CAS روی جدول Setting —
 * فقط یک نمونه هم‌زمان Recovery اجرا می‌کند؛ lease منقضی به‌طور خودکار
 * توسط نمونهٔ بعدی برداشته می‌شود.
 */

const log = logger("booking-recovery");

const LEASE_KEY = "__opsRecoveryLease";
const LEASE_TTL_MS = 60_000;
const TICK_MS = 5 * 60_000;
const BOOT_DELAY_MS = 5_000;

export interface RecoveryReport {
  ranAt: string;
  checked: number;
  confirmed: number;
  released: number;
  failed: number;
  cleaned: number;
  leaseSkipped?: boolean;
  errors: number;
}

const g = globalThis as typeof globalThis & {
  __alpRecovery?: { started?: boolean; lastReport?: RecoveryReport };
};

/* ═══════════════ lease (ضد اجرای هم‌زمان چند Instance) ═══════════════ */

async function acquireLease(ttlMs = LEASE_TTL_MS): Promise<boolean> {
  const now = Date.now();
  const row = await db.setting.findUnique({ where: { key: LEASE_KEY } });
  if (row) {
    try {
      const lease = JSON.parse(row.value) as { holder: string; expiresAt: number };
      if (lease.expiresAt > now && lease.holder !== instanceId) return false;
    } catch {
      /* مقدار خراب — بازنویسی می‌شود */
    }
  }
  // CAS: فقط اگر مقدار هنوز همان است عوض کن (برخورد دو نمونه → یکی می‌برد)
  const value = JSON.stringify({ holder: instanceId, expiresAt: now + ttlMs });
  if (!row) {
    try {
      await db.setting.create({ data: { key: LEASE_KEY, value } });
      return true;
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") return false; // دیگری برد
      throw e;
    }
  }
  const cas = await db.setting.updateMany({ where: { key: LEASE_KEY, value: row.value }, data: { value } });
  return cas.count === 1;
}

async function releaseLease(): Promise<void> {
  const row = await db.setting.findUnique({ where: { key: LEASE_KEY } });
  if (!row) return;
  try {
    const lease = JSON.parse(row.value) as { holder: string };
    if (lease.holder !== instanceId) return;
  } catch {
    /* مقدار خراب — پاک کردن بی‌خطر است */
  }
  await db.setting.deleteMany({ where: { key: LEASE_KEY } }).catch(() => undefined);
}

const instanceId = `inst-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

/* ═══════════════ هستهٔ بازیابی ═══════════════ */

export async function runBookingRecovery(opts?: { force?: boolean }): Promise<RecoveryReport> {
  const report: RecoveryReport = {
    ranAt: new Date().toISOString(),
    checked: 0,
    confirmed: 0,
    released: 0,
    failed: 0,
    cleaned: 0,
    errors: 0,
  };

  const leased = await acquireLease();
  if (!leased) {
    report.leaseSkipped = true;
    return report; // نمونهٔ دیگری در حال اجراست
  }

  try {
    const cutoff = new Date(Date.now() - STALE_AFTER_MS);
    const stale = await db.bookingOp.findMany({
      where: opts?.force
        ? { status: { in: [OP_RESERVING, OP_RESERVED] } }
        : { status: { in: [OP_RESERVING, OP_RESERVED] }, updatedAt: { lt: cutoff } },
      orderBy: { createdAt: "asc" },
      take: 200,
    });
    report.checked = stale.length;

    for (const op of stale) {
      try {
        if (op.status === OP_RESERVING) {
          // رکورد Booking فقط بعد از reserved ساخته می‌شود؛ پس اینجا مطمئنیم
          // هیچ رکوردی وابسته به این عملیات نیست و هیچ ظرفیتی گرفته نشده است.
          const r = await db.bookingOp.updateMany({
            where: { id: op.id, status: OP_RESERVING },
            data: { status: OP_FAILED, note: "بازیابی پس از Crash — پیش از رزرو ظرفیت" },
          });
          if (r.count > 0) {
            report.failed += 1;
            bump("recoveryOpsFailed");
          }
        } else if (op.status === OP_RESERVED) {
          const booking = await db.booking.findUnique({ where: { opId: op.id }, select: { id: true } });
          if (booking) {
            // Crash بین ساخت رکورد و تأیید عملیات — فقط تأیید؛ ظرفیت دست نمی‌خورد
            const r = await db.bookingOp.updateMany({
              where: { id: op.id, status: OP_RESERVED },
              data: { status: OP_CONFIRMED, bookingId: booking.id },
            });
            if (r.count > 0) {
              report.confirmed += 1;
              bump("recoveryOpsConfirmed");
            }
          } else {
            // رزرو بدون رکورد — آزادسازی ظرفیت (idempotent)
            const freed = await releaseOpCapacity(op.id, op.programSlug, op.guests);
            if (freed) {
              report.released += 1;
              bump("recoveryOpsReleased");
              log.warn("recovered-released", {
                opId: op.id,
                programSlug: op.programSlug,
                guests: op.guests,
              });
            }
          }
        }
      } catch (e) {
        report.errors += 1;
        log.error("recovery-op-error", { opId: op.id, err: safeErr(e) });
      }
    }

    // پاک‌سازی لاگ کهنه (نهاده‌های بی‌اثر، پنجرهٔ replay رعایت می‌شود)
    const deadCutoff = new Date(Date.now() - KEEP_DEAD_DAYS * 864e5);
    const confCutoff = new Date(Date.now() - KEEP_CONFIRMED_DAYS * 864e5);
    const c1 = await db.bookingOp.deleteMany({
      where: { status: { in: [OP_FAILED, OP_RELEASED] }, updatedAt: { lt: deadCutoff } },
    });
    const c2 = await db.bookingOp.deleteMany({
      where: { status: OP_CONFIRMED, updatedAt: { lt: confCutoff } },
    });
    report.cleaned = c1.count + c2.count;
    if (report.cleaned > 0) bump("recoveryCleaned", report.cleaned);

    bump("recoveryRuns");
    if (report.checked > 0 || report.cleaned > 0) {
      log.info("recovery-run", { ...report });
    }
    g.__alpRecovery ??= {};
    g.__alpRecovery.lastReport = report;
  } finally {
    await releaseLease();
  }
  return report;
}

export function lastRecoveryReport(): RecoveryReport | null {
  return g.__alpRecovery?.lastReport ?? null;
}

/** شروع دوره‌ای — از instrumentation سرور صدا زده می‌شود (یک‌بار در هر پردازه). */
export function startBookingRecovery(): void {
  const state = (g.__alpRecovery ??= {});
  if (state.started) return;
  state.started = true;
  setTimeout(() => void runBookingRecovery().catch((e) => log.error("boot-recovery-failed", { err: safeErr(e) })), BOOT_DELAY_MS);
  setInterval(
    () => void runBookingRecovery().catch((e) => log.error("tick-recovery-failed", { err: safeErr(e) })),
    TICK_MS
  );
  log.info("recovery-worker-started", { tickMs: TICK_MS, staleAfterMs: STALE_AFTER_MS });
}
