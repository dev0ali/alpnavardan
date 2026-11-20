#!/usr/bin/env bun
/** بررسی وضعیت داده‌های دمو/آزمایشی قبل از پاک‌سازی — فقط خواندن. */
import { Database } from "bun:sqlite";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });

const q = (sql, ...p) => db.prepare(sql).all(...p);
const n = (sql, ...p) => db.prepare(sql).get(...p)?.c ?? 0;

console.log("== 1) ردیف‌های demo- ==");
console.log("PageVisit visitorId LIKE demo-%:", n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%'"));
console.log("PageVisit userId LIKE demo-%:", n("SELECT COUNT(*) c FROM PageVisit WHERE userId LIKE 'demo-%'"));
console.log("PageVisit actor demo:", n("SELECT COUNT(*) c FROM PageVisit WHERE actor LIKE '%demo%'"));
console.log("MemberIpLog userId demo:", n("SELECT COUNT(*) c FROM MemberIpLog WHERE userId LIKE 'demo-%'"));
console.log("Member موجود با id demo:", n("SELECT COUNT(*) c FROM Member WHERE id LIKE 'demo-%'"));

console.log("\n== 2) جدول‌های حاوی ارجاع به demo-member ==");
const tables = q("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'").map((t) => t.name);
for (const t of tables) {
  const cols = q(`PRAGMA table_info(${t})`).map((c) => c.name);
  for (const col of cols) {
    try {
      const c = n(`SELECT COUNT(*) c FROM ${t} WHERE CAST(${col} AS TEXT) LIKE '%demo-member%'`);
      if (c > 0) console.log(`  ${t}.${col}: ${c}`);
    } catch {}
  }
}

console.log("\n== 3) ردیف‌های آزمایشی با معیار دقیق ==");
console.log("actor='ادمین آزمایشی':", n("SELECT COUNT(*) c FROM PageVisit WHERE actor = 'ادمین آزمایشی'"));
console.log("path='gear-test':", n("SELECT COUNT(*) c FROM PageVisit WHERE path = 'gear-test'"));
console.log("path='not-a-real-page':", n("SELECT COUNT(*) c FROM PageVisit WHERE path = 'not-a-real-page'"));

console.log("\n-- نمونه ردیف‌های actor='ادمین آزمایشی':");
for (const r of q("SELECT id, path, visitorId, userId, actor, device, browser, referrer, isBot, datetime(createdAt/1000,'unixepoch') t FROM PageVisit WHERE actor='ادمین آزمایشی' LIMIT 40"))
  console.log("  ", JSON.stringify(r));

console.log("\n-- نمونه ردیف‌های gear-test / not-a-real-page:");
for (const r of q("SELECT id, path, visitorId, userId, actor, device, browser, referrer, isBot, datetime(createdAt/1000,'unixepoch') t FROM PageVisit WHERE path IN ('gear-test','not-a-real-page') LIMIT 40"))
  console.log("  ", JSON.stringify(r));

console.log("\n== 4) ردیف‌های legacy ==");
console.log("referrer='legacy':", n("SELECT COUNT(*) c FROM PageVisit WHERE referrer='legacy'"));

console.log("\n== 5) توزیع کلی PageVisit ==");
console.log("کل:", n("SELECT COUNT(*) c FROM PageVisit"));
console.log("isBot=1:", n("SELECT COUNT(*) c FROM PageVisit WHERE isBot=1"));

console.log("\n-- بازه‌های زمانی (دقیقه) با بیش از ۵ رکورد مهمان هم‌زمان (کانديد تست خودکار):");
for (const r of q(`
  SELECT strftime('%Y-%m-%dT%H:%M', createdAt/1000, 'unixepoch') m, COUNT(*) c,
         COUNT(DISTINCT visitorId) vids
  FROM PageVisit WHERE userId='' AND isBot=0
  GROUP BY m HAVING c >= 5 ORDER BY c DESC LIMIT 30`))
  console.log("  ", JSON.stringify(r));

console.log("\n-- device/browser keys موجود:");
console.log("devices:", JSON.stringify(q("SELECT device, COUNT(*) c FROM PageVisit GROUP BY device")));
console.log("browsers:", JSON.stringify(q("SELECT browser, COUNT(*) c FROM PageVisit GROUP BY browser")));
console.log("referrers:", JSON.stringify(q("SELECT referrer, COUNT(*) c FROM PageVisit GROUP BY referrer ORDER BY c DESC")));
console.log("actors:", JSON.stringify(q("SELECT actor, COUNT(*) c FROM PageVisit GROUP BY actor ORDER BY c DESC LIMIT 25")));
db.close();
