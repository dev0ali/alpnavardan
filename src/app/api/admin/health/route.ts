import { NextRequest, NextResponse } from "next/server";
import { statfs } from "node:fs/promises";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { guard } from "@/lib/admin-helpers";
import { dataDir, docsDir } from "@/lib/data-dir";
import { metricsSnapshot, METRIC_STARTED_AT } from "@/lib/metrics";
import { logger, safeErr } from "@/lib/logger";
import { isMaintenance } from "@/lib/maintenance";
import { readSchedule, listBackupFiles, AUTO_PREFIX, autoBackupDir } from "@/lib/backup/schedule";
import { lastRecoveryReport } from "@/lib/booking/recovery";
import { STALE_AFTER_MS } from "@/lib/booking/booking-op";

export const dynamic = "force-dynamic";

const log = logger("admin-health");

/**
 * GET /api/admin/health — سلامت کامل سیستم (فقط نقش‌های پنل).
 *
 * شامل: وضعیت دیتابیس و WAL، فضای دیسک، آخرین بکاپ خودکار، وضعیت Recovery،
 * شاخص‌های عملیاتی و حالت تعمیر. اطلاعات شخصی کاربران افشا نمی‌شود.
 *
 * ?verifyBackup=1 → فایل بکاپ آخر رمزگشایی و اعتبارسنجی کامل می‌شود
 * (فهرست sha256 همهٔ فایل‌ها) — کمی سنگین است؛ فقط برای بررسی دستی.
 */

function mb(bytes: number): number {
  return Math.round(bytes / 1024 / 1024);
}

async function diskUsage(p: string): Promise<{ freeBytes: number; totalBytes: number } | null> {
  try {
    const st = await statfs(p);
    return { freeBytes: st.bavail * st.bsize, totalBytes: st.blocks * st.bsize };
  } catch {
    return null;
  }
}

async function countDocsFiles(): Promise<number> {
  try {
    return (await readdir(docsDir())).length;
  } catch {
    return 0;
  }
}

const DISK_WARN_MB = 500;
const DISK_CRIT_MB = 150;

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const t0 = Date.now();

  // ── دیتابیس ──
  let dbOk = true;
  let journalMode = "?";
  try {
    const mode = (await db.$queryRawUnsafe("PRAGMA journal_mode")) as { journal_mode?: string }[];
    journalMode = mode?.[0]?.journal_mode ?? "?";
    await db.$queryRawUnsafe("SELECT 1");
  } catch (e) {
    dbOk = false;
    log.error("admin-health-db-error", { err: safeErr(e) });
  }

  // ── شمارش‌های کلیدی (سبک) ──
  const [activeBookings, members, programsPublished] = dbOk
    ? await Promise.all([
        db.booking.count({ where: { status: { not: "لغوشده" } } }),
        db.member.count({ where: { isActive: true } }),
        db.program.count({ where: { published: true } }),
      ]).catch(() => [-1, -1, -1] as const)
    : ([-1, -1, -1] as const);

  // ── ظرفیت‌های ناسازگار (booked > capacity) — باید صفر باشد ──
  let overbooked = -1;
  let negativeBooked = -1;
  if (dbOk) {
    try {
      const rows = (await db.$queryRawUnsafe(
        "SELECT SUM(CASE WHEN booked > capacity THEN 1 ELSE 0 END) AS over, SUM(CASE WHEN booked < 0 THEN 1 ELSE 0 END) AS neg FROM Program"
      )) as { over: number | null; neg: number | null }[];
      overbooked = Number(rows[0]?.over ?? 0);
      negativeBooked = Number(rows[0]?.neg ?? 0);
    } catch (e) {
      log.warn("invariant-check-failed", { err: safeErr(e) });
    }
  }

  // ── فضای دیسک ──
  const root = dataDir();
  const disk = await diskUsage(root);
  const diskLevel = !disk
    ? "unknown"
    : disk.freeBytes < DISK_CRIT_MB * 1024 * 1024
      ? "critical"
      : disk.freeBytes < DISK_WARN_MB * 1024 * 1024
        ? "warn"
        : "ok";

  // ── بکاپ خودکار ──
  let backup: Record<string, unknown> = { ok: false };
  try {
    const cfg = await readSchedule(db);
    const files = await listBackupFiles(autoBackupDir(), AUTO_PREFIX);
    const last = files[0] ?? null;
    const verifyRequested = req.nextUrl.searchParams.get("verifyBackup") === "1";
    let lastVerified: boolean | null = null;
    if (verifyRequested && last) {
      try {
        const { readFile } = await import("node:fs/promises");
        const { openBackup } = await import("@/lib/backup/read");
        const { currentBackupKeyHash } = await import("@/lib/backup/key");
        const keyHash = currentBackupKeyHash();
        if (!keyHash) throw new Error("BACKUP_KEY تنظیم نشده است");
        const bytes = new Uint8Array(await readFile(path.join(autoBackupDir(), last.name)));
        openBackup(bytes, keyHash); // رمزگشایی + تطبیق sha256 همهٔ فایل‌ها
        lastVerified = true;
      } catch (e) {
        lastVerified = false;
        log.error("backup-verify-failed", { file: last.name, err: safeErr(e) });
      }
    }
    backup = {
      ok: true,
      enabled: cfg.enabled,
      everyDays: cfg.everyDays,
      time: cfg.time,
      retention: cfg.retention,
      lastRunAt: cfg.lastRunAt,
      lastStatus: cfg.lastStatus || null,
      lastFile: last ? { name: last.name, sizeMb: mb(last.size), createdAt: last.createdAt } : null,
      totalFiles: files.length,
      lastVerified,
    };
  } catch (e) {
    backup = { ok: false, error: safeErr(e).message };
  }

  // ── بازیابی عملیات‌ها ──
  const opCounts = dbOk
    ? await db.bookingOp
        .groupBy({ by: ["status"], _count: { _all: true } })
        .then((rows) => Object.fromEntries(rows.map((r) => [r.status, r._count._all])))
        .catch(() => ({}))
    : {};
  const recovery = {
    lastRun: lastRecoveryReport(),
    staleAfterMs: STALE_AFTER_MS,
    openOps: opCounts,
  };

  // ── مدارک خصوصی ──
  const docsFiles = await countDocsFiles();

  const body = {
    ok: dbOk,
    db: {
      ok: dbOk,
      journalMode,
      activeBookings,
      members,
      programsPublished,
      overbookedPrograms: overbooked,
      negativeBookedPrograms: negativeBooked,
    },
    disk: disk
      ? {
          path: root,
          freeMb: mb(disk.freeBytes),
          totalMb: mb(disk.totalBytes),
          level: diskLevel,
          warnThresholdMb: DISK_WARN_MB,
          criticalThresholdMb: DISK_CRIT_MB,
        }
      : { path: root, level: "unknown" },
    backup,
    recovery,
    docs: { privateFiles: docsFiles },
    metrics: metricsSnapshot(),
    maintenance: isMaintenance(),
    uptimeSec: Math.floor((Date.now() - METRIC_STARTED_AT.getTime()) / 1000),
    tookMs: Date.now() - t0,
  };

  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
