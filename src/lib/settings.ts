import { db } from "@/lib/db";
import {
  SITE_SETTINGS_DEFAULTS,
  SITE_SETTING_KEYS,
  type SiteSettings,
} from "@/lib/site-settings";

/**
 * Server-side settings store — DB overrides (Setting rows) merged over
 * DEFAULTS. Cached for 30 s so page/API reads stay cheap.
 */
let cache: { value: SiteSettings; at: number } | null = null;
const TTL_MS = 30_000;

export async function getSettings(): Promise<SiteSettings> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const merged: SiteSettings = { ...SITE_SETTINGS_DEFAULTS };
  try {
    const rows = await db.setting.findMany();
    for (const row of rows) {
      const key = row.key as keyof SiteSettings;
      if (key in merged && typeof row.value === "string") {
        (merged as Record<string, string>)[key] = row.value;
      }
    }
  } catch {
    /* DB unavailable → defaults still render (site never whitescreens) */
  }
  cache = { value: merged, at: Date.now() };
  return merged;
}

export function invalidateSettingsCache() {
  cache = null;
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
  invalidateSettingsCache();
  return getSettings();
}
