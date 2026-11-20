#!/usr/bin/env python3
"""اسموک‌تست اصلاحیهٔ بند ۴ — بازگشایی ظرفیت با شرط‌های سه‌گانه.

سه سناریو روی یک برنامهٔ تستی (مستقیم روی دیتابیس ساخته/پاک می‌شود):
  A) ذخیرهٔ ادمین بدون تغییر ظرفیت، وضعیت دستی «تکمیل ظرفیت» → باید بماند
     (کد قبلی اشتباهی به «در حال ثبت‌نام» برمی‌گرداند).
  B) ذخیرهٔ ادمین با افزایش ظرفیت از وضعیت «تکمیل ظرفیت» بدون تغییر وضعیت →
     باید به «در حال ثبت‌نام» باز شود + ردیف لیست انتظار مهر بخورد.
  C) تغییر دستی وضعیت «تکمیل ظرفیت» → «در حال ثبت‌نام» → فقط اعلان.
"""
import json
import sqlite3
import time
import urllib.request

DB = "/home/z/my-project/db/custom.db"
BASE = "http://localhost:3000"
TOKEN = open("/tmp/admin-test-token.txt").read().strip()
SLUG = "amend2-capacity-smoke"

def api(method, path, body=None):
    req = urllib.request.Request(
        BASE + path,
        method=method,
        headers={"Cookie": f"cg_session={TOKEN}", "Content-Type": "application/json"},
        data=json.dumps(body).encode() if body is not None else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")

def db_state():
    con = sqlite3.connect(DB)
    row = con.execute(
        "SELECT status, capacity, booked FROM Program WHERE slug=?", (SLUG,)
    ).fetchone()
    con.close()
    return row

def make_program(status, capacity, booked):
    con = sqlite3.connect(DB)
    con.execute("DELETE FROM Program WHERE slug=?", (SLUG,))
    con.execute(
        "INSERT INTO Program (id, slug, title, peakName, category, province, difficulty, status,"
        " durationDays, nights, maxAlt, price, isFree, startDateLabel, endDateLabel, startISO,"
        " endISO, regDeadlineLabel, capacity, booked, image, summary, description, itinerary,"
        " meals, gear, faq, includes, excludes, guide, departureTime, returnTime, trackSlug,"
        " forecastUrl, forecastCacheHours, published, createdAt)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))",
        ("smoke-1", SLUG, "تست ظرفیت", "قلهٔ آزمایشی", "یک‌روزه", "تهران", "ساده", status,
         1, 0, 3000, 500000, 0, "۱ آذر", "۱ آذر", "2026-12-20", "2026-12-20", "", capacity, booked,
         "", "تست", "تست", "[]", "[]", "[]", "[]", "[]", "[]", "{}", "", "", "", "", 6, 1),
    )
    pid = con.execute("SELECT id FROM Program WHERE slug=?", (SLUG,)).fetchone()[0]
    con.commit()
    con.close()
    return pid

def waitlist_row():
    con = sqlite3.connect(DB)
    con.execute("DELETE FROM ProgramNotifyRequest WHERE programSlug=?", (SLUG,))
    # یک ردیف لیست انتظار برای عضو ادمین (خود تست) — notifiedAt خالی
    con.execute(
        "INSERT INTO ProgramNotifyRequest (id, programSlug, memberId, kind, fullName, phone,"
        " guests, hasVehicle, note, seenByAdmin, createdAt, notifiedAt)"
        " VALUES ('smoke-wl', ?, 'cmupminoi0000vnlwk3tv80a2', 'waitlist', 'تست', '09120000000',"
        " 1, 0, '', 0, datetime('now'), NULL)",
        (SLUG,),
    )
    con.commit()
    con.close()

def notified():
    con = sqlite3.connect(DB)
    r = con.execute(
        "SELECT notifiedAt FROM ProgramNotifyRequest WHERE id='smoke-wl'"
    ).fetchone()
    con.close()
    return r[0] is not None if r else None

ok = True
def check(name, cond, detail=""):
    global ok
    print(("PASS" if cond else "FAIL"), name, detail)
    ok = ok and cond

# ── سناریو A: توقف دستی باید بماند ──
pid = make_program("در حال ثبت‌نام", 10, 2)
st, body = api("PUT", "/api/admin/programs", {
    "id": pid, "slug": SLUG, "title": "تست ظرفیت", "peakName": "قلهٔ آزمایشی",
    "category": "یک‌روزه", "province": "تهران", "difficulty": "ساده",
    "status": "تکمیل ظرفیت", "durationDays": 1, "nights": 0, "maxAlt": 3000,
    "price": 500000, "capacity": 10, "published": True,
})
time.sleep(1.0)
row = db_state()
check("A: توقف دستی «تکمیل ظرفیت» با جا خالی می‌ماند",
      row[0] == "تکمیل ظرفیت", f"(status={row[0]}, remaining={row[1]-row[2]})")

# ── سناریو A۲: ذخیرهٔ بی‌ربط (تغییر عنوان) نباید بازگشایی کند ──
st, body = api("PUT", "/api/admin/programs", {
    "id": pid, "slug": SLUG, "title": "تست ظرفیت ۲", "peakName": "قلهٔ آزمایشی",
    "category": "یک‌روزه", "province": "تهران", "difficulty": "ساده",
    "status": "تکمیل ظرفیت", "durationDays": 1, "nights": 0, "maxAlt": 3000,
    "price": 500000, "capacity": 10, "published": True,
})
time.sleep(1.0)
row = db_state()
check("A2: ذخیرهٔ عادی (بدون افزایش ظرفیت) بازگشایی نمی‌کند",
      row[0] == "تکمیل ظرفیت", f"(status={row[0]})")

# ── سناریو B: افزایش ظرفیت از «تکمیل ظرفیت» بدون تغییر وضعیت → بازگشایی ──
waitlist_row()
st, body = api("PUT", "/api/admin/programs", {
    "id": pid, "slug": SLUG, "title": "تست ظرفیت ۲", "peakName": "قلهٔ آزمایشی",
    "category": "یک‌روزه", "province": "تهران", "difficulty": "ساده",
    "status": "تکمیل ظرفیت", "durationDays": 1, "nights": 0, "maxAlt": 3000,
    "price": 500000, "capacity": 15, "published": True,
})
time.sleep(2.0)
row = db_state()
check("B: افزایش ظرفیت → بازگشایی خودکار",
      row[0] == "در حال ثبت‌نام", f"(status={row[0]}, cap={row[1]})")
check("B: ردیف لیست انتظار مهر خورد (اعلان رفت)", notified() is True,
      f"(notified={notified()})")

# ── سناریو C: تغییر دستی به «در حال ثبت‌نام» → فقط اعلان ──
make_program("تکمیل ظرفیت", 8, 3)
pid2_row = db_state()
waitlist_row()
st, body = api("PUT", "/api/admin/programs", {
    "id": pid, "slug": SLUG, "title": "تست ظرفیت ۲", "peakName": "قلهٔ آزمایشی",
    "category": "یک‌روزه", "province": "تهران", "difficulty": "ساده",
    "status": "در حال ثبت‌نام", "durationDays": 1, "nights": 0, "maxAlt": 3000,
    "price": 500000, "capacity": 8, "published": True,
})
time.sleep(2.0)
row = db_state()
check("C: تغییر دستی وضعیت به «در حال ثبت‌نام» اعمال شد",
      row[0] == "در حال ثبت‌نام", f"(status={row[0]})")
check("C: لیست انتظار اطلاع داده شد", notified() is True, f"(notified={notified()})")

# ── سناریو D: بسته‌شدن خودکار با پرشدن ظرفیت ──
st, body = api("PUT", "/api/admin/programs", {
    "id": pid, "slug": SLUG, "title": "تست ظرفیت ۲", "peakName": "قلهٔ آزمایشی",
    "category": "یک‌روزه", "province": "تهران", "difficulty": "ساده",
    "status": "در حال ثبت‌نام", "durationDays": 1, "nights": 0, "maxAlt": 3000,
    "price": 500000, "capacity": 3, "published": True,  # booked=3 → پُر
})
time.sleep(1.0)
row = db_state()
check("D: کاهش ظرفیت تا پر شدن → «تکمیل ظرفیت»",
      row[0] == "تکمیل ظرفیت", f"(status={row[0]}, cap={row[1]}, booked={row[2]})")

# ── پاکسازی ──
con = sqlite3.connect(DB)
con.execute("DELETE FROM Program WHERE slug=?", (SLUG,))
con.execute("DELETE FROM ProgramNotifyRequest WHERE programSlug=?", (SLUG,))
con.execute("DELETE FROM Notification WHERE link LIKE ?", (f"/programs/{SLUG}%",))
con.execute("DELETE FROM Notification WHERE link = '/programs/' || ?", (SLUG,))
con.commit()
con.close()
print("cleanup done")
raise SystemExit(0 if ok else 1)
