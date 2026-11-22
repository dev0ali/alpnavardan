#!/usr/bin/env python3
"""Diff backup tables (extracted JSON) vs current SQLite DB."""
import json, sqlite3, sys, os

EXTRACTED = "/home/z/my-project/scripts/restore-work/extracted"
DB = "/home/z/my-project/db/custom.db"

TABLES = [
    "member", "memberSession", "memberBookmark", "booking", "programNotifyRequest", "bookingOp",
    "program", "contentPreset", "report", "reportFeedback", "peak", "track", "article",
    "articleFeedback", "galleryImage", "comment", "testimonial", "rating", "contactMessage",
    "newsletterSubscriber", "notification", "notificationRead", "setting", "seoMeta",
    "slugRedirect", "auditLog", "pageVisit", "memberIpLog", "messageLog", "authLog", "weatherLog",
]

def find_sqlite_table(name):
    cands = [name, name[0].upper() + name[1:]]
    for c in cands:
        if c in cur_tables:
            return c
    return None

conn = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
conn.row_factory = sqlite3.Row
cur_tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}

for t in TABLES:
    fp = os.path.join(EXTRACTED, "db", t + ".json")
    backup_rows = []
    if os.path.exists(fp):
        with open(fp, encoding="utf-8") as f:
            backup_rows = json.load(f)
    st = find_sqlite_table(t)
    if st is None:
        print(f"{t}: NO TABLE in current DB (backup: {len(backup_rows)})")
        continue
    cur_rows = conn.execute(f"SELECT * FROM [{st}]").fetchall()
    has_id = bool(cur_rows) and "id" in cur_rows[0].keys()
    cur_ids = {str(r["id"]) for r in cur_rows} if has_id else set()
    missing = [str(r.get("id")) for r in backup_rows if str(r.get("id")) not in cur_ids]
    extra_note = ""
    print(f"{t} (sqlite:{st}): current={len(cur_rows)} backup={len(backup_rows)} | missing-from-current={len(missing)}"
          + (f"  ids=[{','.join(missing[:30])}{'...' if len(missing) > 30 else ''}]" if missing else ""))

conn.close()
