import { db } from "@/lib/db";
import {
  SITE_SETTINGS_DEFAULTS,
  SITE_SETTING_KEYS,
  type SiteSettings,
} from "@/lib/site-settings";

/**
 * Server-side settings store — DB overrides (Setting rows) merged over
 * DEFAULTS.
 *
 * نکتهٔ مهم: بدون کش TTL خوانده می‌شود. کش ماژولی میان مسیرهای مختلف
 * به‌اشتراک گذاشته نمی‌شود (Turbopack dev / چند worker در prod) و باعث
 * می‌شد تغییر تنظیمات — مثل اسلاگ صفحات — تا ۳۰ ثانیه روی روتینگ عمومی
 * اعمال نشود و نشانی جدید در همان بازه ۴۰۴ بدهد. این کوئری یک findMany
 * سبک روی چند ده ردیف SQLite است؛ در ازای صحت لحظه‌ای، ارزان است.
 */
export async function getSettings(): Promise<SiteSettings> {
  const merged: SiteSettings = { ...SITE_SETTINGS_DEFAULTS };
  try {
    const rows = await db.setting.findMany();
    for (const row of rows) {
      const key = row.key as keyof SiteSettings;
      if (key in merged && typeof row.value === "string") {
        (merged as unknown as Record<string, string>)[key] = row.value;
      }
    }
  } catch {
    /* DB unavailable → defaults still render (site never whitescreens) */
  }
  return merged;
}

/**
 * سازگاری با فراخوانی‌های موجود (backup/restore) — کشی دیگر وجود ندارد؛
 * خواندن همیشه تازه است و این تابع فقط برای هم‌خوانی امضا مانده است.
 */
export function invalidateSettingsCache() {
  /* no-op — reads are always fresh now */
}

/** Persist a partial settings patch (only whitelisted keys). */
export async function saveSettings(patch: Record<string, unknown>): Promise<SiteSettings> {
  const ops = Object.entries(patch)
    .filter(([k, v]) => (SITE_SETTING_KEYS as string[]).includes(k) && typeof v === "string")
    .map(([key, value]) =>
      db.setting.upsert({
        where: { key },
        update: { value: String(value), updatedAt: new Date() },
        create: { key, value: String(value) },
      })
    );
  if (ops.length > 0) await db.$transaction(ops);
  return getSettings();
}
