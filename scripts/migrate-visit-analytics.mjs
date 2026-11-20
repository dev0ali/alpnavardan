#!/usr/bin/env bun
/**
 * ═══════════════════════════════════════════════════════════════════════
 *  Migration مستند: PageVisit نسخهٔ ۱ → نسخهٔ ۲ (تحلیل بازدید کوکی‌محور)
 * ═══════════════════════════════════════════════════════════════════════
 *
 * «چه چیزی تغییر می‌کند و چرا» (مستندسازی الزامی این migration):
 *
 *  قبل (نسخهٔ ۱ — جدول قدیمی):
 *    PageVisit(path, userId, actor, ip, userAgent, createdAt)
 *    - بازدیدکنندهٔ یکتا با IP خام شمرده می‌شد (خطا پشت NAT / IP متغیر).
 *    - IP خام و User-Agent خام در دیتابیس ذخیره می‌شدند (ریسک حریم خصوصی).
 *    - نشست، ربات و منبع ورود وجود نداشت.
 *
 *  بعد (نسخهٔ ۲ — اسکیمای جدید):
 *    PageVisit(path, visitorId, sessionId, userId, actor, isBot,
 *              device, browser, referrer, createdAt)
 *    - visitorId  ← کوکی first-party «alenord_vid» (۴۰۰ روز، httpOnly)؛
 *                   مستقل از IP — چند کاربر NAT = چند بازدیدکننده.
 *    - sessionId  ← کوکی «alenord_sid»؛ نشست = ۳۰ دقیقه غیرفعالی (لغزنده).
 *    - isBot      ← ربات/خزنده‌ها جدا فلگ می‌شوند و به‌طور پیش‌فرض از آمار
 *                   انسانی کنار می‌آیند.
 *    - device/browser ← تحلیل User-Agent در لحظهٔ ثبت؛ خودِ UA ذخیره نمی‌شود.
 *    - referrer   ← فقط «نام میزبان» ارجاع‌دهنده؛ URL کامل هرگز ذخیره نمی‌شود.
 *    - ستون‌های ip و userAgent به‌کلی حذف می‌شوند (حریم خصوصی).
 *
 *  مهاجرت داده‌های قدیمی (این اسکریپت):
 *    ۱) شش ستون جدید با ALTER TABLE اضافه می‌شود (idempotent).
 *    ۲) از روی userAgent قدیمی، device/browser/isBot استخراج می‌شود — با
 *       «همان توابع» runtime (src/lib/visit-agent.ts) تا نتیجهٔ آماری
 *       گذشته و آینده هم‌خوان بماند.
 *    ۳) visitorId قدیمی = هش نمک‌دارِ (HMAC-SHA256 با db/.auth-secret)
 *       ip یا userId — شبه‌نام‌گذاری یک‌طرفه: یکتایی آماری حفظ می‌شود ولی
 *       IP خام قابل بازیابی/برute-force نیست. ردیف‌های بی‌IP و بی‌حساب،
 *       هرکدام یک بازدیدکنندهٔ مجزا («lg-x:») می‌گیرند.
 *    ۴) sessionId قدیمی = همان visitorId — نشست‌های تاریخی قابل بازسازی
 *       نیستند؛ هر بازدیدکنندهٔ قدیمی دقیقاً یک نشست شمرده می‌شود (مستند
 *       و صادقانه).
 *    ۵) referrer قدیمی = «legacy» — منبع ورود تاریخچه جعلی «direct» نمی‌گیرد.
 *    ۶) (توسط bunx prisma db push) ستون‌های ip و userAgent حذف و
 *       ایندکس‌های جدید ساخته می‌شوند.
 *
 *  اجرا (ترتیب الزامی):
 *    ۱) bun scripts/migrate-visit-analytics.mjs      ← همین اسکریپت
 *    ۲) bunx prisma db push --accept-data-loss       ← حذف ستون‌های IP
 *       (accept-data-loss فقط برای همان دو ستون استخراج‌شده است)
 *    ۳) bunx prisma generate && ری‌استارت سرور
 *
 *  بازگشت‌پذیری: قبل از اجرا یک snapshot از جدول گرفته می‌شود
 *  (PageVisit_v1_backup) تا در صورت نیاز با RENAME بازگردانی شود.
 */

import { Database } from "bun:sqlite";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
// همان توابع runtime — bun ماژول TS را مستقیم اجرا می‌کند
import { isVisitBot, parseVisitBrowser, parseVisitDevice } from "../src/lib/visit-agent.ts";

const db = new Database("db/custom.db");
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();

const cols = db.prepare("PRAGMA table_info(PageVisit)").all().map((c) => c.name);

/* ─── ۰) snapshot برای بازگشت‌پذیری ─── */
if (!cols.includes("visitorId") && !cols.includes("ip")) {
  throw new Error("جدول PageVisit یا ستون‌های نسخهٔ ۱ را ندارد — بررسی کنید.");
}
const hasBackup = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='PageVisit_v1_backup'")
  .get();
if (!hasBackup) {
  db.exec("CREATE TABLE PageVisit_v1_backup AS SELECT * FROM PageVisit");
  console.log("• snapshot نسخهٔ ۱ → PageVisit_v1_backup");
} else {
  console.log("• snapshot قبلاً گرفته شده (PageVisit_v1_backup)");
}

/* ─── ۱) افزودن ستون‌های جدید (idempotent) ─── */
const NEW_COLS = [
  ["visitorId", "TEXT NOT NULL DEFAULT ''"],
  ["sessionId", "TEXT NOT NULL DEFAULT ''"],
  ["isBot", "BOOLEAN NOT NULL DEFAULT 0"],
  ["device", "TEXT NOT NULL DEFAULT 'unknown'"],
  ["browser", "TEXT NOT NULL DEFAULT 'other'"],
  ["referrer", "TEXT NOT NULL DEFAULT 'direct'"],
];
for (const [name, ddl] of NEW_COLS) {
  if (!cols.includes(name)) {
    db.exec(`ALTER TABLE PageVisit ADD COLUMN ${name} ${ddl}`);
    console.log(`• ستون جدید: ${name}`);
  }
}

/* ─── ۲+۳+۴+۵) backfill — فقط ردیف‌هایی که هنوز visitorId ندارند ─── */
const rows = db
  .prepare("SELECT id, userId, ip, userAgent FROM PageVisit WHERE visitorId = ''")
  .all();

const salted = (prefix, value) =>
  `${prefix}:${createHmac("sha256", SECRET).update(String(value)).digest("hex").slice(0, 20)}`;

const upd = db.prepare(
  "UPDATE PageVisit SET visitorId = ?, sessionId = ?, isBot = ?, device = ?, browser = ?, referrer = 'legacy' WHERE id = ?"
);

let bots = 0;
const devices = {};
const tx = db.transaction(() => {
  for (const r of rows) {
    // شناسهٔ بازدیدکنندهٔ قدیمی — شبه‌نام‌گذاری نمک‌دار (غیرقابل بازگشت)
    let visitorId;
    if (r.userId) visitorId = salted("lg-u", r.userId);
    else if (r.ip && r.ip !== "unknown") visitorId = salted("lg-g", r.ip);
    else visitorId = `lg-x:${r.id.slice(-20)}`; // بی‌هویت — هر ردیف یک بازدیدکننده

    const isBot = isVisitBot(r.userAgent) ? 1 : 0;
    const device = parseVisitDevice(r.userAgent);
    const browser = parseVisitBrowser(r.userAgent);
    if (isBot) bots++;
    devices[device] = (devices[device] ?? 0) + 1;

    // نشست تاریخی = همان بازدیدکننده (بازسازی نشست گذشته ممکن نیست)
    upd.run(visitorId, visitorId, isBot, device, browser, r.id);
  }
});
tx();

console.log(
  `• ${rows.length} ردیف مهاجرت شد — ${Object.keys(devices).length} نوع دستگاه، ${bots} ردیف ربات`
);

/* ─── گزارش یکتایی پس از مهاجرت ─── */
const stats = db
  .prepare(
    `SELECT COUNT(DISTINCT visitorId) visitors, COUNT(DISTINCT sessionId) sessions,
            SUM(isBot) bots, COUNT(*) total
     FROM PageVisit`
  )
  .get();
console.log(
  `• نتیجه: ${stats.total} ردیف، ${stats.visitors} بازدیدکنندهٔ یکتا، ${stats.sessions} نشست، ${stats.bots} ردیف ربات`
);

console.log("\n✔ فاز ۱ تمام شد. حالا اجرا کنید:");
console.log("  bunx prisma db push --accept-data-loss");
console.log("  bunx prisma generate");
console.log("\n(جدول PageVisit_v1_backup برای بازگشت‌پذیری نگه داشته شد؛");
console.log(" بعد از تأیید درستی آمار می‌توانید DROP کنید.)");
db.close();
