import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { backupStamp, modelFields } from "./build";
import { openBackup } from "./read";
import { SCHEDULE_SETTING_KEY } from "./schedule";
import { isRestorableSettingKey } from "./setting-keys";
import { BACKUP_SECTIONS, resolveSections, type BackupSectionKey } from "./sections";

type Row = Record<string, unknown>;
type Delegate = {
  deleteMany(args: Record<string, never>): Promise<unknown>;
  createMany(args: { data: Row[] }): Promise<unknown>;
};

const SCALAR_TYPES = new Set(["String", "Int", "Float", "Boolean", "DateTime"]);
const CHUNK = 100;

type Opened = ReturnType<typeof openBackup>;

export interface RestoreInput {
  client: PrismaClient;
  publicDir: string;
  /** ریشهٔ دادهٔ پایدار (مدارک کاربران و…) — کنار دیتابیس */
  dataDir: string;
  /** فایل بکاپ (رمزگذاری‌شده) */
  file: Uint8Array;
  /** secret فایل بکاپ (رمز دستی یا کلید سرور) */
  secret: string;
  /** بخش‌های انتخابی؛ خالی = همهٔ بخش‌های موجود در بکاپ */
  sectionKeys: string[];
  /** بکاپ ایمنی از وضعیت فعلی؛ در صورت خطا برای بازگشت استفاده می‌شود */
  safety: { file: Uint8Array; secret: string };
}

export interface RestoreResult {
  sections: BackupSectionKey[];
  rows: Record<string, number>;
  files: number;
  /** جداولی که در بکاپِ قدیمی نبودند و دست‌نخورده رها شدند */
  skipped: string[];
}

/**
 * فیلتر ردیف‌های Setting هنگام ریستور — همان whitelist ساخت (setting-keys.ts)
 * به‌جز کلید زمان‌بندی بکاپ خودکار که با مقدار فعلی سرور حفظ می‌شود.
 * کلیدهای قدیمی/حذف‌شده (مثل shortDescription/fullDescription تب «توضیحات»)
 * از بکاپ‌های قدیمی هم رد می‌شوند و با deleteMany از دیتابیس پاک می‌مانند.
 */

/** تبدیل یک ردیف بکاپ به داده‌های قابل نوشتن با اسکیمای فعلی (فیلدهای ناشناخته حذف، فیلدهای جدید پیش‌فرض Prisma). */
function coerceRow(row: Row, fields: Record<string, string>): Row {
  const out: Row = {};
  for (const [name, type] of Object.entries(fields)) {
    if (!SCALAR_TYPES.has(type) || !(name in row)) continue;
    const value = row[name];
    if (value === null || value === undefined) out[name] = null;
    else if (type === "DateTime") out[name] = new Date(value as string);
    else out[name] = value;
  }
  return out;
}

function assertInside(root: string, target: string) {
  const r = path.resolve(root) + path.sep;
  if (!path.resolve(target).startsWith(r)) throw new Error("مسیر فایل در بکاپ معتبر نیست.");
}

async function applyDatabase(client: PrismaClient, opened: Opened, sections: BackupSectionKey[]) {
  const defs = resolveSections(sections);
  const models = [...new Set(defs.flatMap((s) => s.models))];
  const skipped: string[] = [];
  await client.$transaction(
    async (tx) => {
      const host = tx as unknown as Record<string, Delegate>;
      const keepSchedule = models.includes("setting")
        ? await tx.setting.findUnique({ where: { key: SCHEDULE_SETTING_KEY } })
        : null;
      for (const model of models) {
        const rows = opened.tables[model];
        if (!rows) {
          // بکاپ‌های قدیمی‌تر که این جدول را در بخش نداشتند — جدول دست‌نخورده
          // رها می‌شود تا ریستور بخشی از بکاپ قدیمی با خطا متوقف نشود.
          skipped.push(model);
          continue;
        }
        const fields = modelFields(model);
        const data = rows
          .filter((r) => !(model === "setting" && r.key === SCHEDULE_SETTING_KEY))
          .filter((r) => !(model === "setting" && typeof r.key === "string" && !isRestorableSettingKey(r.key)))
          .map((r) => {
            const out = coerceRow(r, fields);
            // اصلاحیهٔ بند ۱۰ — بکاپ‌های قدیمی: ستون price ندارند (قیمت دوگانه بود).
            // اگر price غایب/صفر است و priceGuest موجود، از priceGuest پر می‌شود؛
            // بکاپ‌های جدید priceGuest ندارند و دست‌نخورده می‌مانند.
            if (model === "program" && !(Number(out.price) > 0) && r.priceGuest != null) {
              out.price = r.priceGuest;
            }
            return out;
          });
        await host[model].deleteMany({});
        for (let i = 0; i < data.length; i += CHUNK) {
          await host[model].createMany({ data: data.slice(i, i + CHUNK) });
        }
      }
      if (keepSchedule) {
        await tx.setting.upsert({
          where: { key: SCHEDULE_SETTING_KEY },
          update: { value: keepSchedule.value, updatedAt: keepSchedule.updatedAt },
          create: { key: SCHEDULE_SETTING_KEY, value: keepSchedule.value, updatedAt: keepSchedule.updatedAt },
        });
      }
    },
    { timeout: 120_000, maxWait: 10_000 }
  );
  if (skipped.length > 0) console.warn("[restore] جداول غایب در بکاپ (دست‌نخورده ماندند):", skipped.join("، "));
  return skipped;
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** جایگزینی کامل پوشهٔ هر بخش با نسخهٔ بکاپ؛ پوشهٔ قبلی تا پایان موفق نگه داشته می‌شود. */
async function applyFiles(
  publicDir: string,
  dataDir: string,
  opened: Opened,
  sections: BackupSectionKey[],
  stamp: string
): Promise<number> {
  const defs = resolveSections(sections);
  const dirs = [...new Set(defs.flatMap((s) => s.dirs))];
  const dataDirs = [...new Set(defs.flatMap((s) => s.dataDirs))];
  const swapped: { target: string; old: string | null }[] = [];
  let written = 0;

  /** تعویض یک پوشه در ریشهٔ داده (public یا data) از روی فایل‌های manifest. */
  const swapDir = async (root: string, dir: string, sourcePrefix: string) => {
    const target = path.join(root, dir);
    assertInside(root, target);
    let old: string | null = null;
    if (await exists(target)) {
      old = `${target}.restore-old-${stamp}`;
      await rename(target, old);
    }
    swapped.push({ target, old });
    const entries = opened.manifest.files.filter((f) => f.source.startsWith(`${sourcePrefix}${dir}/`));
    for (const f of entries) {
      const rel = f.source.slice(sourcePrefix.length);
      if (rel.includes("..") || rel.includes("\\") || path.isAbsolute(rel)) throw new Error("مسیر فایل در بکاپ معتبر نیست.");
      const dest = path.join(root, rel);
      assertInside(root, dest);
      await mkdir(path.dirname(dest), { recursive: true });
      const bytes = opened.entries[f.path];
      if (!bytes) throw new Error(`فایل ${f.path} در بکاپ نیست.`);
      await writeFile(dest, bytes);
      written++;
    }
  };

  try {
    for (const dir of dirs) await swapDir(publicDir, dir, "public/");
    for (const dir of dataDirs) await swapDir(dataDir, dir, "data/");
  } catch (e) {
    for (const s of swapped.reverse()) {
      await rm(s.target, { recursive: true, force: true });
      if (s.old) await rename(s.old, s.target);
    }
    throw e;
  }
  for (const s of swapped) if (s.old) await rm(s.old, { recursive: true, force: true });
  return written;
}

async function applyBackup(
  input: { client: PrismaClient; publicDir: string; dataDir: string },
  opened: Opened,
  sections: BackupSectionKey[],
  stamp: string
) {
  const skipped = await applyDatabase(input.client, opened, sections);
  const files = await applyFiles(input.publicDir, input.dataDir, opened, sections, stamp);
  return { files, skipped };
}

/**
 * ریستور کامل یا انتخابی. اگر هر مرحله‌ای خطا بدهد، وضعیت قبلی از بکاپ ایمنی برگردانده می‌شود.
 */
export async function restoreBackup(input: RestoreInput): Promise<RestoreResult> {
  const opened = openBackup(input.file, input.secret);
  const available = opened.manifest.sections as BackupSectionKey[];
  const requested = input.sectionKeys.length > 0 ? input.sectionKeys : available;
  const sections = BACKUP_SECTIONS.map((s) => s.key).filter(
    (k) => requested.includes(k) && available.includes(k)
  ) as BackupSectionKey[];
  if (sections.length === 0) throw new Error("بخشی از بکاپ برای ریستور انتخاب نشده است.");

  const safety = openBackup(input.safety.file, input.safety.secret);
  const stamp = backupStamp(new Date());
  const ctx = { client: input.client, publicDir: input.publicDir, dataDir: input.dataDir };

  try {
    const { files, skipped } = await applyBackup(ctx, opened, sections, stamp);
    const rows: Record<string, number> = {};
    for (const s of resolveSections(sections)) for (const m of s.models) rows[m] = opened.tables[m]?.length ?? 0;
    return { sections, rows, files, skipped };
  } catch (e) {
    const reason = e instanceof Error ? e.message : "خطای نامشخص";
    try {
      await applyBackup(ctx, safety, safety.manifest.sections as BackupSectionKey[], `${stamp}-rollback`);
    } catch (rollbackError) {
      const again = rollbackError instanceof Error ? rollbackError.message : "";
      throw new Error(`ریستور ناموفق بود (${reason}) و بازگردانی وضعیت قبلی هم با خطا مواجه شد (${again}).`);
    }
    throw new Error(`ریستور ناموفق بود و وضعیت قبلی بازگردانده شد. (${reason})`);
  }
}
