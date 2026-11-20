/**
 * کلیدهای ثابت بکاپ — ماژول «برگ» بدون هیچ import.
 *
 * SCHEDULE_SETTING_KEY قبلاً داخل schedule.ts تعریف می‌شد؛ اما build.ts هم
 * همان ثابت را در سطح ماژول (ALLOWED_SETTING_KEYS) مصرف می‌کرد و schedule.ts
 * به build.ts وابسته بود → چرخهٔ import و خطای
 * «Cannot access 'SCHEDULE_SETTING_KEY' before initialization» هنگام بوت
 * سرور (instrumentation). جدا کردن ثابت در یک ماژور برگ چرخه را کامل می‌شکند.
 */

/** کلید ردیف Setting که زمان‌بندی بکاپ خودکار در آن ذخیره می‌شود. */
export const SCHEDULE_SETTING_KEY = "backup.schedule";
