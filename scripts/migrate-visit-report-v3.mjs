#!/usr/bin/env bun
/**
 * ═══════════════════════════════════════════════════════════════════════
 *  Migration مستند: PageVisit نسخهٔ ۲ → نسخهٔ ۳ (گزارش بازدید بازطراحی‌شده)
 * ═══════════════════════════════════════════════════════════════════════
 *
 * «چه چیزی تغییر می‌کند و چرا» (مستندسازی الزامی این migration):
 *
 *  قبل (نسخهٔ ۲ — کوکی‌محور، بدون IP):
 *    PageVisit(path, userId, actor, visitorId, sessionId, isBot,
 *              device, browser, referrer, createdAt)
 *    - IP خام اصلاً ذخیره نمی‌شد (طرح حریم خصوصی نسخهٔ ۲).
 *    - همهٔ ربات‌ها با برچسب یکسان «bot» ثبت می‌شدند — تفکیک
 *      Googlebot/Bingbot/… ممکن نبود.
 *    - ۱۴ ردیف قدیمی (legacy) با مسیر «admin» و «cgpanel» از نسخهٔ ۱
 *      باقی مانده بودند و در «صفحات پربازدید» دیده می‌شدند.
 *
 *  بعد (نسخهٔ ۳ — به درخواست صریح صاحب سایت):
 *    + ip      ← IP کلاینت در لحظهٔ ثبت (همان getClientIp لاگ ورود).
 *                صاحب سایت خواست IP در گزارش بازدید دیده شود؛ ستون فقط
 *                در پنل ادمین و خروجی CSV نمایش داده می‌شود. ردیف‌های
 *                قدیمی ip خالی دارند (بازیافت‌ناپذیر — صادقانه مستند شد).
 *    + botName ← نام ربات تحلیل‌شده از User-Agent (googlebot | bingbot |
 *                yandex | … | other) — مبنای باکس «ترافیک ربات‌ها».
 *                ردیف‌های قدیمیِ ربات = «legacy».
 *    − حذف ردیف‌های legacy مسیر پنل («admin»، «cgpanel» و زیرمسیرها) —
 *      پنل مدیریت طبق توافق هرگز نباید در آمار بازدید سایت باشد.
 *
 *  بازگشت‌پذیری: قبل از تغییر، snapshot در PageVisit_v2_backup نگه
 *  داشته می‌شود؛ با RENAME TABLE قابل بازگردانی است.
 *
 *  اجرا (ترتیب الزامی):
 *    ۱) bun scripts/migrate-visit-report-v3.mjs   ← همین اسکریپت
 *    ۲) bunx prisma db push                        ← هم‌گام‌سازی ایندکس‌ها
 *    ۳) bunx prisma generate && ری‌استارت سرور
 */

import { Database } from "bun:sqlite";

const db = new Database("db/custom.db");

const cols = db.prepare("PRAGMA table_info(PageVisit)").all().map((c) => c.name);
if (!cols.includes("visitorId")) {
  throw new Error("جدول PageVisit نسخهٔ ۲ را ندارد — ابتدا migrate-visit-analytics.mjs اجرا شود.");
}

/* ─── ۰) snapshot برای بازگشت‌پذیری ─── */
const hasBackup = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='PageVisit_v2_backup'")
  .get();
if (!hasBackup) {
  db.exec("CREATE TABLE PageVisit_v2_backup AS SELECT * FROM PageVisit");
  console.log("• snapshot نسخهٔ ۲ → PageVisit_v2_backup");
} else {
  console.log("• snapshot قبلاً گرفته شده (PageVisit_v2_backup)");
}

/* ─── ۱) ستون‌های جدید (idempotent) ─── */
for (const [name, ddl] of [
  ["ip", "TEXT NOT NULL DEFAULT ''"],
  ["botName", "TEXT NOT NULL DEFAULT ''"],
]) {
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE PageVisit ADD COLUMN ${name} ${ddl}`);
    console.log(`• ستون جدید: ${name}`);
  } else {
    console.log(`• ستون ${name} از قبل وجود دارد`);
  }
}

/* ─── ۲) حذف ردیف‌های قدیمی پنل مدیریت — هرگز نباید در آمار سایت باشند ─── */
const delAdmin = db
  .prepare(
    `SELECT COUNT(*) c FROM PageVisit
     WHERE path = 'admin' OR path LIKE 'admin/%'
        OR path = 'cgpanel' OR path LIKE 'cgpanel/%'
        OR path = '%23/cgpanel' OR path LIKE '%23/cgpanel/%'`
  )
  .get().c;
if (delAdmin > 0) {
  db.prepare(
    `DELETE FROM PageVisit
     WHERE path = 'admin' OR path LIKE 'admin/%'
        OR path = 'cgpanel' OR path LIKE 'cgpanel/%'
        OR path = '%23/cgpanel' OR path LIKE '%23/cgpanel/%'`
  ).run();
  console.log(`• ${delAdmin} ردیف بازدید پنل مدیریت حذف شد (admin/cgpanel)`);
} else {
  console.log("• ردیف بازدید پنل مدیریت باقی نمانده بود");
}

/* ─── ۳) backfill نام ربات برای ردیف‌های قدیمی ─── */
const legacyBots = db
  .prepare("SELECT COUNT(*) c FROM PageVisit WHERE isBot = 1 AND botName = ''")
  .get().c;
if (legacyBots > 0) {
  db.prepare("UPDATE PageVisit SET botName = 'legacy' WHERE isBot = 1 AND botName = ''").run();
  console.log(`• ${legacyBots} ردیف ربات قدیمی → botName = 'legacy' (UA قدیمی در دسترس نیست)`);
}

/* ─── گزارش پس از مهاجرت ─── */
const stats = db
  .prepare(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN ip = '' THEN 1 ELSE 0 END) noIp,
            SUM(isBot) bots,
            SUM(CASE WHEN path = 'admin' OR path = 'cgpanel' THEN 1 ELSE 0 END) adminLeft
     FROM PageVisit`
  )
  .get();
console.log(
  `• نتیجه: ${stats.total} ردیف، ${stats.bots} ردیف ربات، ${stats.noIp} ردیف بدون IP (قدیمی)، ${stats.adminLeft} ردیف پنل باقی‌مانده`
);

console.log("\n✔ فاز ۱ تمام شد. حالا اجرا کنید:");
console.log("  bunx prisma db push");
console.log("  bunx prisma generate");
db.close();
