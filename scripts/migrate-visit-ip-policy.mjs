#!/usr/bin/env bun
/**
 * ═══════════════════════════════════════════════════════════════════════
 *  Migration مستند: PageVisit نسخهٔ ۳ → نسخهٔ ۴ (سیاست IP فقط اعضا)
 * ═══════════════════════════════════════════════════════════════════════
 *
 * «چه چیزی تغییر می‌کند و چرا» (مستندسازی الزامی این migration):
 *
 *  قبل (نسخهٔ ۳):
 *    PageVisit(..., ip) — IP هر بازدید (مهمان و ربات هم) داخل ردیف بازدید
 *    ذخیره می‌شد تا در گزارش نمایش داده شود.
 *
 *  بعد (نسخهٔ ۴ — تصمیم صاحب سایت «حریم خصوصی»):
 *    + MemberIpLog(userId, ip, device, browser, firstSeenAt, lastSeenAt, hits)
 *      — فقط IP اعضای واردشده، تجمیع‌شده با کلید یکتا (بدون رشد خطی) و
 *      با نگهداری ۹۰ روزه (IP_RETENTION_DAYS در src/lib/member-ip.ts).
 *    − ستون ip از PageVisit حذف می‌شود؛ track-visit از این پس IP را در
 *      PageVisit نمی‌نویسد و فقط برای اعضا MemberIpLog را upsert می‌کند.
 *
 *  گام‌ها (همه idempotent — اجرای دوم بی‌اثر است):
 *    ۰) snapshot کامل فایل دیتابیس (VACUUM INTO) قبل از هر تغییری
 *    ۱) ساخت جدول MemberIpLog (DDL هم‌ارز Prisma)
 *    ۲) انتقال IP ردیف‌های «عضو» (userId پر) به MemberIpLog (یکتا+تجمیع)
 *    ۳) پاک کردن IP همهٔ ردیف‌های باقی‌مانده (مهمان و ربات)
 *    ۴) حذف ستون ip از PageVisit
 *    ۵) گزارش: چند IP منتقل/پاک شد + فهرست بکاپ‌های روی دیسک که ممکن است
 *       IP قدیمی داشته باشند (حذف نمی‌شوند — فقط گزارش)
 *
 *  اجرا (ترتیب الزامی):
 *    ۱) bun scripts/migrate-visit-ip-policy.mjs   ← همین اسکریپت
 *    ۲) bunx prisma db push                        ← هم‌گام‌سازی ایندکس‌ها
 *    ۳) bunx prisma generate && ری‌استارت سرور
 *
 *  بازگشت‌پذیری: snapshot کامل فایل در db/migrations-backup نگه داشته
 *  می‌شود؛ با جایگزینی فایل دیتابیس قابل بازگردانی است.
 */

import { mkdirSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { Database } from "bun:sqlite";

const DB_PATH = path.resolve("db/custom.db");
const SNAPSHOT_DIR = path.resolve("db/migrations-backup");

const db = new Database(DB_PATH);
const cols = db.prepare("PRAGMA table_info(PageVisit)").all().map((c) => c.name);

if (!cols.includes("visitorId")) {
  throw new Error("جدول PageVisit ساختار شناخته‌شده ندارد — ابتدا migrate-visit-analytics.mjs اجرا شود.");
}

/* ─── ۰) snapshot کامل فایل دیتابیس — قبل از هر تغییری ─── */
mkdirSync(SNAPSHOT_DIR, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const snapshotPath = path.join(SNAPSHOT_DIR, `custom-before-ip-policy-${stamp}.db`);
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='MemberIpLog'").get() || cols.includes("ip")) {
  db.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  console.log(`• snapshot کامل فایل دیتابیس → ${snapshotPath}`);
} else {
  console.log("• snapshot لازم نیست (مهاجرت قبلاً کامل شده است)");
}

/* ─── ۱) جدول MemberIpLog — DDL هم‌ارز schema.prisma ─── */
db.exec(`
  CREATE TABLE IF NOT EXISTS "MemberIpLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "device" TEXT NOT NULL DEFAULT 'unknown',
    "browser" TEXT NOT NULL DEFAULT 'other',
    "firstSeenAt" DATETIME NOT NULL,
    "lastSeenAt" DATETIME NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 1
  )
`);
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS "MemberIpLog_userId_ip_device_browser_key" ON "MemberIpLog"("userId","ip","device","browser")`);
db.exec(`CREATE INDEX IF NOT EXISTS "MemberIpLog_userId_idx" ON "MemberIpLog"("userId")`);
db.exec(`CREATE INDEX IF NOT EXISTS "MemberIpLog_lastSeenAt_idx" ON "MemberIpLog"("lastSeenAt")`);
console.log("• جدول MemberIpLog آماده است (کلید یکتا: userId+ip+device+browser)");

/* ─── ۲) انتقال IP اعضا (userId پر) — تجمیع‌شده و یکتا ─── */
let movedCombos = 0;
let movedRows = 0;
if (cols.includes("ip")) {
  const memberIps = db
    .prepare(
      `SELECT userId, ip, device, browser,
              MIN(createdAt) AS firstSeen, MAX(createdAt) AS lastSeen, COUNT(*) AS hits
       FROM PageVisit
       WHERE userId <> '' AND ip <> '' AND isBot = 0
       GROUP BY userId, ip, device, browser`
    )
    .all();
  const upsert = db.prepare(`
    INSERT INTO MemberIpLog (id, userId, ip, device, browser, firstSeenAt, lastSeenAt, hits)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(userId, ip, device, browser) DO UPDATE SET
      firstSeenAt = MIN(MemberIpLog.firstSeenAt, excluded.firstSeenAt),
      lastSeenAt = MAX(MemberIpLog.lastSeenAt, excluded.lastSeenAt),
      hits = hits + excluded.hits
  `);
  let cid = Date.now();
  for (const r of memberIps) {
    upsert.run(
      `mip${(cid++).toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      r.userId, r.ip, r.device ?? "unknown", r.browser ?? "other",
      r.firstSeen, r.lastSeen, r.hits
    );
    movedCombos++;
    movedRows += r.hits;
  }
  console.log(`• ${movedCombos} ترکیب (عضو+IP+دستگاه+مرورگر) از ${movedRows} ردیف بازدید به MemberIpLog منتقل شد`);

  /* ─── ۳) پاک کردن IP همهٔ ردیف‌های باقی‌مانده (مهمان + ربات) ─── */
  const info = db.prepare(`UPDATE PageVisit SET ip = '' WHERE ip <> ''`).run();
  console.log(`• IP ${info.changes} ردیف (مهمان/ربات/منتقل‌شده) از PageVisit پاک شد`);

  /* ─── ۴) حذف ستون ip ─── */
  try {
    db.exec(`ALTER TABLE PageVisit DROP COLUMN ip`);
    console.log("• ستون ip از PageVisit حذف شد");
  } catch (e) {
    // SQLite اجازه حذف ستونِ عضو ایندکس/کلید را نمی‌دهد — اینجا چنین چیزی نیست
    console.log("• حذف ستون ip ممکن نشد:", e.message);
  }
} else {
  console.log("• ستون ip از قبل حذف شده است — گام ۲ تا ۴ رد شد");
}

/* ─── گزارش پس از مهاجرت ─── */
const after = db.prepare("PRAGMA table_info(PageVisit)").all().map((c) => c.name);
const stats = db
  .prepare(
    `SELECT COUNT(*) AS rows,
            SUM(CASE WHEN isBot = 1 THEN 1 ELSE 0 END) AS bots,
            SUM(CASE WHEN referrer = 'legacy' THEN 1 ELSE 0 END) AS legacy
     FROM PageVisit`
  )
  .get();
const ipStats = db
  .prepare(
    `SELECT COUNT(*) AS combos,
            COUNT(DISTINCT userId) AS members,
            MIN(firstSeenAt) AS oldest,
            MAX(lastSeenAt) AS newest
     FROM MemberIpLog`
  )
  .get();
console.log(
  `• PageVisit: ${stats.rows} ردیف (${stats.bots} ربات، ${stats.legacy} دادهٔ قدیمی) — ستون‌ها: ${after.join(", ")}`
);
console.log(
  `• MemberIpLog: ${ipStats.combos} ترکیب IP برای ${ipStats.members} عضو` +
    (ipStats.oldest ? ` — از ${new Date(ipStats.oldest).toISOString()} تا ${new Date(ipStats.newest).toISOString()}` : "")
);

/* ─── ۵) فهرست بکاپ‌های روی دیسک که ممکن است IP قدیمی داشته باشند ─── */
const backupDirs = [
  path.resolve("db/auto-backups"),
  path.resolve("db/pre-restore"),
  path.resolve("backups"),
];
const oldBackups = [];
for (const dir of backupDirs) {
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (f.endsWith(".alpbak") || f.endsWith(".db")) oldBackups.push(path.join(dir, f));
  }
}
if (oldBackups.length) {
  console.log("\n⚠ این فایل‌های بکاپ ممکن است IP قدیمی داشته باشند (حذف نشدند — فقط گزارش):");
  for (const f of oldBackups) console.log(`   - ${f}`);
} else {
  console.log("\n• هیچ فایل بکاپ قدیمی روی دیسک پیدا نشد (پوشه‌های auto-backups/pre-restore/backups خالی‌اند)");
}

db.close();
console.log("\n✔ فاز ۱ تمام شد. حالا اجرا کنید:");
console.log("  bunx prisma db push");
console.log("  bunx prisma generate");
