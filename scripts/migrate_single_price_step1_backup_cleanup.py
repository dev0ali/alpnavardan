#!/usr/bin/env python3
"""گام ۱ و ۲: بک‌آپ دیتابیس + پاکسازی داده‌های تست (پیش از مایگریشن).

بند «پاکسازی قبل از مایگریشن» سند تغییرات:
- Booking با programSlug «تست کوه» (۵ ردیف) و «تست جدید» (۱ ردیف) — برنامه‌ای با آن slug وجود ندارد.
- Rating با slug «تست کوه» (جدول در همان مایگریشن حذف می‌شود؛ ردیف تست داخل آن).
- BookingOp با programSlug شروع‌شونده با sec-test- (داده تست امنیتی).
"""
import sqlite3
import shutil
import time
import os

DB = "/home/z/my-project/db/custom.db"
BACKUP_DIR = "/home/z/my-project/db-backups"
os.makedirs(BACKUP_DIR, exist_ok=True)

# ── بک‌آپ: checkpoint کردن WAL و کپی فایل اصلی ──
con = sqlite3.connect(DB)
con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
con.commit()

stamp = time.strftime("%Y-%m-%d_%H-%M-%S")
backup = os.path.join(BACKUP_DIR, f"custom.db.pre-single-price-{stamp}")
shutil.copy2(DB, backup)
print(f"[backup] {backup} ({os.path.getsize(backup):,} bytes)")

# ── گزارش وضعیت فعلی داده‌های تست ──
cur = con.cursor()

def count(sql, params=()):
    return cur.execute(sql, params).fetchone()[0]

print("\n--- قبل از پاکسازی ---")
print("Booking تست کوه:", count("SELECT COUNT(*) FROM Booking WHERE programSlug = ?", ("تست کوه",)))
print("Booking تست جدید:", count("SELECT COUNT(*) FROM Booking WHERE programSlug = ?", ("تست جدید",)))
print("Booking بدون برنامهٔ موجود:", count(
    "SELECT COUNT(*) FROM Booking b WHERE NOT EXISTS (SELECT 1 FROM Program p WHERE p.slug = b.programSlug)"))
print("BookingOp sec-test-:", count("SELECT COUNT(*) FROM BookingOp WHERE programSlug LIKE 'sec-test-%'"))
print("Rating همه:", count("SELECT COUNT(*) FROM Rating"))
print("Rating تست کوه:", count("SELECT COUNT(*) FROM Rating WHERE slug = ?", ("تست کوه",)))

# ── پاکسازی ──
d1 = cur.execute("DELETE FROM Booking WHERE programSlug IN (?, ?)", ("تست کوه", "تست جدید")).rowcount
d2 = cur.execute("DELETE FROM BookingOp WHERE programSlug LIKE 'sec-test-%'").rowcount
# جدول Rating در مایگریشن کاملاً حذف می‌شود؛ ردیف‌های تست داخلش می‌مانند تا آن زمان
con.commit()

print("\n--- بعد از پاکسازی ---")
print(f"حذف‌شده: Booking={d1}, BookingOp(sec-test-)={d2}")
print("Booking بدون برنامهٔ موجود (باید فقط ردیف‌های تست نباشد):", count(
    "SELECT COUNT(*) FROM Booking b WHERE NOT EXISTS (SELECT 1 FROM Program p WHERE p.slug = b.programSlug)"))

# بک‌آپِ پس از پاکسازی هم برای اطمینان (مایگریشن روی این نسخه اجرا می‌شود)
backup2 = os.path.join(BACKUP_DIR, f"custom.db.pre-migration-clean-{stamp}")
con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
con.commit()
con.close()
shutil.copy2(DB, backup2)
print(f"\n[backup] {backup2} ({os.path.getsize(backup2):,} bytes)")

# بررسی سلامت
con = sqlite3.connect(DB)
ok = con.execute("PRAGMA integrity_check").fetchone()[0]
print("integrity_check:", ok)
con.close()
