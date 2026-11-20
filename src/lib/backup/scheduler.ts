import path from "node:path";
import { dataDir } from "@/lib/data-dir";
import { db } from "@/lib/db";
import { isMaintenance } from "@/lib/maintenance";
import { currentBackupKeyHash, recoverBackupPassword } from "./key";
import { autoBackupDir, isDue, readSchedule, runAutoBackup, writeSchedule } from "./schedule";

const TICK_MS = 60_000;

interface SchedulerState {
  started?: boolean;
  running?: boolean;
}

const g = globalThis as typeof globalThis & { __alpBackupScheduler?: SchedulerState };

/** اجرای یک‌باره در شروع سرور (instrumentation). هر دقیقه بررسی می‌کند که بکاپ خودکار موعد دارد یا نه. */
export function startBackupScheduler(): void {
  const state = (g.__alpBackupScheduler ??= {});
  if (state.started) return;
  state.started = true;
  setInterval(() => void tick(state), TICK_MS);
}

async function tick(state: SchedulerState): Promise<void> {
  if (state.running) return;
  state.running = true;
  try {
    if (isMaintenance()) return;
    const cfg = await readSchedule(db);
    if (!isDue(cfg, new Date())) return;
    const keyHash = currentBackupKeyHash();
    if (!keyHash) {
      await writeSchedule(db, {
        ...cfg,
        lastRunAt: new Date().toISOString(),
        lastStatus: "ناموفق: کلید بکاپ (BACKUP_KEY) تنظیم نشده است",
      });
      return;
    }
    await runAutoBackup({
      client: db,
      publicDir: path.join(process.cwd(), "public"),
      dataDir: dataDir(),
      backupDir: autoBackupDir(),
      serverKeyHash: keyHash,
      // نسل v2: رمز از خود BACKUP_KEY بازیابی می‌شود (فرمت قدیمی = null و
      // رمزگذاری سازگار با همان هش) — بکاپ‌های خودکار با «رمز» قفل می‌شوند.
      serverPassword: recoverBackupPassword(keyHash),
      retention: cfg.retention,
    });
  } catch (e) {
    console.error("[backup-scheduler]", e);
  } finally {
    state.running = false;
  }
}
