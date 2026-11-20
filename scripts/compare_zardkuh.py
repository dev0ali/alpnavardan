#!/usr/bin/env python3
"""مقایسهٔ کامل رکورد زردکوه با بقیهٔ برنامه‌ها — کدام فیلدها فقط برای زردکوه پر شده‌اند؟"""
import sqlite3, json

db = sqlite3.connect("/home/z/my-project/db/custom.db")
db.row_factory = sqlite3.Row

rows = db.execute("SELECT * FROM Program ORDER BY slug").fetchall()
fields = ["summary", "description", "includes", "excludes", "guide", "departureTime", "returnTime", "cityRegion", "endISO", "regDeadlineLabel", "forecastUrl", "trackSlug", "image"]

print(f"{'slug':<28}", end="")
for f in ["summary","desc","includes","excl","guide","depT","retT","track","img"]:
    print(f"{f:>9}", end="")
print()
print("-" * 130)
for r in rows:
    print(f"{r['slug'][:27]:<28}", end="")
    vals = {
        "summary": len((r["summary"] or "").strip()),
        "desc": len((r["description"] or "").strip()),
        "includes": len((r["includes"] or "").strip()),
        "excl": len((r["excludes"] or "").strip()),
        "guide": len((r["guide"] or "").strip()),
        "depT": len((r["departureTime"] or "").strip()),
        "retT": len((r["returnTime"] or "").strip()),
        "track": 1 if (r["trackSlug"] or "").strip() else 0,
        "img": len((r["image"] or "").strip()),
    }
    for k in ["summary","desc","includes","excl","guide","depT","retT","track","img"]:
        print(f"{vals[k]:>9}", end="")
    print()

zk = db.execute("SELECT * FROM Program WHERE slug='zardkuh-kolonchin'").fetchone()
print()
print("=== رکورد کامل زردکوه ===")
for k in ["summary","includes","excludes","guide","departureTime","returnTime","trackSlug","image","description"]:
    v = zk[k] or ""
    print(f"--- {k} ({len(v)} chars):")
    print("   ", (v[:400] + ("..." if len(v) > 400 else "")).replace("\n", "\n    "))
