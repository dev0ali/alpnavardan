#!/usr/bin/env python3
"""اعمال مجدد پاک‌سازی مستندشدهٔ QA (گزارش §۲-۳) بعد از برگشت WAL:
- حذف ۵ کاربر تستی «SEC-TEST کاربر موقت» + نشستشان
- حذف ۲۴ اعلان نویز (actor = SEC TEST / تست بازیابی ۷) + سطرهای خوانده‌شدهٔ مربوطه
- checkpoint ترانسکت WAL تا تغییرات در فایل اصلی دیتابیس بنشیند و با ری‌استارت گم نشود
"""
import sqlite3

db = sqlite3.connect("db/custom.db", timeout=30)
db.execute("PRAGMA busy_timeout=30000")

ids = [r[0] for r in db.execute("SELECT id FROM Member WHERE fullName='SEC-TEST کاربر موقت'")]
assert len(ids) == 5, f"انتظار ۵ کاربر تستی بود، {len(ids)} پیدا شد"
ph = ",".join("?" * len(ids))

noise_ids = [r[0] for r in db.execute("SELECT id FROM Notification WHERE actor IN ('SEC TEST','تست بازیابی ۷')")]
print("اعلان‌های نویز:", len(noise_ids))

cur = db.cursor()
if noise_ids:
    nph = ",".join("?" * len(noise_ids))
    cur.execute(f"DELETE FROM NotificationRead WHERE notificationId IN ({nph})", noise_ids)
    print("NotificationRead حذف‌شده:", cur.rowcount)
    cur.execute(f"DELETE FROM Notification WHERE id IN ({nph})", noise_ids)
    print("Notification حذف‌شده:", cur.rowcount)
cur.execute(f"DELETE FROM MemberSession WHERE memberId IN ({ph})", ids)
print("نشست حذف‌شده:", cur.rowcount)
cur.execute(f"DELETE FROM Member WHERE id IN ({ph})", ids)
print("کاربر تستی حذف‌شده:", cur.rowcount)

db.commit()

# ── checkpoint تا تغییرات در فایل اصلی بنشیند (نه فقط WAL) ──
res = db.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()
print("wal_checkpoint(TRUNCATE):", res)

# ── تأیید نهایی ──
print("\n── تأیید ──")
print("Member:", db.execute("SELECT COUNT(*) FROM Member").fetchone()[0], "(انتظار: ۶)")
print("SEC-TEST باقی‌مانده:", db.execute("SELECT COUNT(*) FROM Member WHERE fullName='SEC-TEST کاربر موقت'").fetchone()[0], "(انتظار: ۰)")
print("Notification:", db.execute("SELECT COUNT(*) FROM Notification").fetchone()[0], "(انتظار: ۱)")
print("NotificationRead:", db.execute("SELECT COUNT(*) FROM NotificationRead").fetchone()[0])
print("integrity:", db.execute("PRAGMA integrity_check").fetchone()[0])
db.close()
print("\n✓ پاک‌سازی انجام و checkpoint شد")
