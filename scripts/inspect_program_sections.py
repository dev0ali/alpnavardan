#!/usr/bin/env python3
"""بازرسی دادهٔ برنامه‌ها: کدام بخش‌ها (روزشمار/اقامت/لوازم/سوالات/GPS) برای کدام برنامه پر شده است."""
import sqlite3, json, sys

db = sqlite3.connect("/home/z/my-project/db/custom.db")
db.row_factory = sqlite3.Row
rows = db.execute("SELECT slug, title, status, itinerary, meals, gear, faq, image FROM Program ORDER BY slug").fetchall()

print(f"{'slug':<38} {'روزشمار':>8} {'اقامت':>7} {'لوازم':>6} {'سوالات':>7}")
print("-" * 75)
for r in rows:
    def count(field, key):
        try:
            v = json.loads(r[field] or "[]")
            if isinstance(v, list):
                # برای itinerary/meals: ردیف‌های دارای محتوا؛ برای gear: گروه‌ها؛ faq: آیتم‌ها
                if field in ("itinerary", "meals"):
                    return sum(1 for x in v if (x.get("title") or "").strip() or (x.get("stay") or "").strip())
                if field == "gear":
                    return sum(1 for g in v for it in [g.get("items", [])] if it)
                return len(v)
        except Exception:
            return -1
    print(f"{r['slug']:<38} {count('itinerary','t'):>8} {count('meals','m'):>7} {count('gear','g'):>6} {count('faq','f'):>7}")

print()
print("=== تعداد کل برنامه‌ها:", len(rows))
print()
print("=== نمونهٔ کامل itinerary زردکوه ===")
zk = db.execute("SELECT itinerary FROM Program WHERE slug LIKE '%zardkuh%' OR slug LIKE '%kolonchin%'").fetchone()
if zk:
    it = json.loads(zk["itinerary"] or "[]")
    for d in it:
        print(f"  روز: {d.get('title','')!r} | {d.get('desc','')[:80]!r}")
print()
print("=== نمونهٔ meals زردکوه ===")
zk2 = db.execute("SELECT meals FROM Program WHERE slug LIKE '%zardkuh%' OR slug LIKE '%kolonchin%'").fetchone()
if zk2:
    for m in json.loads(zk2["meals"] or "[]"):
        print(f"  stay={m.get('stay','')!r} services={ (m.get('services') or '')[:80]!r}")
