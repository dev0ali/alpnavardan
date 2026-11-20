#!/usr/bin/env python3
"""اسموک‌تست اصلاحیهٔ بند ۵ — جریان کامل خبرم کن / لیست انتظار.

سناریوها (با نشست کاربر عادی):
  ۱) «به‌زودی» → POST بدون kind → subscribe notify (kind از سرور)
  ۲) GET → subscribed=true
  ۳) DELETE → subscribed=false
  ۴) «تکمیل ظرفیت» → POST فرم لیست انتظار → waitlisted
  ۵) POST دوباره (upsert) → باید موفق باشد نه ۴۰۹ «قبلاً ثبت شده‌اید»
  ۶) «در حال ثبت‌نام» → POST → ۴۰۹
  ۷) ثبت‌نام فعال + لیست انتظار → ۴۰۹
  ۸) کلید یکتای دوستونی: فقط یک ردیف
"""
import json
import sqlite3
import time
import urllib.request
import urllib.error

DB = "/home/z/my-project/db/custom.db"
BASE = "http://localhost:3000"
TOKEN = open("/tmp/member-test-token.txt").read().strip()
MEMBER_ID = open("/tmp/member-test-id.txt").read().strip()

def api(method, path, body=None, token=TOKEN):
    req = urllib.request.Request(
        BASE + path, method=method,
        headers={"Cookie": f"cg_session={token}", "Content-Type": "application/json"},
        data=json.dumps(body).encode() if body is not None else None,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")

def rows():
    con = sqlite3.connect(DB)
    r = con.execute(
        "SELECT kind, fullName, guests, notifiedAt, seenByAdmin FROM ProgramNotifyRequest"
        " WHERE memberId=? AND programSlug IN ('sabalan-alvars','amend2-full-test')",
        (MEMBER_ID,),
    ).fetchall()
    con.close()
    return r

ok = True
def check(name, cond, detail=""):
    global ok
    print(("PASS" if cond else "FAIL"), name, detail)
    ok = ok and cond

# sabalan-alvars = «به‌زودی»
# ── ۱) subscribe بدون ارسال kind (سرور خودش تعیین می‌کند) ──
st, d = api("POST", "/api/program-notify", {"programSlug": "sabalan-alvars"})
check("۱) به‌زودی → subscribed", st == 200 and d.get("subscribed") is True, f"({st} {d})")

# ── ۲) GET ──
st, d = api("GET", "/api/program-notify?slug=sabalan-alvars")
check("۲) GET subscribed=true", st == 200 and d.get("subscribed") is True, f"({d})")

# ── ۳) unsubscribe ──
st, d = api("DELETE", "/api/program-notify", {"programSlug": "sabalan-alvars", "kind": "notify"})
check("۳) لغو → subscribed=false", st == 200 and d.get("subscribed") is False, f"({st} {d})")

# ── برنامهٔ تستی «تکمیل ظرفیت» ──
con = sqlite3.connect(DB)
con.execute("DELETE FROM Program WHERE slug='amend2-full-test'")
con.execute("DELETE FROM ProgramNotifyRequest WHERE programSlug='amend2-full-test'")
con.execute(
    "INSERT INTO Program (id, slug, title, peakName, category, province, difficulty, status,"
    " durationDays, nights, maxAlt, price, isFree, startDateLabel, endDateLabel, startISO,"
    " endISO, regDeadlineLabel, capacity, booked, image, summary, description, itinerary,"
    " meals, gear, faq, includes, excludes, guide, departureTime, returnTime, trackSlug,"
    " forecastUrl, forecastCacheHours, published, createdAt)"
    " VALUES ('smoke-2','amend2-full-test','تست لیست انتظار','قلهٔ آزمایشی','یک‌روزه','تهران','ساده',"
    " 'تکمیل ظرفیت',1,0,3000,500000,0,'۱ آذر','۱ آذر','2026-12-20','2026-12-20','',5,5,'','تست','تست',"
    " '[]','[]','[]','[]','[]','[]','{}','','','','',6,1,datetime('now'))"
)
con.commit()
con.close()

WL = {
    "programSlug": "amend2-full-test",
    "fullName": "کاربر تستی بند ۵",
    "phone": "09121110000",
    "guests": 2,
    "hasVehicle": True,
    "note": "تست",
}

# ── ۴) لیست انتظار ──
st, d = api("POST", "/api/program-notify", WL)
check("۴) تکمیل ظرفیت → waitlisted", st == 200 and d.get("waitlisted") is True, f"({st} {d})")

# ── ۵) درخواست مجدد = upsert (نه ۴۰۹) ──
WL2 = {**WL, "guests": 3, "note": "بروزرسانی"}
st, d = api("POST", "/api/program-notify", WL2)
check("۵) درخواست مجدد → upsert موفق", st == 200 and d.get("waitlisted") is True, f"({st} {d})")

r = rows()
check("۵b) فقط یک ردیف با دادهٔ تازه", len([x for x in r if x[0] == "waitlist"]) == 1,
      f"({[x[:3] for x in r]})")
wl_row = [x for x in r if x[0] == "waitlist"]
check("۵c) guests=3 بروزرسانی شد", wl_row and wl_row[0][2] == 3, f"({wl_row[0][2] if wl_row else '-'})")

# ── ۶) برنامهٔ «در حال ثبت‌نام» → ۴۰۹ ──
st, d = api("POST", "/api/program-notify", {**WL, "programSlug": "tochal-night"})
check("۶) در حال ثبت‌نام → ۴۰۹", st == 409, f"({st} {d.get('error', '')[:50]})")

# ── ۷) ثبت‌نام فعال → ۴۰۹ برای لیست انتظار ──
con = sqlite3.connect(DB)
con.execute("DELETE FROM Booking WHERE memberId=? AND programSlug='amend2-full-test'", (MEMBER_ID,))
con.execute(
    "INSERT INTO Booking (id, memberId, programSlug, fullName, phone, email, guests,"
    " companionsJson, hasVehicle, note, trackingCode, status, createdAt, opId, activeKey)"
    " VALUES ('smoke-bk', ?, 'amend2-full-test', 'کاربر تستی', '09121110000', '', 1, '[]', 0,"
    " '', '12345', 'در حال بررسی', datetime('now'), NULL, NULL)",
    (MEMBER_ID,),
)
con.commit()
con.close()
st, d = api("POST", "/api/program-notify", WL)
check("۷) ثبت‌نام فعال → ۴۰۹", st == 409, f"({st} {d.get('error', '')[:60]})")

# ── ۸) لغو لیست انتظار ──
st, d = api("DELETE", "/api/program-notify", {"programSlug": "amend2-full-test", "kind": "waitlist"})
check("۸) لغو لیست انتظار", st == 200 and d.get("waitlisted") is False, f"({st} {d})")

# ── پاکسازی ──
con = sqlite3.connect(DB)
con.execute("DELETE FROM Booking WHERE id='smoke-bk'")
con.execute("DELETE FROM Program WHERE slug='amend2-full-test'")
con.execute("DELETE FROM ProgramNotifyRequest WHERE programSlug='amend2-full-test'")
con.execute("DELETE FROM ProgramNotifyRequest WHERE memberId=? AND programSlug='sabalan-alvars'", (MEMBER_ID,))
con.commit()
con.close()
print("cleanup done")
raise SystemExit(0 if ok else 1)
