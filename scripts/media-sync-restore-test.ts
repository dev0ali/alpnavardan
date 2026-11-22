/**
 * تست یکپارچهٔ سناریوی کاربر: بکاپی که فایلِ بی‌رکورد دارد (مثل
 * mountain-training-team.jpg) → ریستور → همگام‌سازی خودکار رسانه‌ها.
 * همه‌چیز در سندباکس موقت — دیتابیس و فایل‌های اصلی دست نمی‌خورند.
 *
 * Run: node --import tsx scripts/media-sync-restore-test.ts
 */
import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { buildBackup } from "../src/lib/backup/build";
import { restoreBackup } from "../src/lib/backup/restore";
import { syncMediaLibrary } from "../src/lib/media-sync";

const PROJECT = process.cwd();
const SANDBOX = path.join("/tmp", `media-sync-test-${Date.now()}`);
const DB_PATH = path.join(SANDBOX, "custom.db");
const PUBLIC_DIR = path.join(SANDBOX, "public");
const DATA_DIR = path.join(SANDBOX, "data");
const PASSWORD = "sync-test-pass-123";

const DRIFT_FILE = "uploads/media/2026-11/mountain-training-team.jpg";

function clientFor(dbPath: string) {
  return new PrismaClient({ datasources: { db: { url: `file:${dbPath.replace(/\\/g, "/")}` } } });
}

async function main() {
  await mkdir(SANDBOX, { recursive: true });
  // کپی دیتابیس همراه WAL/SHM — بدون اینها داده‌های اخیر (داخل wal) گم می‌شوند
  await copyFile(path.join(PROJECT, "db", "custom.db"), DB_PATH);
  for (const ext of ["-wal", "-shm"]) {
    try {
      await copyFile(path.join(PROJECT, `db/custom.db${ext}`), `${DB_PATH}${ext}`);
    } catch {
      /* فایل ممکن است وجود نداشته باشد */
    }
  }
  await cp(path.join(PROJECT, "public", "uploads"), path.join(PUBLIC_DIR, "uploads"), { recursive: true });
  await mkdir(path.join(DATA_DIR, "uploads", "docs"), { recursive: true });

  const client = clientFor(DB_PATH);

  // ۱) ساخت drift مثل سناریوی کاربر: رکورد mountain-training-team حذف، فایل می‌ماند
  const before = await client.galleryImage.findFirst({ where: { url: `/${DRIFT_FILE}` } });
  if (!before) throw new Error("رکورد فایل تست در دیتابیس نیست");
  await client.galleryImage.delete({ where: { id: before.id } });
  console.log("1) drift ساخته شد: فایل روی دیسک هست، رکورد حذف شد");

  // ۲) بکاپ کامل با همین drift
  const backup = await buildBackup({
    client,
    publicDir: PUBLIC_DIR,
    dataDir: DATA_DIR,
    sectionKeys: ["media", "settings"],
    secret: PASSWORD,
    createdBy: "sync-test",
  });
  console.log("2) بکاپ ساخته شد:", (backup.file.length / 1024).toFixed(0), "KB | بخش‌ها:", backup.manifest.sections.join("، "));

  // ۳) وضعیت فعلی سندباکس را خراب‌تر کن: کل کتابخانه رسانه پاک شود
  await client.galleryImage.deleteMany({});
  await rm(path.join(PUBLIC_DIR, "uploads", "media"), { recursive: true, force: true });
  console.log("3) وضعیت فعلی: کتابخانه و فایل‌های media پاک شدند");

  // ۴) ریستور — فایل‌ها و رکوردها از بکاپ برمی‌گردند (رکورد mountain-training همچنان غایب)
  const restored = await restoreBackup({
    client,
    publicDir: PUBLIC_DIR,
    dataDir: DATA_DIR,
    file: backup.file,
    secret: PASSWORD,
    sectionKeys: [],
    safety: { file: backup.file, secret: PASSWORD },
  });
  const rowsAfterRestore = await client.galleryImage.count();
  console.log("4) ریستور شد: بخش‌ها:", restored.sections.join("، "), "| فایل‌ها:", restored.files, "| رکوردها:", rowsAfterRestore);

  // ۵) همان کاری که مسیر API بعد از ریستور می‌کند: syncMediaLibrary
  const sync = await syncMediaLibrary(client);
  console.log("5) همگام‌سازی خودکار: added =", sync.added.length, "| removed =", sync.removed.length, "| errors:", sync.errors.length);
  for (const a of sync.added) console.log("   + ثبت شد:", a.url, "→ پوشه:", (await client.galleryImage.findFirst({ where: { url: a.url } }))?.folder);

  // ۶) نتیجهٔ نهایی
  const finalCount = await client.galleryImage.count();
  const healed = await client.galleryImage.findFirst({ where: { url: `/${DRIFT_FILE}` } });
  const ok = Boolean(healed) && sync.added.length === 1 && sync.removed.length === 0 && sync.errors.length === 0;
  console.log("6) نتیجه: رکورد فایل drift دوباره ساخته شد:", Boolean(healed), "| رکوردها:", finalCount);
  console.log(ok ? "✅ PASS — ریستور رسانه‌ها هم فایل و هم رکورد را برمی‌گرداند و sync ناهمخوانی را شفا می‌دهد" : "❌ FAIL");

  await client.$disconnect();
  await rm(SANDBOX, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
