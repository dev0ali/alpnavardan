/**
 * شاخص‌های عملیاتی درون-حافظه — برای Health مدیریتی و تشخیص مشکل.
 *
 * این شمارنده‌ها با ری‌استارت سرور صفر می‌شوند (رفتار مستند و قابل‌قبول برای
 * پایش عملیاتی؛ داده‌های ماندگار مثل «آخرین بکاپ» از دیتابیس خوانده می‌شوند).
 * هیچ اطلاعات حساس یا شخصی ذخیره نمی‌شود — فقط شمارش رویداد.
 */

export type MetricKey =
  | "bookingSuccess"
  | "bookingFailed"
  | "bookingCapacityConflict"
  | "bookingDuplicate"
  | "bookingIdempotentReplay"
  | "cancelSuccess"
  | "cancelAlreadyDone"
  | "recoveryRuns"
  | "recoveryOpsConfirmed"
  | "recoveryOpsReleased"
  | "recoveryOpsFailed"
  | "recoveryCleaned"
  | "dbBusyRetries"
  | "backupSuccess"
  | "backupFailed"
  | "restoreSuccess"
  | "restoreFailed";

const g = globalThis as typeof globalThis & { __alpMetrics?: Map<MetricKey, number> };
const counters: Map<MetricKey, number> = (g.__alpMetrics ??= new Map());

export const METRIC_STARTED_AT = new Date();

export function bump(key: MetricKey, by = 1): void {
  counters.set(key, (counters.get(key) ?? 0) + by);
}

export function metricValue(key: MetricKey): number {
  return counters.get(key) ?? 0;
}

export function metricsSnapshot(): Record<string, number | string> {
  const out: Record<string, number | string> = { startedAt: METRIC_STARTED_AT.toISOString() };
  for (const [k, v] of counters) out[k] = v;
  return out;
}
