#!/usr/bin/env python3
"""More DB inspection: all peaks, test program, zarinkooh."""
import sqlite3

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()

print("== All peaks ==")
for row in cur.execute("SELECT name, height, province, status FROM Peak ORDER BY height DESC"):
    print(row)

print("\n== Programs (slug/title/status) ==")
for row in cur.execute("SELECT slug, title, status, published FROM Program"):
    print(row)

print("\n== Track 'تست' full row info ==")
for row in cur.execute("SELECT id, name, peakName, programSlug, reportSlug, published, featured, createdAt FROM Track WHERE name='تست'"):
    print(row)
con.close()
