#!/usr/bin/env python3
"""تغییر نام درجهٔ سختی «فنی» → «دشوار-فنی» در دیتای زندهٔ دیتابیس.

خواستهٔ کاربر (۱۴۰۵/۰۸/۲۷): «درجه سختی فنی بشه دشوار-فنی».
لیست‌های کد (فرم مدیر، فیلترها، seed) و DIFFICULTY_COLORS جداگانه اصلاح
شدند؛ این اسکریپت فقط ردیف‌های موجودِ جدول‌ها را به‌روز می‌کند:
  Program: damavand-south, damavand-north
  Report:  یک گزارش با difficulty='فنی'
  (جدول Peak ستون difficulty ندارد — به‌صورت خودکار رد می‌شود.)

مرحلهٔ صفر: پشتیبانِ سازگار (API backup اسکیلایت، نه کپی خام) در
db/custom.pre-difficulty-rename-2026-11-18.bak
"""
import sqlite3
import os

DB = "db/custom.db"
BAK = "db/custom.pre-difficulty-rename-2026-11-18.bak"
OLD = "فنی"
NEW = "دشوار-فنی"


def backup():
    if os.path.exists(BAK):
        print("backup exists, skip:", BAK)
        return
    src = sqlite3.connect(DB, timeout=30)
    dst = sqlite3.connect(BAK)
    with dst:
        src.backup(dst)
    dst.close()
    src.close()
    print("backup written:", BAK, os.path.getsize(BAK), "bytes")


def tables_with_difficulty(cur):
    out = []
    for (name,) in cur.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
        cols = [r[1] for r in cur.execute(f"PRAGMA table_info({name})").fetchall()]
        if "difficulty" in cols:
            out.append(name)
    return out


def main():
    backup()
    con = sqlite3.connect(DB, timeout=30)
    con.execute("PRAGMA busy_timeout=30000")
    cur = con.cursor()
    tables = tables_with_difficulty(cur)
    print("tables with difficulty column:", tables)
    changed = {}
    for t in tables:
        before = cur.execute(
            "SELECT COUNT(*) FROM " + t + " WHERE difficulty = ?", (OLD,)
        ).fetchone()[0]
        cur.execute(
            "UPDATE " + t + " SET difficulty = ? WHERE difficulty = ?", (NEW, OLD)
        )
        changed[t] = cur.rowcount
        print(f"{t}: found {before} row(s) with '{OLD}' -> updated {cur.rowcount}")
    con.commit()
    print("--- distribution after update ---")
    for t in tables:
        rows = cur.execute(
            "SELECT difficulty, COUNT(*) FROM " + t + " GROUP BY difficulty ORDER BY difficulty"
        ).fetchall()
        print(t, rows)
    left = sum(
        cur.execute("SELECT COUNT(*) FROM " + t + " WHERE difficulty = ?", (OLD,)).fetchone()[0]
        for t in tables
    )
    con.close()
    print("remaining rows with old value:", left)
    assert left == 0, "some rows still have the old value"
    print("done:", changed)


if __name__ == "__main__":
    main()
