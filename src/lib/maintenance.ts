import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dataDir } from "@/lib/data-dir";

/**
 * حالت تعمیر — در زمان ریستور فعال می‌شود. وضعیت در maintenance.json داخل
 * فضای دادهٔ پایدار (کنار دیتابیس) است تا proxy (که در Node اجرا می‌شود)
 * و API هر دو آن را ببینند و بین ری‌دیپلوی‌ها گم نشود.
 */
export interface MaintenanceState {
  enabled: boolean;
  since: string | null;
  reason: string;
}

export function maintenanceFile(cwd = process.cwd()): string {
  // کنار دیتابیس (فضای دادهٔ پایدار) — نه کنار cwd که در استقرار داخل
  // next-service-dist است و با هر ری‌دیپلوی جایگزین می‌شود.
  return path.join(dataDir(), "maintenance.json");
}

export function readMaintenance(file = maintenanceFile()): MaintenanceState {
  if (!existsSync(/*turbopackIgnore: true*/ file)) return { enabled: false, since: null, reason: "" };
  try {
    const raw = JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as Partial<MaintenanceState>;
    return { enabled: raw.enabled === true, since: raw.since ?? null, reason: raw.reason ?? "" };
  } catch {
    return { enabled: false, since: null, reason: "" };
  }
}

export function setMaintenance(enabled: boolean, reason = "", file = maintenanceFile()): void {
  const state: MaintenanceState = {
    enabled,
    since: enabled ? new Date().toISOString() : null,
    reason: enabled ? reason : "",
  };
  const tmp = `${file}.tmp`;
  writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(state), "utf8");
  renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ file);
  cache = null;
}

let cache: { at: number; enabled: boolean } | null = null;

/** وضعیت تعمیر با کش یک‌ثانیه‌ای (برای هر درخواست عمومی فراخوانی می‌شود). */
export function isMaintenance(): boolean {
  const now = Date.now();
  if (cache && now - cache.at < 1000) return cache.enabled;
  const enabled = readMaintenance().enabled;
  cache = { at: now, enabled };
  return enabled;
}
