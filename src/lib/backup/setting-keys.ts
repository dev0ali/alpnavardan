import { SITE_SETTING_KEYS } from "@/lib/site-settings";
import { SCHEDULE_SETTING_KEY } from "./keys";

/**
 * رجیستری مرکزی کلیدهای جدول Setting که بکاپ/ریستور می‌شوند.
 *
 * SiteSettings (SITE_SETTING_KEYS) فقط تنظیمات «هویت سایت» را می‌پوشاند؛
 * چند کلید دیگر هم در جدول Setting زندگی می‌کنند که پنل‌های جداگانه‌ای
 * دارند و باید با بخش «تنظیمات سایت» بکاپ شوند:
 *
 *  - notifyConfig / emailTemplate — باکس «نوع ارسال پیام‌ها» و قالب HTML
 *    ایمیل (پنل اعلان‌ها / تنظیمات ← ایمیل و SMS)
 *  - smtp.* / sms.* — پیکربندی ایمیل و پیامک (پنل تنظیمات ← ایمیل و SMS)
 *  - articleCategories / tripCategories — رجیستری دسته‌بندی مقالات و برنامه‌ها
 *  - homeHero / homeSections / homeStats / homeGallery — سفارشی‌سازی صفحهٔ اصلی
 *  - mediaCategories / mediaFolders — دسته‌بندی و پوشه‌های رسانه‌ها
 *  - user_doc_templates — قالب مدارک کاربران
 *  - weatherOwmKey — کلید OpenWeatherMap (تب هواشناسی)
 *
 * کلیدهای عمداً خارج از بکاپ (runtime، نه پیکربندی):
 *  - mf_morning_backup (کش هواشناسی) — با اولین کرال بازسازی می‌شود
 *  - memberIpPurge.lastRunAt / commentsSeenAt — نشانگرهای زمان اجرا
 *  - shortDescription / fullDescription — کلیدهای قدیمی حذف‌شده از پنل
 */

/** کلیدهای صریحِ خارج از SiteSettings که باید بکاپ شوند. */
export const EXTRA_BACKUP_SETTING_KEYS: readonly string[] = [
  "notifyConfig",
  "emailTemplate",
  "articleCategories",
  "tripCategories",
  "homeHero",
  "homeSections",
  "homeStats",
  "homeGallery",
  "mediaCategories",
  "mediaFolders",
  "user_doc_templates",
  "weatherOwmKey",
];

/** پیشوندهای مجاز — پیکربندی ایمیل و پیامک (smtp.* و sms.*). */
export const BACKUP_SETTING_KEY_PREFIXES: readonly string[] = ["smtp.", "sms."];

function matchesExtra(key: string): boolean {
  if (EXTRA_BACKUP_SETTING_KEYS.includes(key)) return true;
  return BACKUP_SETTING_KEY_PREFIXES.some((p) => key.startsWith(p));
}

/** آیا این کلید Setting باید در «ساخت» بکاپ بیاید؟ (شامل زمان‌بندی بکاپ خودکار) */
export function isBackupableSettingKey(key: string): boolean {
  if (key === SCHEDULE_SETTING_KEY) return true;
  if ((SITE_SETTING_KEYS as readonly string[]).includes(key)) return true;
  return matchesExtra(key);
}

/**
 * آیا این کلید Setting باید هنگام «ریستور» برگردد؟ — همان whitelist ساخت
 * به‌جز کلید زمان‌بندی بکاپ خودکار که وضعیت سرورِ فعلی را بازنمایی می‌کند
 * (lastRunAt/lastStatus) و ریستور عمداً مقدار فعلی را نگه می‌دارد.
 */
export function isRestorableSettingKey(key: string): boolean {
  if (key === SCHEDULE_SETTING_KEY) return false;
  if ((SITE_SETTING_KEYS as readonly string[]).includes(key)) return true;
  return matchesExtra(key);
}
