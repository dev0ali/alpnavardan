#!/usr/bin/env python3
"""Build the Phase 2 shortlist of OSM peaks to verify on Wikiloc."""
import difflib
import json
import re
import sqlite3

from phase2_analyze import norm, hav

DB = "/home/z/my-project/db/custom.db"
CANDS = "/home/z/my-project/scripts/phase2_candidates.json"
OUT = "/home/z/my-project/scripts/phase2_shortlist.json"

# names that are common nouns / places, not identifiable summits
GENERIC = {
    "نمک", "کیش", "بوم", "دری", "تخت", "سیدی", "سردان", "تپا", "تاپو", "سر",
    "ایستگاه", "سرویس نمکری", "انیس 3", "انیس 2", "قله فرعی", "قله شمالی",
    "درویش", "سیدی", "تَلی باغ", "کمردشت", "دشت کاه", "دشتک سرا", "اسب دشت",
    "پهلم دشت", "گزل دره", "سیاه دره", "کلین دره", "نیا دره بزرگ", "هزاردره",
    "تل خاکی", "خاکینگ", "گچ کین", "سنگ بنک", "سنگلستان", "سیاه سنگ",
    "سنگ دراز", "سنگبان", "کله سنگ", "سنگ کلوم", "سنگسرک", "آبکوه گلویک",
    "آب عسل", "آبغوز", "چشمه آخان", "چهل چشمه", "شاه نشین تخت(نور)",
    "شاه محمد قلعه", "کیجا قلعه", "گرم دره داغی", "سیاه سنگ یک",
}


def load_existing():
    con = sqlite3.connect(DB)
    cur = con.cursor()
    ex = []
    for name, lat, lng, extra in cur.execute("SELECT name, lat, lng, extraMarkers FROM Peak"):
        ex.append((name, lat, lng))
        try:
            markers = json.loads(extra or "[]")
        except Exception:
            markers = []
        for m in markers:
            if isinstance(m, dict) and isinstance(m.get("lat"), (int, float)):
                ex.append((m.get("name") or name, float(m["lat"]), float(m["lng"])))
    con.close()
    return ex


def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0
    r = difflib.SequenceMatcher(None, a, b).ratio()
    if a in b or b in a:
        r = max(r, 0.85)
    return r


def main():
    cands = json.load(open(CANDS, encoding="utf-8"))
    existing = load_existing()
    out = []
    for x in cands:
        if x["ele"] < 3000 or x["dist"] < 2:
            continue
        strong = (x["ele"] >= 3500 or bool(x["tags"].get("name:en"))
                  or (x["prom"] or 0) >= 150 or bool(x["wikidata"] or x["wikipedia"]))
        if not strong:
            continue
        if x["name"].strip() in GENERIC:
            continue
        if x["same_name_far"]:
            continue
        # fuzzy duplicate of an existing peak within 3 km
        dup = False
        for name, la, lo in existing:
            if hav(x["lat"], x["lng"], la, lo) <= 3.0 and sim(x["name"], name) >= 0.85:
                dup = True
                break
        if dup:
            continue
        # province from the nearest existing peak (refined later by Nominatim)
        out.append(x)
    out.sort(key=lambda x: (-x["ele"], x["name"]))
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("shortlist", len(out))
    from collections import Counter
    print(Counter(x["near"] for x in out).most_common(10))
    print("top:")
    for x in out[:10]:
        print(f"  {x['name']} {x['ele']:.0f} d={x['dist']}")


if __name__ == "__main__":
    main()
