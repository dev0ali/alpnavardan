#!/usr/bin/env python3
"""Check users and settings for login."""
import sqlite3

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()
cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = [r[0] for r in cur.fetchall()]
print("tables:", tables)
for t in ("User", "Member"):
    if t in tables:
        cur.execute(f"PRAGMA table_info({t})")
        cols = [r[1] for r in cur.fetchall()]
        print(f"\n{t} cols:", cols)
        cur.execute(f"SELECT * FROM {t} LIMIT 5")
        for r in cur.fetchall():
            print(r)
con.close()
