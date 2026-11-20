import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { strToU8, zipSync } from "fflate";
import { encryptBackup, type BackupKeySource } from "./crypto";
import { isBackupableSettingKey } from "./setting-keys";
import { BACKUP_SECTIONS, resolveSections } from "./sections";

export const BACKUP_FORMAT = "alpnavardan-backup";
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  createdAt: string;
  createdBy: string;
  sections: string[];
  tables: Record<string, { model: string; count: number; fields: Record<string, string>; file: string }>;
  files: { path: string; source: string; size: number; sha256: string }[];
}

type Row = Record<string, unknown>;
type Delegate = { count(): Promise<number>; findMany(): Promise<Row[]> };

/**
 * فیلتر ردیف‌های هر جدول — در حال حاضر فقط Setting پالایش می‌شود.
 *
 * whitelist کلیدها در «setting-keys.ts» نگه‌داری می‌شود: تنظیمات هویت سایت
 * (SITE_SETTING_KEYS) + زمان‌بندی بکاپ خودکار + کلیدهای پنل‌های دیگر
 * (نوع ارسال پیام‌ها/قالب ایمیل، ایمیل و SMS، دسته‌بندی‌ها، صفحهٔ اصلی،
 * رسانه‌ها، قالب مدارک، کلید OWM). کلیدهای runtime (کش هواشناسی،
 * نشانگرهای زمان اجرا) و کلیدهای قدیمی حذف‌شده داخل بکاپ نمی‌آیند.
 */
function filterRows(model: string, rows: Row[]): Row[] {
  if (model !== "setting") return rows;
  return rows.filter((r) => typeof r.key === "string" && isBackupableSettingKey(r.key));
}

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

const modelName = (delegate: string) => delegate.charAt(0).toUpperCase() + delegate.slice(1);

/** نوع هر فیلد از اسکیمای Prisma — در manifest ذخیره می‌شود تا ریستور به تغییرات آینده اسکیما مقاوم بماند. */
export function modelFields(delegate: string): Record<string, string> {
  const model = Prisma.dmmf.datamodel.models.find((m) => m.name === modelName(delegate));
  if (!model) throw new Error(`Unknown model: ${delegate}`);
  return Object.fromEntries(model.fields.map((f) => [f.name, f.type]));
}

/** تراکنش واحد برای عکس فوری سازگار از همهٔ جداول (SQLite). */
export function snapshotTables(client: PrismaClient, models: string[]): Promise<Record<string, Row[]>> {
  return client.$transaction(
    async (tx) => {
      const host = tx as unknown as Record<string, Delegate>;
      const out: Record<string, Row[]> = {};
      for (const m of models) out[m] = await host[m].findMany();
      return out;
    },
    { timeout: 60_000, maxWait: 10_000 }
  );
}

export function countRows(client: PrismaClient, models: string[]): Promise<Record<string, number>> {
  return client.$transaction(
    async (tx) => {
      const host = tx as unknown as Record<string, Delegate>;
      const out: Record<string, number> = {};
      for (const m of models) out[m] = await host[m].count();
      return out;
    },
    { timeout: 60_000, maxWait: 10_000 }
  );
}

async function listFiles(publicDir: string, rel: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(path.join(publicDir, rel), { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  const out: string[] = [];
  for (const entry of entries) {
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await listFiles(publicDir, child)));
    else if (entry.isFile()) out.push(child);
  }
  return out;
}

export async function collectFiles(publicDir: string, dirs: string[]): Promise<string[]> {
  const all = new Set<string>();
  for (const dir of dirs) for (const f of await listFiles(publicDir, dir)) all.add(f);
  return [...all].sort();
}

export interface BuildBackupInput {
  client: PrismaClient;
  /** مسیر پوشهٔ public (منبع فایل‌ها) */
  publicDir: string;
  /** مسیر پوشهٔ دادهٔ پایدار (مدارک کاربران و…) — کنار دیتابیس */
  dataDir: string;
  sectionKeys: string[];
  /** رمز مدیر (keySource=0) یا کلید سرور (keySource=1) */
  secret: string;
  keySource?: BackupKeySource;
  createdBy: string;
  now?: Date;
}

export interface BuildBackupResult {
  file: Buffer;
  manifest: BackupManifest;
  /** مهر زمانی یکتا برای نام‌گذاری فایل: YYYYMMDD-HHMMSS */
  stamp: string;
  scope: "full" | "partial";
}

export function backupStamp(now: Date): string {
  return now.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
}

/** ساخت بکاپ: JSON هر جدول + فایل‌های آپلودی داخل zip، سپس رمزگذاری AES-256-GCM. */
export async function buildBackup(input: BuildBackupInput): Promise<BuildBackupResult> {
  const sections = resolveSections(input.sectionKeys);
  if (sections.length === 0) throw new Error("هیچ بخشی برای بکاپ انتخاب نشده است.");
  const models = [...new Set(sections.flatMap((s) => s.models))];
  const dirs = [...new Set(sections.flatMap((s) => s.dirs))];
  const dataDirs = [...new Set(sections.flatMap((s) => s.dataDirs))];
  const now = input.now ?? new Date();

  const tables = await snapshotTables(input.client, models);
  const relFiles = await collectFiles(input.publicDir, dirs);
  const relDataFiles = await collectFiles(input.dataDir, dataDirs);

  const entries: Record<string, Uint8Array> = {};
  const manifestTables: BackupManifest["tables"] = {};
  for (const m of models) {
    const rows = filterRows(m, tables[m]);
    const file = `db/${m}.json`;
    entries[file] = strToU8(JSON.stringify(rows));
    manifestTables[m] = { model: modelName(m), count: rows.length, fields: modelFields(m), file };
  }

  const manifestFiles: BackupManifest["files"] = [];
  for (const rel of relFiles) {
    const bytes = new Uint8Array(await readFile(path.join(input.publicDir, rel)));
    const zipPath = `files/${rel}`;
    entries[zipPath] = bytes;
    manifestFiles.push({ path: zipPath, source: `public/${rel}`, size: bytes.length, sha256: sha256(bytes) });
  }
  // فایل‌های فضای خصوصی (مدارک) — همان ساختار zip، با مبدأ «data/» در manifest
  for (const rel of relDataFiles) {
    const bytes = new Uint8Array(await readFile(path.join(input.dataDir, rel)));
    const zipPath = `files/${rel}`;
    entries[zipPath] = bytes;
    manifestFiles.push({ path: zipPath, source: `data/${rel}`, size: bytes.length, sha256: sha256(bytes) });
  }

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: now.toISOString(),
    createdBy: input.createdBy,
    sections: sections.map((s) => s.key),
    tables: manifestTables,
    files: manifestFiles,
  };
  entries["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));

  const zipped = zipSync(entries, { level: 6 });
  const file = encryptBackup(zipped, input.secret, input.keySource ?? 0);
  const scope = sections.length === BACKUP_SECTIONS.length ? "full" : "partial";
  return { file, manifest, stamp: backupStamp(now), scope };
}
