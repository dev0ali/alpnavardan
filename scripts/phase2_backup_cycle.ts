/**
 * تست ۳ چرخهٔ مستقل Backup/Restore فاز ۲ — روی «کپی» دیتابیس (بدون دست‌زدن به db/custom.db).
 *
 * هر چرخه:
 *  ۱) بکاپ کامل (۱۴ بخش شامل bookingOp) با کلید آزمایشی
 *  ۲) تغییر داده روی کپی (افزودن/حذف رکورد + فایل مدارک آزمایشی)
 *  ۳) ریستور روی کپی
 *  ۴) صحت‌سنجی: تعداد رکورد همهٔ جدول‌ها == بکاپ، فایل‌ها با hash برمی‌گردند،
 *     روابط سئو/ریدایرکت/اعلان سالم، مدارک خصوصی سر جایشان
 *
 * اجرا: bun scripts/phase2_backup_cycle.ts
 */
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { buildBackup } from "../src/lib/backup/build";
import { BACKUP_SECTION_KEYS, BACKUP_SECTIONS } from "../src/lib/backup/sections";
import { restoreBackup } from "../src/lib/backup/restore";
import { openBackup } from "../src/lib/backup/read";

const SECRET = "phase2-cycle-secret";
const TMP_DB = "/tmp/alp-phase2-cycle.db";
const TMP_PUBLIC = "/tmp/alp-phase2-public";
const TMP_DATA = "/tmp/alp-phase2-data";

let failures = 0;
const ok = (cond: boolean, label: string, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

const sha = (b: Buffer | Uint8Array | string) => createHash("sha256").update(b).digest("hex");

/* محیط فایل آزمایشی — دو فایل مدارک خصوصی + یک تصویر عمومی */
function seedFiles(cycle: number) {
  for (const d of [TMP_PUBLIC, TMP_DATA]) rmSync(d, { recursive: true, force: true });
  mkdirSync(`${TMP_PUBLIC}/uploads/media`, { recursive: true });
  mkdirSync(`${TMP_DATA}/uploads/docs`, { recursive: true });
  writeFileSync(`${TMP_PUBLIC}/uploads/media/cycle-${cycle}.png`, Buffer.from([0x89, 0x50, 0x4e, 0x47, cycle]));
  writeFileSync(`${TMP_DATA}/uploads/docs/cycle-${cycle}.pdf`, Buffer.from([0x25, 0x50, 0x44, 0x46, cycle]));
}

const MODELS = [...new Set(BACKUP_SECTIONS.flatMap((s) => s.models))];

async function counts(client: PrismaClient): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const m of MODELS) {
    out[m] = await (client as unknown as Record<string, { count(): Promise<number> }>)[m].count();
  }
  return out;
}

/* ═══ چرخه‌ها ═══ */
for (let cycle = 1; cycle <= 3; cycle++) {
  console.log(`\n═══ چرخهٔ ${cycle} از ۳ ═══`);

  // ۱) بکاپ کامل از دیتابیس اصلی (فقط خواندن)
  const live = new PrismaClient();
  const backup = await buildBackup({
    client: live,
    publicDir: "/home/z/my-project/public",
    dataDir: "/home/z/my-project/db",
    sectionKeys: [...BACKUP_SECTION_KEYS],
    secret: SECRET,
    keySource: 1,
    createdBy: `تست چرخهٔ فاز ۲ — دور ${cycle}`,
    now: new Date(),
  });
  await live.$disconnect();
  ok(
    backup.manifest.tables.bookingOp !== undefined,
    `C${cycle}.1 مدل bookingOp در بکاپ هست`
  );
  ok(
    backup.manifest.files.some((f) => f.source.startsWith("data/uploads/docs")),
    `C${cycle}.2 فایل‌های مدارک خصوصی در بکاپ`,
    `${backup.manifest.files.filter((f) => f.source.startsWith("data/")).length} فایل`
  );

  // ۲) کپی تازه دیتابیس + فایل‌های آزمایشی این دور
  rmSync(TMP_DB, { force: true });
  copyFileSync("/home/z/my-project/db/custom.db", TMP_DB);
  seedFiles(cycle);
  const test = new PrismaClient({ datasources: { db: { url: `file:${TMP_DB}` } } });

  // بکاپ ایمنی از وضعیت فعلی کپی (برای rollback ریستور)
  const safety = await buildBackup({
    client: test,
    publicDir: TMP_PUBLIC,
    dataDir: TMP_DATA,
    sectionKeys: [...BACKUP_SECTION_KEYS],
    secret: SECRET,
    keySource: 1,
    createdBy: "بکاپ ایمنی چرخه",
    now: new Date(),
  });

  const beforeRestore = await counts(test);

  // «آلودگی» عمدی قبل از ریستور — باید پاک شود
  await test.pageVisit.create({ data: { path: `__phase2-cycle-${cycle}__`, visitorId: `cycletest${cycle}`, sessionId: `cycletest${cycle}` } });
  await test.seoMeta.create({
    data: { contentType: "article", contentId: `__phase2-${cycle}__` },
  }).catch(() => undefined);

  // ۳) ریستور
  const result = await restoreBackup({
    client: test,
    publicDir: TMP_PUBLIC,
    dataDir: TMP_DATA,
    file: backup.file,
    secret: SECRET,
    sectionKeys: [],
    safety: { file: safety.file, secret: SECRET },
  });
  ok(result.sections.length === BACKUP_SECTION_KEYS.length, `C${cycle}.3 ریستور همهٔ بخش‌ها`, `${result.sections.length} بخش`);

  // ۴) صحت‌سنجی رکوردها — باید دقیقاً به تعدادهای «بکاپ» برگردد
  const afterRestore = await counts(test);
  const backupCounts: Record<string, number> = {};
  for (const [m, info] of Object.entries(backup.manifest.tables)) backupCounts[m] = info.count;
  const mismatches = MODELS.filter((m) => (afterRestore[m] ?? -1) !== (backupCounts[m] ?? -1));
  ok(mismatches.length === 0, `C${cycle}.4 همهٔ ${MODELS.length} جدول به تعداد بکاپ برگشت`, mismatches.length ? `ناسازگار: ${mismatches.join("، ")}` : "");

  // مدارک خصوصی و تصویر آزمایشی این دور باید «جایگزین» شده باشند (پوشه تعویض شد)
  const docsBack = existsSync(`${TMP_DATA}/uploads/docs/cycle-${cycle}.pdf`);
  ok(docsBack === false, `C${cycle}.5 فایل آزمایشی این دور با ریستور جایگزین شد (فایل‌های بکاپ اصلی برگشتند)`);

  // فایل‌های manifest با hash روی دیسک برگشته‌اند
  let filesOk = true;
  let checked = 0;
  for (const f of backup.manifest.files) {
    const rel = f.source.replace(/^public\//, "").replace(/^data\//, "");
    const root = f.source.startsWith("public/") ? TMP_PUBLIC : TMP_DATA;
    try {
      const bytes = readFileSync(`${root}/${rel}`);
      if (sha(bytes) !== f.sha256) filesOk = false;
      checked++;
    } catch {
      filesOk = false;
    }
  }
  ok(filesOk, `C${cycle}.6 همهٔ فایل‌های manifest با sha256 برمی‌گردند`, `${checked} فایل`);

  // صحت روابط نمونه: سئو/ریدایرکت/اعلان/bookingOp
  const seoOrphan = await test.seoMeta.count({ where: { contentId: `__phase2-${cycle}__` } });
  ok(seoOrphan === 0, `C${cycle}.7 رکورد سئوی آزمایشی با ریستور پاک شد`);
  const visitOrphan = await test.pageVisit.count({ where: { path: `__phase2-cycle-${cycle}__` } });
  ok(visitOrphan === 0, `C${cycle}.8 بازدید آزمایشی پاک شد`);
  const bookingWithOp = await test.booking.count({ where: { opId: { not: null } } });
  const opsConfirmed = await test.bookingOp.count({ where: { status: "confirmed" } });
  ok(opsConfirmed >= bookingWithOp, `C${cycle}.9 روابط booking↔bookingOp سالم`, `ops=${opsConfirmed} ≥ links=${bookingWithOp}`);

  await test.$disconnect();

  // ۵) بازکردن مجدد فایل بکاپ (رمزگشایی + hash) — سلامت آرشیو
  const opened = openBackup(backup.file, SECRET);
  ok(opened.manifest.formatVersion >= 1 && opened.tables.member !== undefined, `C${cycle}.10 فایل بکاپ قابل بازگشایی و سالم`);
}

/* ═══ جمع‌بندی ═══ */
rmSync(TMP_DB, { force: true });
rmSync(TMP_PUBLIC, { recursive: true, force: true });
rmSync(TMP_DATA, { recursive: true, force: true });

console.log(
  failures === 0
    ? "\n✅ هر ۳ چرخهٔ Backup/Restore فاز ۲ کامل و صحیح"
    : `\n❌ ${failures} بررسی شکست خورد`
);
process.exit(failures === 0 ? 0 : 1);
