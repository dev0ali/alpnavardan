#!/usr/bin/env python3
"""بازیابی دیتابیس جاری از نسخهٔ v3 آپلودی کاربر (پس از recycle ساعت ۲۰:۳۹)

- با API بکاپ SQLite می‌نویسد (سازگار با سرور روشن و WAL) — نه cp خام
- در پایان wal_checkpoint(TRUNCATE) تا همهٔ داده در فایل اصلی بنشیند
  و کامیت گیت snapshot کامل بگیرد
- upload/custom.db فقط خوانده می‌شود و دست‌نخورده می‌ماند
"""
import sqlite3

SRC = "/home/z/my-project/upload/custom.db"   # v3 آپلودی — تنها نسخهٔ کامل باقی‌مانده
DST = "/home/z/my-project/db/custom.db"       # دیتابیس جاری (خالی‌شده بعد از recycle)

src = sqlite3.connect(f"file:{SRC}?mode=ro", uri=True)
dst = sqlite3.connect(DST, timeout=15)
dst.execute("PRAGMA busy_timeout=15000")
src.backup(dst)
print("integrity پس از بازیابی:", dst.execute("PRAGMA integrity_check").fetchone()[0])
tables = [r[0] for r in dst.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
total = 0
for t in sorted(tables):
    n = dst.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    total += n
    print(f"  {t}: {n}")
print(f"جمع ردیف‌ها: {total}")
dst.execute("PRAGMA wal_checkpoint(TRUNCATE)")
dst.commit()
dst.close()
src.close()
print("checkpoint انجام شد — همهٔ داده در فایل اصلی است و آمادهٔ کامیت گیت")
