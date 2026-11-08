#!/usr/bin/env bun
/** بررسی بکاپ‌ها برای وجود دمو + بررسی برنامهٔ test-kooh — فقط خواندن. */
import { Database } from "bun:sqlite";

const files = [
  "db/migrations-backup/custom-before-ip-policy-2026-11-04T19-45-21.db",
  "db/migrations-backup/custom-before-demo-purge-2026-11-05T04-13-13.db",
];
for (const f of files) {
  const db = new Database(f, { readonly: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name);
  const demo = db.prepare("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%' OR userId LIKE 'demo-%'").get().c;
  const ipDemo = tables.includes("MemberIpLog")
    ? db.prepare("SELECT COUNT(*) c FROM MemberIpLog WHERE userId LIKE 'demo-%'").get().c
    : "جدول وجود ندارد";
  console.log(`${f} → PageVisit demo: ${demo}، MemberIpLog demo: ${ipDemo}`);
  db.close();
}

const db = new Database("db/custom.db", { readonly: true });
console.log("برنامه‌های دارای slug تست:", JSON.stringify(db.prepare("SELECT slug, title, published FROM Program WHERE slug LIKE '%test%'").all()));
console.log("بازدید با مسیر test:", JSON.stringify(db.prepare("SELECT COUNT(*) c FROM PageVisit WHERE path LIKE '%test%'").all()));
console.log("بازدید مسیر programs/test-kooh:", JSON.stringify(db.prepare("SELECT COUNT(*) c FROM PageVisit WHERE path = 'programs/test-kooh'").all()));
db.close();
