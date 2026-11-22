#!/usr/bin/env python3
"""جستجوی ارجاع به تصاویر سنگین در تمام ستون‌های متنی دیتابیس."""
import sqlite3, sys

DB = "/home/z/my-project/db/custom.db"
# الگوهای مربوط به تصاویر مشکل‌دار
PATTERNS = [
    ("src-assets-images", "%assets/images%"),
    ("aistudio", "%aistudio%"),
    ("img-24db3ad0", "%image_24db3ad0%"),
    ("img-05aea3da", "%image_05aea3da%"),
    ("uploads-media-2026-11", "%/uploads/media/2026-11/%"),  # برای اطمینان: نسخه فشرده استفاده می‌شود
]

con = sqlite3.connect(DB)
cur = con.cursor()
tables = [r[0] for r in cur.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
)]
hits = {}
for t in tables:
    try:
        cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")')]
    except sqlite3.Error:
        continue
    for c in cols:
        try:
            for label, pat in PATTERNS:
                n = cur.execute(
                    f'SELECT COUNT(*) FROM "{t}" WHERE "{c}" LIKE ?', (pat,)
                ).fetchone()[0]
                if n:
                    hits.setdefault(label, []).append(f"{t}.{c} = {n}")
        except sqlite3.Error:
            continue

for label, found in hits.items():
    print(f"[{label}]")
    for f in found:
        print("   ", f)
if not hits:
    print("NO REFERENCES FOUND")
con.close()
