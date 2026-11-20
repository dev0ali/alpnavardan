import { logger, safeErr } from "@/lib/logger";

const log = logger("boot");

/**
 * نقطهٔ شروع سرور (یک‌بار در هر پردازه) — قبل از رسیدن اولین درخواست:
 *  ۱. فعال‌سازی WAL برای SQLite (ماندگار در فایل دیتابیس؛ خواندن هم‌زمان با
 *     نوشتن ممکن می‌شود و رفتار هنگام خاموشی ناگهانی ایمن‌تر است).
 *  ۲. شروع Recovery Worker عملیات‌های ثبت‌نام (بازیابی نیمه‌تمام‌ها پس از Crash).
 *  ۳. زمان‌بند بکاپ خودکار، کرال هواشناسی و نگهداری IP اعضا (قبلاً فعال بودند).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // ۱) WAL — idempotent؛ اگر از قبل فعال باشد بی‌اثر است.
  try {
    const { db } = await import("@/lib/db");
    const r = (await db.$queryRawUnsafe("PRAGMA journal_mode=WAL")) as { journal_mode?: string }[];
    log.info("sqlite-wal", { mode: r?.[0]?.journal_mode ?? "?" });
  } catch (e) {
    log.error("sqlite-wal-failed", { err: safeErr(e) });
  }

  // ۲) بازیابی عملیات‌های ثبت‌نام نیمه‌تمام (۵ ثانیه بعد از بوت + هر ۵ دقیقه)
  try {
    const { startBookingRecovery } = await import("@/lib/booking/recovery");
    startBookingRecovery();
  } catch (e) {
    log.error("recovery-worker-start-failed", { err: safeErr(e) });
  }

  // ۳) زمان‌بند بکاپ خودکار
  try {
    const { startBackupScheduler } = await import("@/lib/backup/scheduler");
    startBackupScheduler();
  } catch (e) {
    log.error("backup-scheduler-start-failed", { err: safeErr(e) });
  }

  // کرول خودکار mountain-forecast برای باکس‌های «نمایش آب و هوا» (تب هواشناسی پنل)
  try {
    const { startWeatherCron } = await import("@/lib/weather-cron");
    startWeatherCron();
  } catch (e) {
    log.error("weather-cron-start-failed", { err: safeErr(e) });
  }

  // نگهداری IP اعضا — حذف ردیف‌های MemberIpLog قدیمی‌تر از ۹۰ روز (روزانه)
  try {
    const { startMemberIpRetention } = await import("@/lib/member-ip");
    startMemberIpRetention();
  } catch (e) {
    log.error("member-ip-retention-start-failed", { err: safeErr(e) });
  }

  // پاک‌سازی ردیف‌های نشست منقضی — تب «امنیت» پروفایل (روزانه)
  try {
    const { startSessionRetention } = await import("@/lib/sessions");
    startSessionRetention();
  } catch (e) {
    log.error("session-retention-start-failed", { err: safeErr(e) });
  }

  // این فایل برای هر دو runtime (nodejs + edge) کامپایل می‌شود؛ APIهای
  // Node-اختصاصی (process.version/process.pid) اینجا استفاده نشوند.
  log.info("server-started", {
    env: process.env.NODE_ENV ?? "?",
    runtime: process.env.NEXT_RUNTIME ?? "?",
  });
}
