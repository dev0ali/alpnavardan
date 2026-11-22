#!/usr/bin/env python3
"""اسکن تمام ستون‌های متنی دیتابیس برای یافتن data:image (base64)."""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
cur = con.cursor()
tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]

print("=== همهٔ data:image های دیتابیس ===")
total = 0
for t in tables:
    try:
        cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")')]
    except sqlite3.Error:
        continue
    for c in cols:
        try:
            rows = cur.execute(
                f'SELECT rowid, "{c}" FROM "{t}" WHERE "{c}" LIKE ?', ("%data:image%",)
            ).fetchall()
        except sqlite3.Error:
            continue
        for rowid, val in rows:
            if not isinstance(val, str):
                continue
            # شمارش هر data URL در این مقدار (ممکن است چندتا در یک JSON باشد)
            n = val.count("data:image")
            if n:
                total += n
                head = val[val.index("data:image"):val.index("data:image") + 42]
                print(f"[{t}.{c}] rowid={rowid}: {n} data-URL(s), first={head}...")
print(f"\nTOTAL data:image URLs: {total}")
con.close()
