#!/usr/bin/env bun
/** بررسی عمیق‌تر: هم‌پوشانی demo، بازدیدکننده‌های تستی، و الگوی lg-u/lg-g. */
import { Database } from "bun:sqlite";
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });
const q = (sql, ...p) => db.prepare(sql).all(...p);
const n = (sql, ...p) => db.prepare(sql).get(...p)?.c ?? 0;

console.log("== هم‌پوشانی demo ==");
console.log("visitorId demo- AND userId demo-:", n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%' AND userId LIKE 'demo-%'"));
console.log("visitorId demo- فقط:", n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%' AND userId NOT LIKE 'demo-%'"));
console.log("userId demo- فقط:", n("SELECT COUNT(*) c FROM PageVisit WHERE userId LIKE 'demo-%' AND visitorId NOT LIKE 'demo-%'"));
console.log("\n-- ردیف‌های userId demo- (بدون visitorId demo):");
for (const r of q("SELECT id, path, visitorId, userId, actor, isBot, referrer, datetime(createdAt/1000,'unixepoch') t FROM PageVisit WHERE userId LIKE 'demo-%' AND visitorId NOT LIKE 'demo-%' LIMIT 50"))
  console.log("  ", JSON.stringify(r));

console.log("\n-- MemberIpLog demo:");
for (const r of q("SELECT id, userId, ip, device, browser, hits FROM MemberIpLog WHERE userId LIKE 'demo-%'"))
  console.log("  ", JSON.stringify(r));

console.log("\n== بازدیدکننده testadmin048408f4 (ادمین آزمایشی) ==");
console.log("کل ردیف‌ها با userId=testadmin048408f4:", n("SELECT COUNT(*) c FROM PageVisit WHERE userId='testadmin048408f4'"));
console.log("کل ردیف‌ها با visitorId=lg-u:f6d8be2ac1b835c35139:", n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId='lg-u:f6d8be2ac1b835c35139'"));
console.log("actor مقادیر برای این visitor:", JSON.stringify(q("SELECT actor, isBot, COUNT(*) c FROM PageVisit WHERE visitorId='lg-u:f6d8be2ac1b835c35139' GROUP BY actor, isBot")));
console.log("Member با id=testadmin048408f4:", n("SELECT COUNT(*) c FROM Member WHERE id='testadmin048408f4'"));

console.log("\n== بازدیدکننده lg-g:e191fb5bbf272c23efd8 (gear-test) ==");
for (const r of q("SELECT id, path, actor, device, browser, referrer, isBot, datetime(createdAt/1000,'unixepoch') t FROM PageVisit WHERE visitorId='lg-g:e191fb5bbf272c23efd8' ORDER BY createdAt"))
  console.log("  ", JSON.stringify(r));

console.log("\n== همه ردیف‌های دقیقه 2026-11-01T04:26 (هم‌زمان) ==");
for (const r of q("SELECT id, path, visitorId, actor, isBot, referrer, datetime(createdAt/1000,'unixepoch') t FROM PageVisit WHERE createdAt BETWEEN strftime('%s','2026-11-01T04:26:00')*1000 AND strftime('%s','2026-11-01T04:26:59')*1000 ORDER BY createdAt"))
  console.log("  ", JSON.stringify(r));

console.log("\n== توزیع referrer=legacy به تفکیک visitor ==");
for (const r of q("SELECT visitorId, COUNT(*) c, MIN(datetime(createdAt/1000,'unixepoch')) f, MAX(datetime(createdAt/1000,'unixepoch')) l FROM PageVisit WHERE referrer='legacy' GROUP BY visitorId ORDER BY c DESC LIMIT 20"))
  console.log("  ", JSON.stringify(r));

console.log("\n== الگوی شناسه lg- ==");
console.log("visitorId LIKE 'lg-%':", n("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'lg-%'"));
console.log("متمایز:", n("SELECT COUNT(DISTINCT visitorId) c FROM PageVisit WHERE visitorId LIKE 'lg-%'"));

console.log("\n== سایر جداول مرتبط (audit) ==");
const tables = q("SELECT name FROM sqlite_master WHERE type='table'").map((t) => t.name);
console.log("tables:", tables.join(", "));
for (const t of ["AuditLog", "Session", " sessions"]) {
  if (tables.includes(t)) {
    const cols = q(`PRAGMA table_info(${t})`).map((c) => c.name);
    console.log(`${t} cols:`, cols.join(","));
  }
}
db.close();
