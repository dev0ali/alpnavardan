#!/usr/bin/env python3
"""فاز ۱٫۵ — کپی دادهٔ قیمت: price = priceGuest (طبق سند: مقدار اولیه از قیمت مهمان)."""
import sqlite3

DB = "/home/z/my-project/db/custom.db"
con = sqlite3.connect(DB)
cur = con.cursor()

rows = cur.execute("SELECT slug, priceMember, priceGuest, price, isFree FROM Program ORDER BY slug").fetchall()
print(f"{'slug':<28} {'member':>10} {'guest':>10} -> {'price':>10}")
for slug, pm, pg, p, free in rows:
    print(f"{slug:<28} {pm:>10,} {pg:>10,} -> {p:>10,}{' (FREE)' if free else ''}")

cur.execute("UPDATE Program SET price = priceGuest WHERE price = 0")
con.commit()
print(f"\nupdated rows: {cur.rowcount}")

# بررسی نهایی
bad = cur.execute("SELECT slug FROM Program WHERE price = 0 AND isFree = 0").fetchall()
print("برنامه‌های بدون قیمت و غیر رایگان (باید خالی باشد):", bad)
tot = cur.execute("SELECT COUNT(*) FROM Program").fetchone()[0]
print("کل برنامه‌ها:", tot)
con.close()
