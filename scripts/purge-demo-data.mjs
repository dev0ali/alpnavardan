#!/usr/bin/env bun
/**
 * ═══════════════════════════════════════════════════════════════════════
 *  پاک‌سازی داده‌های دمو و آزمایشی — بخش ۱ بازسازی گزارش بازدید
 * ═══════════════════════════════════════════════════════════════════════
 *
 * سیاست (دستور صاحب سایت — ۲۰۲۶-۱۱-۰۵):
 *  حذف قطعی:
 *   ۱) ردیف‌های PageVisit با visitorId یا userId دارای پیشوند «demo-»
 *   ۲) ردیف‌های MemberIpLog همان userIdها
 *   ۳) ردیف‌های آزمایشی با معیار دقیق:
 *      - actor = 'ادمین آزمایشی'
 *      - path IN ('gear-test', 'not-a-real-page')
 *      - پالس تست خودکار مهمان: ۵ ردیفِ بازدیدکنندهٔ lg-g:e191fb5bbf272c23efd8
 *        در دقیقهٔ 2026-11-01T04:26 (زمان UTC ثبت) — فهرست و سپس حذف
 *  ممنوع الحذف: ردیف‌های referrer='legacy' بجز موارد بالا (فعلاً می‌مانند)
 *  بکاپ‌ها و snapshotها دست نمی‌خورند — فقط گزارشِ وجود دمو.
 *
 *  گام ۰) snapshot کامل فایل دیتابیس زنده (VACUUM INTO)
 *  گام ۱) حذف + شمارش به تفکیک معیار
 *  گام ۲) تأیید نهایی: demo- = 0 + شمارش legacy باقی‌مانده
 */
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

const DB = "/home/z/my-project/db/custom.db";
const SNAP_DIR = "/home/z/my-project/db/migrations-backup";
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const snapshot = path.join(SNAP_DIR, `custom-before-demo-purge-${stamp}.db`);

mkdirSync(SNAP_DIR, { recursive: true });
const db = new Database(DB);

/* ─── گام ۰) snapshot کامل ─── */
db.exec(`VACUUM INTO '${snapshot.replace(/'/g, "''")}'`);
console.log(`• snapshot کامل دیتابیس زنده → ${snapshot}`);

const n = (sql) => db.prepare(sql).get()?.c ?? 0;
const before = {
  total: n("SELECT COUNT(*) c FROM PageVisit"),
  demoVisitor: n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%'"),
  demoUser: n("SELECT COUNT(*) c FROM PageVisit WHERE userId LIKE 'demo-%'"),
  testAdmin: n("SELECT COUNT(*) c FROM PageVisit WHERE actor = 'ادمین آزمایشی'"),
  testPaths: n("SELECT COUNT(*) c FROM PageVisit WHERE path IN ('gear-test','not-a-real-page')"),
  legacy: n("SELECT COUNT(*) c FROM PageVisit WHERE referrer = 'legacy'"),
};
console.log("قبل:", JSON.stringify(before));

/* ─── فهرست پالس تست (گزارش پیش از حذف — خواستهٔ صاحب سایت) ─── */
console.log("\n─── فهرست ردیف‌های تست خودکار هم‌زمان (دقیقهٔ 2026-11-01T04:26 UTC) ───");
const burst = db.prepare(`
  SELECT id, path, visitorId, datetime(createdAt/1000,'unixepoch') t FROM PageVisit
  WHERE visitorId = 'lg-g:e191fb5bbf272c23efd8'
    AND createdAt BETWEEN strftime('%s','2026-11-01T04:26:00')*1000 AND strftime('%s','2026-11-01T04:26:59')*1000
  ORDER BY createdAt`).all();
for (const r of burst) console.log(`  [${r.id.slice(0, 10)}…] ${r.t} UTC · /${r.path} · ${r.visitorId}`);
console.log(`  → ${burst.length} ردیف`);

/* ─── گام ۱) حذف با معیار دقیق ─── */
db.exec("BEGIN");
const del = (label, sql) => {
  const c = db.prepare(sql).run().changes;
  console.log(`حذف ${label}: ${c}`);
  return c;
};
const r1 = del("PageVisit demo- (visitorId/userId)", `
  DELETE FROM PageVisit WHERE visitorId LIKE 'demo-%' OR userId LIKE 'demo-%'`);
const r2 = del("MemberIpLog demo-", `
  DELETE FROM MemberIpLog WHERE userId LIKE 'demo-%'`);
const r3 = del("actor='ادمین آزمایشی'", `
  DELETE FROM PageVisit WHERE actor = 'ادمین آزمایشی'`);
const r4 = del("path gear-test / not-a-real-page", `
  DELETE FROM PageVisit WHERE path IN ('gear-test','not-a-real-page')`);
const r5 = del("پالس تست ۲۰۲۶-۱۱-۰۱ ۰۴:۲۶ (مهمان تست)", `
  DELETE FROM PageVisit WHERE visitorId = 'lg-g:e191fb5bbf272c23efd8'
    AND createdAt BETWEEN strftime('%s','2026-11-01T04:26:00')*1000 AND strftime('%s','2026-11-01T04:26:59')*1000`);
db.exec("COMMIT");

/* ─── گام ۲) تأیید نهایی ─── */
const after = {
  total: n("SELECT COUNT(*) c FROM PageVisit"),
  demoVisitor: n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%'"),
  demoUser: n("SELECT COUNT(*) c FROM PageVisit WHERE userId LIKE 'demo-%'"),
  demoAnywhere: n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%' OR userId LIKE 'demo-%' OR actor LIKE '%demo%'"),
  demoIp: n("SELECT COUNT(*) c FROM MemberIpLog WHERE userId LIKE 'demo-%' OR id LIKE 'demo-%'"),
  testAdmin: n("SELECT COUNT(*) c FROM PageVisit WHERE actor = 'ادمین آزمایشی'"),
  testPaths: n("SELECT COUNT(*) c FROM PageVisit WHERE path IN ('gear-test','not-a-real-page')"),
  legacy: n("SELECT COUNT(*) c FROM PageVisit WHERE referrer = 'legacy'"),
  bots: n("SELECT COUNT(*) c FROM PageVisit WHERE isBot = 1"),
};
console.log("\nبعد:", JSON.stringify(after));
console.log(`\nجمع حذف‌شده: PageVisit=${r1 + r3 + r4 + r5} (demo=${r1}، ادمین آزمایشی=${r3}، مسیر تست=${r4}، پالس=${r5}) + MemberIpLog=${r2}`);
if (after.demoAnywhere !== 0 || after.demoIp !== 0) {
  console.error("✗ هنوز ردیف demo- مانده است!");
  process.exit(1);
}
console.log("✓ شمارش ردیف‌های demo- = صفر");
console.log(`✓ ردیف‌های legacy باقی‌مانده: ${after.legacy}`);
db.close();
