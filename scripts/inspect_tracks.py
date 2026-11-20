#!/usr/bin/env python3
"""کدام برنامه‌ها ترک GPS دارند؟ + وضعیت فیلدهای پیوسته"""
import sqlite3, json

db = sqlite3.connect("/home/z/my-project/db/custom.db")
db.row_factory = sqlite3.Row

print("=== جدول‌های موجود ===")
for t in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").fetchall():
    print(" ", t["name"])

print()
print("=== ستون‌های Program (دنبال trackId) ===")
cols = [c["name"] for c in db.execute("PRAGMA table_info(Program)").fetchall()]
print(" ", cols)

# اگر ستون ترک یا جدول Track هست
try:
    tracks = db.execute("SELECT * FROM Track").fetchall()
    print()
    print(f"=== {len(tracks)} ترک ===")
    for t in tracks:
        d = dict(t)
        keys = {k: (str(v)[:60] if v else v) for k, v in d.items() if k not in ("points", "pointsJson")}
        print(" ", keys)
except Exception as e:
    print("no Track table:", e)
