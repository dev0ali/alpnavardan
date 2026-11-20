#!/usr/bin/env python3
"""پاک‌سازی کامل کاربران تست و داده‌های تستی (خواستهٔ صاحب سایت).

حذف می‌شود:
- ۲۱ کاربر تست: «SEC-TEST کاربر موقت» ×۱۸ + «تست کول‌داون پیامک» + «تست ورود دومرحله‌ای» ×۲
  (به‌همراه نشست‌ها، بوکمارک‌ها، IP-logها و اعلان‌های خوانده‌شده‌شان)
- نشست‌های یتیم (memberId بدون کاربر)
- همهٔ ثبت‌نام‌های تستی (۱۰ ردیف — سایت پیش از راه‌اندازی است) + لاگ عملیاتشان؛
  شمارندهٔ booked برنامه‌های seed به مقادیر seed برمی‌گردد
- همهٔ اعلان‌ها (۱۱ — همگی تستی: خوش‌آمد ادمین آزمایشی، تست لیست انتظار، SEC TEST و…)
- پیام تماس تستی، لاگ ارسال پیامک/ایمیل، چالش‌های OTP/بازیابی
- لاگ‌های تستی: AuthLog / AuditLog / PageVisit / ReportFeedback

می‌ماند: ادمین + ۵ هم‌تیمی seed، برنامه‌ها/گزارش‌ها/مقالات/قله‌ها/ترک‌ها/
گالری/نظرات/نظرسنجی‌ها و همهٔ تنظیمات سایت.
"""

import sqlite3
import shutil
import time

DB = "/home/z/my-project/db/custom.db"
BAK = "/home/z/my-project/db/custom.pre-test-cleanup-2026-11-20.bak"

# ── بکاپ پیش از تغییر ──
shutil.copy2(DB, BAK)
print(f"backup → {BAK}")

db = sqlite3.connect(DB, timeout=30)
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()

# ── ۱) کاربران تست + وابستگان ──
test_names = ("SEC-TEST کاربر موقت", "تست کول\u200cداون پیامک", "تست ورود دومرحله\u200cای")
ph = ",".join("?" * len(test_names))
ids = [r[0] for r in cur.execute(f"SELECT id FROM Member WHERE fullName IN ({ph})", test_names)]
print("test members:", len(ids))
assert len(ids) == 21, f"expected 21 test members, got {len(ids)}"
mph = ",".join("?" * len(ids))
cur.execute(f"DELETE FROM MemberSession WHERE memberId IN ({mph})", ids)
print("  sessions:", cur.rowcount)
cur.execute(f"DELETE FROM MemberBookmark WHERE memberId IN ({mph})", ids)
print("  bookmarks:", cur.rowcount)
cur.execute(f"DELETE FROM MemberIpLog WHERE userId IN ({mph})", ids)
print("  ip logs:", cur.rowcount)
cur.execute(f"DELETE FROM NotificationRead WHERE memberId IN ({mph})", ids)
print("  reads:", cur.rowcount)
cur.execute(f"DELETE FROM Member WHERE id IN ({mph})", ids)
print("  members:", cur.rowcount)

# ── ۲) نشست‌های یتیم ──
cur.execute("DELETE FROM MemberSession WHERE memberId NOT IN (SELECT id FROM Member)")
print("orphan sessions:", cur.rowcount)

# ── ۳) booked برنامه‌های seed → مقادیر seed (حذف اثر ثبت‌نام‌های تست فعال) ──
SEED_BOOKED = {
    "damavand-south": 12,
    "alamkuh-hakal": 8,
    "training-camp-tehran": 9,
    "sabalan-northeast": 5,
    "tochal-night": 17,
    "zagros-spring": 6,
}
for slug, booked in SEED_BOOKED.items():
    cur.execute("UPDATE Program SET booked = ? WHERE slug = ?", (booked, slug))
    print(f"  booked reset: {slug} -> {booked}")

# ── ۴) ثبت‌نام‌های تستی + عملیاتشان ──
cur.execute("DELETE FROM BookingOp")
print("booking ops:", cur.rowcount)
cur.execute("DELETE FROM Booking")
print("bookings:", cur.rowcount)

# ── ۵) اعلان‌های تستی (همه) ──
cur.execute("DELETE FROM NotificationRead")
print("notification reads:", cur.rowcount)
cur.execute("DELETE FROM Notification")
print("notifications:", cur.rowcount)

# ── ۶) پیام تماس تستی ──
cur.execute("DELETE FROM ContactMessage")
print("contact messages:", cur.rowcount)

# ── ۷) لاگ ارسال پیام و چالش‌های یک‌بارمصرف ──
cur.execute("DELETE FROM MessageLog")
print("message logs:", cur.rowcount)
cur.execute("DELETE FROM OtpChallenge")
print("otp challenges:", cur.rowcount)
cur.execute("DELETE FROM VerifyChallenge")
print("verify challenges:", cur.rowcount)
cur.execute("DELETE FROM PasswordResetChallenge")
print("reset challenges:", cur.rowcount)

# ── ۸) لاگ‌های تستی ──
cur.execute("DELETE FROM AuthLog")
print("auth logs:", cur.rowcount)
cur.execute("DELETE FROM AuditLog")
print("audit logs:", cur.rowcount)
cur.execute("DELETE FROM PageVisit")
print("page visits:", cur.rowcount)
cur.execute("DELETE FROM ReportFeedback")
print("report feedback:", cur.rowcount)

db.commit()

# ── checkpoint تا تغییرات در فایل اصلی بنشیند ──
res = cur.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()
print("wal_checkpoint:", res)

# ── تأیید نهایی ──
print("\n── تأیید ──")
print("integrity:", cur.execute("PRAGMA integrity_check").fetchone()[0])
print("members:", cur.execute("SELECT COUNT(*) FROM Member").fetchone()[0], "(انتظار: ۶)")
for r in cur.execute("SELECT fullName, role FROM Member").fetchall():
    print("   ", r)
print("bookings:", cur.execute("SELECT COUNT(*) FROM Booking").fetchone()[0], "(انتظار: ۰)")
print("notifications:", cur.execute("SELECT COUNT(*) FROM Notification").fetchone()[0], "(انتظار: ۰)")
print("programs:", cur.execute("SELECT COUNT(*) FROM Program").fetchone()[0], "(انتظار: ۱۱)")
print("reports:", cur.execute("SELECT COUNT(*) FROM Report").fetchone()[0], "(انتظار: ۴)")
print("articles:", cur.execute("SELECT COUNT(*) FROM Article").fetchone()[0], "(انتظار: ۶)")
print("settings:", cur.execute("SELECT COUNT(*) FROM Setting").fetchone()[0])
db.close()
print("\nOK — cleanup done")
