import { mkdir, readdir, rename, rm, stat, statfs, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { dataDir } from "@/lib/data-dir";
import { backupStamp, buildBackup } from "./build";
import { BACKUP_FILE_EXT } from "./crypto";
import { logger } from "@/lib/logger";
import { bump } from "@/lib/metrics";
// ثابت در ماژور برگ keys.ts است تا چرخهٔ import با build.ts نشکند؛
// از این‌جا دوباره صادر می‌شود تا importهای قبلی از «./schedule» کار کنند.
import { SCHEDULE_SETTING_KEY } from "./keys";
import { BACKUP_SECTION_KEYS } from "./sections";

export { SCHEDULE_SETTING_KEY };
export const AUTO_PREFIX = "alpnavardan-auto-backup-";
export const PRE_RESTORE_PREFIX = "alpnavardan-pre-restore-";
export const BACKUP_NAME_RE = /^alpnavardan-(auto-backup|pre-restore)-\d{8}-\d{6}\.alpbak$/;

const log = logger("backup");

export interface BackupSchedule {
  enabled: boolean;
  everyDays: number;
  /** HH:mm — ساعت محلی سرور */
  time: string;
  retention: number;
  /** بخش‌های منتخب بکاپ خودکار — خالی = همهٔ بخش‌ها (رفتار پیش‌فرض قدیمی) */
  sections: string[];
  lastRunAt: string | null;
  lastStatus: string;
  lastFile: string | null;
}

export const DEFAULT_SCHEDULE: BackupSchedule = {
  enabled: false,
  everyDays: 1,
  time: "03:00",
  retention: 5,
  sections: [...BACKUP_SECTION_KEYS],
  lastRunAt: null,
  lastStatus: "",
  lastFile: null,
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** بخش‌های معتبر از بین کلیدهای ورودی — بدون تکرار؛ خالی = همهٔ بخش‌ها. */
function parseSections(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...BACKUP_SECTION_KEYS];
  const valid = [...new Set(raw.filter((s): s is string => typeof s === "string" && (BACKUP_SECTION_KEYS as readonly string[]).includes(s)))];
  return valid.length > 0 ? valid : [...BACKUP_SECTION_KEYS];
}

export function autoBackupDir(cwd = process.cwd()): string {
  // بکاپ‌ها در فضای دادهٔ پایدار (کنار دیتابیس) ذخیره می‌شوند نه کنار cwd —
  // در استقرار cwd داخل next-service-dist است و با هر ری‌دیپلوی جایگزین می‌شود!
  return path.join(dataDir(), "auto-backups");
}

export function preRestoreDir(cwd = process.cwd()): string {
  return path.join(dataDir(), "pre-restore");
}

export function parseSchedule(raw: unknown): BackupSchedule {
  const src = (raw && typeof raw === "object" ? raw : {}) as Partial<BackupSchedule>;
  return {
    enabled: src.enabled === true,
    everyDays: Number.isInteger(src.everyDays) ? Math.min(30, Math.max(1, src.everyDays as number)) : 1,
    time: typeof src.time === "string" && TIME_RE.test(src.time) ? src.time : "03:00",
    retention: Number.isInteger(src.retention) ? Math.min(5, Math.max(1, src.retention as number)) : 5,
    sections: parseSections(src.sections),
    lastRunAt: typeof src.lastRunAt === "string" ? src.lastRunAt : null,
    lastStatus: typeof src.lastStatus === "string" ? src.lastStatus : "",
    lastFile: typeof src.lastFile === "string" ? src.lastFile : null,
  };
}

export function validateScheduleInput(
  input: unknown
): { ok: true; value: Pick<BackupSchedule, "enabled" | "everyDays" | "time" | "retention"> & { sections?: string[] } } | { ok: false; error: string } {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const everyDays = Number(body.everyDays);
  const retention = Number(body.retention);
  const time = typeof body.time === "string" ? body.time : "";
  if (!Number.isInteger(everyDays) || everyDays < 1 || everyDays > 30) {
    return { ok: false, error: "فاصله بکاپ باید بین ۱ تا ۳۰ روز باشد." };
  }
  if (!Number.isInteger(retention) || retention < 1 || retention > 5) {
    return { ok: false, error: "تعداد نگهداری بکاپ باید بین ۱ تا ۵ باشد." };
  }
  if (!TIME_RE.test(time)) return { ok: false, error: "ساعت بکاپ معتبر نیست (HH:mm)." };
  // بخش‌ها فقط اگر در ورودی آمده باشند اعتبارسنجی می‌شوند — غایب = بدون تغییر
  if (body.sections !== undefined) {
    const sections = parseSections(body.sections);
    if (!Array.isArray(body.sections) || body.sections.length === 0 || sections.length === 0) {
      return { ok: false, error: "حداقل یک بخش برای بکاپ خودکار انتخاب کنید." };
    }
    return { ok: true, value: { enabled: body.enabled === true, everyDays, time, retention, sections } };
  }
  return { ok: true, value: { enabled: body.enabled === true, everyDays, time, retention } };
}

export async function readSchedule(client: PrismaClient): Promise<BackupSchedule> {
  const row = await client.setting.findUnique({ where: { key: SCHEDULE_SETTING_KEY } });
  if (!row) return { ...DEFAULT_SCHEDULE };
  try {
    return parseSchedule(JSON.parse(row.value));
  } catch {
    return { ...DEFAULT_SCHEDULE };
  }
}

export async function writeSchedule(client: PrismaClient, cfg: BackupSchedule): Promise<void> {
  const value = JSON.stringify(cfg);
  await client.setting.upsert({
    where: { key: SCHEDULE_SETTING_KEY },
    update: { value },
    create: { key: SCHEDULE_SETTING_KEY, value },
  });
}

/** زمان اجرای بعدی: اگر هنوز اجرا نشده، اولین ساعت مقرر از الان؛ وگرنه lastRun + فاصله در همان ساعت. */
export function nextRunAt(cfg: BackupSchedule, now: Date = new Date()): Date | null {
  if (!cfg.enabled) return null;
  const [h, m] = cfg.time.split(":").map(Number);
  if (!cfg.lastRunAt) {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    if (d <= now) d.setDate(d.getDate() + 1);
    return d;
  }
  const d = new Date(cfg.lastRunAt);
  d.setDate(d.getDate() + cfg.everyDays);
  d.setHours(h, m, 0, 0);
  return d;
}

export function isDue(cfg: BackupSchedule, now: Date = new Date()): boolean {
  const next = nextRunAt(cfg, now);
  return next !== null && now >= next;
}

export interface BackupFileInfo {
  name: string;
  size: number;
  createdAt: string;
}

/** فهرست فایل‌های بکاپ یک پوشه (جدیدترین اول). */
export async function listBackupFiles(dir: string, prefix: string): Promise<BackupFileInfo[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  const picked = names.filter((n) => n.startsWith(prefix) && n.endsWith(BACKUP_FILE_EXT));
  const infos = await Promise.all(
    picked.map(async (name) => {
      const st = await stat(path.join(dir, name));
      return { name, size: st.size, createdAt: st.mtime.toISOString() };
    })
  );
  return infos.sort((a, b) => (a.name < b.name ? 1 : -1));
}

/** نگه داشتن فقط `keep` فایل جدیدتر؛ بقیه حذف می‌شوند. */
export async function pruneBackups(dir: string, prefix: string, keep: number): Promise<string[]> {
  const files = await listBackupFiles(dir, prefix);
  const removed: string[] = [];
  for (const f of files.slice(Math.max(0, keep))) {
    await rm(path.join(dir, f.name), { force: true });
    removed.push(f.name);
  }
  return removed;
}

/** نوشتن فایل به‌صورت اتمیک (ابتدا tmp سپس rename). */
export async function writeBackupFile(dir: string, name: string, bytes: Uint8Array): Promise<string> {
  await mkdir(dir, { recursive: true });
  const target = path.join(dir, name);
  const tmp = `${target}.tmp`;
  await writeFile(tmp, bytes);
  await rename(tmp, target);
  return target;
}

export interface AutoBackupOptions {
  client: PrismaClient;
  publicDir: string;
  dataDir: string;
  backupDir: string;
  /** مقدار BACKUP_KEY (هش v1 یا scryptenc v2) — همیشه در دسترس است */
  serverKeyHash: string;
  /**
   * رمزِ بازیابی‌شده از BACKUP_KEY فرمت v2 — بکاپ خودکار با «رمز» رمزگذاری
   * می‌شود تا پس از حذف BACKUP_KEY هم با رمزِ درست باز شود. کلید قدیمی
   * v1 رمز را ندارد و به‌صورت سازگار با همان رشتهٔ هش رمزگذاری می‌کند.
   */
  serverPassword?: string | null;
  retention: number;
  now?: Date;
}

/** اجرای یک بکاپ خودکار کامل، ذخیره، پاک‌سازی نسخه‌های قدیمی و ثبت وضعیت در تنظیمات.
 *
 * ایمنی:
 *  - قبل از نوشتن، فضای دیسک بررسی می‌شود؛ اگر آزاد کمتر از حد بحرانی
 *    (یا کمتر از ۲ برابر حجم بکاپ) باشد بکاپ تولید نمی‌شود و وضعیت
 *    «ناموفق: فضای دیسک» ثبت می‌شود — نسخهٔ ناقص/خراب به‌وجود نمی‌آید و
 *    هیچ فایل قبلی خودکار حذف نمی‌شود.
 *  - بعد از نوشتن، فایل با رمزگشایی + تطبیق sha256 همهٔ فایل‌ها verify می‌شود.
 */
export async function runAutoBackup(opts: AutoBackupOptions): Promise<string> {
  const now = opts.now ?? new Date();
  const cfg = await readSchedule(opts.client);
  // نسل v2: رمز بازیابی‌پذیر → رمزگذاری با رمز؛ نسل v1: با رشتهٔ هش
  const secret = opts.serverPassword ?? opts.serverKeyHash;
  try {
    const result = await buildBackup({
      client: opts.client,
      publicDir: opts.publicDir,
      dataDir: opts.dataDir,
      // بخش‌های منتخب زمان‌بندی — خالی/نامعتبر = همهٔ بخش‌ها (پیش‌فرض قدیمی)
      sectionKeys: cfg.sections.length > 0 ? cfg.sections : [...BACKUP_SECTION_KEYS],
      secret,
      keySource: 1,
      createdBy: "بکاپ خودکار",
      now,
    });

    // ── بررسی فضای دیسک پیش از نوشتن ──
    await mkdir(opts.backupDir, { recursive: true });
    let freeBytes = Infinity;
    try {
      const st = await statfs(opts.backupDir);
      freeBytes = st.bavail * st.bsize;
    } catch {
      /* statfs ناموفق — بررسی انجام نمی‌شود ولی بکاپ ادامه می‌کند */
    }
    const needBytes = Math.max(150 * 1024 * 1024, result.file.length * 2);
    if (freeBytes < needBytes) {
      const msg = `فضای دیسک کافی نیست (${Math.round(freeBytes / 1048576)}MB آزاد، ${Math.round(needBytes / 1048576)}MB لازم)`;
      log.error("backup-disk-full", { freeMb: Math.round(freeBytes / 1048576), needMb: Math.round(needBytes / 1048576) });
      await writeSchedule(opts.client, {
        ...cfg,
        lastRunAt: now.toISOString(),
        lastStatus: `ناموفق: ${msg}`,
      });
      bump("backupFailed");
      throw new Error(msg);
    }

    const name = `${AUTO_PREFIX}${backupStamp(now)}${BACKUP_FILE_EXT}`;
    await writeBackupFile(opts.backupDir, name, result.file);

    // ── صحت‌سنجی پس از نوشتن: رمزگشایی + تطبیق sha256 همهٔ فایل‌ها ──
    try {
      const { openBackup } = await import("./read");
      const { readFile } = await import("node:fs/promises");
      const written = new Uint8Array(await readFile(path.join(opts.backupDir, name)));
      openBackup(written, secret);
    } catch (e) {
      // فایل ناقص/خراب است — حذف و ثبت خطا؛ نسخه‌های قبلی دست‌نخورده می‌مانند
      await rm(path.join(opts.backupDir, name), { force: true }).catch(() => undefined);
      log.error("backup-verify-failed", { name });
      await writeSchedule(opts.client, {
        ...cfg,
        lastRunAt: now.toISOString(),
        lastStatus: `ناموفق: فایل بکاپ پس از نوشتن صحت‌سنجی نشد`,
      });
      bump("backupFailed");
      throw e;
    }

    await pruneBackups(opts.backupDir, AUTO_PREFIX, opts.retention);
    await writeSchedule(opts.client, {
      ...cfg,
      lastRunAt: now.toISOString(),
      lastStatus: "موفق",
      lastFile: name,
    });
    bump("backupSuccess");
    log.info("auto-backup-ok", {
      name,
      sizeKb: Math.round(result.file.length / 1024),
      tables: Object.keys(result.manifest.tables).length,
      files: result.manifest.files.length,
    });
    return name;
  } catch (e) {
    const message = e instanceof Error ? e.message : "خطای نامشخص";
    if (!message.startsWith("فضای دیسک") && !message.includes("صحت‌سنجی")) {
      await writeSchedule(opts.client, {
        ...cfg,
        lastRunAt: now.toISOString(),
        lastStatus: `ناموفق: ${message}`,
      });
    }
    bump("backupFailed");
    log.error("auto-backup-failed", { message });
    throw e;
  }
}
