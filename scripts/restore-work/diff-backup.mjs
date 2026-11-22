// Compare backup tables (JSON) with current SQLite DB — by table, by id/slug.
// Usage: node scripts/restore-work/diff-backup.mjs <extractedDir>
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Database = require("better-sqlite3");

const dir = process.argv[2];
const db = new Database("/home/z/my-project/db/custom.db", { readonly: true });

const tables = [
  "member", "memberSession", "memberBookmark", "booking", "programNotifyRequest", "bookingOp",
  "program", "contentPreset", "report", "reportFeedback", "peak", "track", "article",
  "articleFeedback", "galleryImage", "comment", "testimonial", "rating", "contactMessage",
  "newsletterSubscriber", "notification", "notificationRead", "setting", "seoMeta",
  "slugRedirect", "auditLog", "pageVisit", "memberIpLog", "messageLog", "authLog", "weatherLog",
];

// sqlite table name → prisma model name in backup json
const t2m = { memberSession: "member_session" };

function rows(dbTable) {
  try {
    return db.prepare(`SELECT * FROM ${dbTable}`).all();
  } catch {
    return null;
  }
}

for (const t of tables) {
  const backupFile = path.join(dir, "db", t + ".json");
  let backupRows = [];
  try { backupRows = JSON.parse(await readFile(backupFile, "utf8")); } catch { /* missing in backup */ }
  const cur = rows(t);
  if (cur === null) { console.log(`${t}: NO TABLE in current DB (backup: ${backupRows.length})`); continue; }
  const curIds = new Set(cur.map((r) => String(r.id)));
  const bIds = backupRows.map((r) => String(r.id));
  const missingIds = bIds.filter((id) => !curIds.has(id));
  console.log(
    `${t}: current=${cur.length} backup=${backupRows.length} | backup-ids missing in current: ${missingIds.length}` +
    (missingIds.length ? `  [${missingIds.join(",")}]` : "")
  );
}
db.close();
