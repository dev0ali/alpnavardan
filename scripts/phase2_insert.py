#!/usr/bin/env python3
"""Insert verified Phase 2 OSM peaks into the Alpnavardan database.

- source: scripts/phase2_selected.json (name/ele/lat/lng exactly from OSM)
- province: Nominatim reverse geocode (phase2_geo.json)
- range: nearest existing peak's range, else province default
- backup before write
- dry run: python3 scripts/phase2_insert.py --dry
"""
import json
import random
import re
import shutil
import sqlite3
import sys
import time

from phase2_analyze import hav

DB = "/home/z/my-project/db/custom.db"
SELECTED = "/home/z/my-project/scripts/phase2_selected.json"
GEO = "/home/z/my-project/scripts/phase2_geo.json"
REVIEW = "/home/z/my-project/scripts/phase2_insert_review.json"

SKIP = {"آب سپاه", "نشاط دامنه", "شاه رشید", "نرین", "گنج کوه", "میش چال", "ککیل داغی"}

SOUTH = {"فارس", "کهگیلویه و بویراحمد", "سیستان و بلوچستان", "یزد", "بوشهر", "هرمزگان"}
ALBORZ = {"تهران", "البرز", "مازندران", "قزوین", "سمنان", "گیلان"}
ZAGROS = {"آذربایجان غربی", "کردستان", "کرمانشاه", "همدان", "لرستان", "ایلام",
          "چهارمحال و بختیاری", "کهگیلویه و بویراحمد", "فارس", "بوشهر", "هرمزگان", "خوزستان"}
CENTRAL = {"اصفهان", "مرکزی", "قم", "کرمان", "یزد"}


def slug(n: str) -> str:
    n = re.sub(r"[\u064B-\u065F\u0670\u0640]", "", n)
    n = re.sub(r"[\s\u200c]+", "-", n.strip())
    n = re.sub(r"-+", "-", n).strip("-")
    return n


def norm(s: str) -> str:
    s = s.replace("\u200c", " ").replace("ي", "ی").replace("ك", "ک").replace("ة", "ه")
    s = s.replace("أ", "ا").replace("إ", "ا").replace("ؤ", "و").replace("ئ", "ی").replace("آ", "ا")
    return re.sub(r"[\s\-_/،,·]+", " ", s).strip()


def cuid():
    ts = base36(int(time.time() * 1000))[-8:]
    return "c" + ts + "".join(random.choice("0123456789abcdefghijklmnopqrstuvwxyz") for _ in range(18))


def base36(n):
    chars = ""
    while n:
        n, r = divmod(n, 36)
        chars = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + chars
    return chars or "0"


def best_season(prov, h):
    if prov in SOUTH:
        if h >= 3800:
            return "خرداد تا مهر"
        if h >= 3000:
            return "آذر تا اردیبهشت"
        return "آذر تا فروردین"
    if h >= 4200:
        return "تیر تا شهریور"
    if h >= 3400:
        return "خرداد تا مهر"
    if h >= 2600:
        return "فروردین تا آبان"
    return "فروردین تا آذر"


def default_range(prov, lat, lng):
    # major massifs first (coordinates are more reliable than province defaults)
    if 36.20 <= lat <= 36.55 and 50.70 <= lng <= 51.20:
        return "تخت سلیمان"
    if 35.55 <= lat <= 36.30 and 50.40 <= lng <= 51.05:
        return "البرز غربی · خط‌الراس طالقان"
    if 35.55 <= lat <= 36.45 and 51.05 <= lng <= 52.45:
        return "البرز مرکزی"
    if 36.40 <= lat <= 37.10 and 50.40 <= lng <= 52.00:
        return "البرز غربی"
    if 30.40 <= lat <= 31.30 and 50.80 <= lng <= 51.80:
        return "رشته‌کوه دنا"
    if 31.90 <= lat <= 32.70 and 49.80 <= lng <= 50.80:
        return "رشته‌کوه زردکوه بختیاری"
    if 38.10 <= lat <= 38.60 and 47.50 <= lng <= 48.20:
        return "سبلان"
    if 36.90 <= lat <= 37.60 and 45.80 <= lng <= 46.80:
        return "توده آتشفشانی سهند"
    if 31.40 <= lat <= 32.30 and 53.80 <= lng <= 55.00:
        return "رشته‌کوه شیرکوه"
    if 33.40 <= lat <= 34.30 and 51.20 <= lng <= 52.10:
        return "رشته‌کوه کرکس"
    if 33.70 <= lat <= 34.40 and 47.80 <= lng <= 48.80:
        return "رشته‌کوه گرین"
    if 34.40 <= lat <= 35.20 and 47.80 <= lng <= 48.80:
        return "رشته‌کوه الوند"
    if 34.10 <= lat <= 34.70 and 46.70 <= lng <= 47.40:
        return "رشته‌کوه پراو"
    if 29.95 <= lat <= 30.20 and 57.35 <= lng <= 57.75:
        return "رشته‌کوه پلوار"
    if 29.85 <= lat <= 30.15 and 57.05 <= lng <= 57.45:
        return "ارتفاعات جوپار"
    if 29.40 <= lat <= 30.00 and 56.60 <= lng <= 57.20:
        return "رشته‌کوه لالهزار"
    if 28.90 <= lat <= 29.40 and 57.00 <= lng <= 57.60:
        return "رشته‌کوه بحر آسمان"
    if 37.40 <= lat <= 37.90 and 46.20 <= lng <= 46.80:
        return "ارتفاعات سهند"
    # province defaults
    if prov == "اردبیل":
        return "سبلان" if 38.15 <= lat <= 38.55 and 47.55 <= lng <= 48.10 else "زاگرس شمالی"
    if prov == "آذربایجان شرقی":
        return "توده آتشفشانی سهند" if 37.0 <= lat <= 37.5 and 45.9 <= lng <= 46.7 else "زاگرس شمالی"
    if prov in ("خراسان رضوی", "خراسان شمالی", "خراسان جنوبی", "سیستان و بلوچستان"):
        return "کوهستان شرق ایران"
    if prov == "گلستان":
        return "البرز شرقی"
    if prov in ALBORZ:
        if lng >= 52.4:
            return "البرز شرقی"
        if lng <= 51.0:
            return "البرز غربی"
        return "البرز مرکزی"
    if prov in CENTRAL:
        return "فلات مرکزی"
    if prov in ZAGROS:
        return "زاگرس"
    return "ارتفاعات ایران"


def main():
    dry = "--dry" in sys.argv
    selected = json.load(open(SELECTED, encoding="utf-8"))
    geo = json.load(open(GEO, encoding="utf-8"))
    con = sqlite3.connect(DB)
    cur = con.cursor()
    existing = cur.execute("SELECT id, name, height, province, range, lat, lng FROM Peak").fetchall()
    ex_names = {norm(r[1]) for r in existing}
    ex_slugs = {slug(r[1]) for r in existing}

    rows = []
    skipped = []
    for p in selected:
        name = p["name"].strip()
        if name in SKIP:
            skipped.append((name, "manual skip"))
            continue
        if norm(name) in ex_names or slug(name) in ex_slugs:
            skipped.append((name, "duplicate name"))
            continue
        lat, lng = round(float(p["lat"]), 6), round(float(p["lng"]), 6)
        height = int(round(float(p["ele"])))
        # coordinate duplicate check against existing peaks
        dup = False
        for r in existing:
            if hav(lat, lng, r[5], r[6]) < 1.0:
                dup = True
                break
        if dup:
            skipped.append((name, "coordinate duplicate"))
            continue
        prov = (geo.get(str(p["id"]), {}).get("province") or "").replace(
            "کهگیلویه و بویر احمد", "کهگیلویه و بویراحمد").strip()
        # range: coordinate-based massif mapping, falling back to province default
        rng = default_range(prov, lat, lng)
        season = best_season(prov, height)
        if height >= 4000:
            desc = (f"قله {name} با ارتفاع {height} متر در استان {prov} و {rng} قرار دارد. "
                    "این قله از قلل مرتفع منطقه است و صعود آن نیازمند سازگاری با ارتفاع، "
                    "بررسی آب‌وهوا و تجربه کوهپیمایی است.")
        elif height >= 3000:
            desc = (f"قله {name} با ارتفاع {height} متر در استان {prov} و {rng} قرار دارد. "
                    "خط‌الراس و چشم‌انداز گسترده کوهستان، آن را برای برنامه‌های بهاره و پاییزه مناسب می‌کند.")
        else:
            desc = (f"قله {name} با ارتفاع {height} متر در استان {prov} و {rng} قرار دارد. "
                    "مسیر نسبتاً هموار و چشم‌انداز دامنه‌های اطراف، آن را برای پیمایش‌های یک‌روزه مناسب کرده است.")
        rows.append({
            "id": p["id"], "name": name, "height": height, "province": prov, "range": rng,
            "lat": lat, "lng": lng, "season": season, "description": desc,
            "wikiloc": p.get("url", ""), "title": p.get("title", ""),
        })

    print(f"to insert: {len(rows)} | skipped: {len(skipped)}")
    for n, why in skipped:
        print(f"  skip {n}: {why}")
    if dry:
        for r in rows[:20]:
            print(f"  {r['name'][:26]:28s} {r['height']:5d} {r['province'][:16]:18s} {r['range'][:28]:30s} {r['season']}")
        json.dump(rows, open(REVIEW, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("dry run -> review saved", REVIEW)
        return

    backup = DB + ".pre-phase2-osm-2026-11-29.bak"
    shutil.copy2(DB, backup)
    print("backup:", backup)
    data = []
    for r in rows:
        data.append((
            cuid(), r["name"], r["height"], r["province"], r["range"], "منتشرشده",
            r["season"], "", "", r["description"], 0.0, 0.0, r["lat"], r["lng"],
            0, "[]", "", "", 6, 0, "[]",
        ))
    cur.executemany(
        """INSERT INTO Peak (id, name, height, province, range, status, bestSeason,
           image, imageFocus, description, mapX, mapY, lat, lng, programsCount,
           route, trackSlug, forecastUrl, forecastCacheHours, simorgh, extraMarkers)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", data)
    con.commit()
    total = cur.execute("SELECT count(*) FROM Peak").fetchone()[0]
    json.dump(rows, open(REVIEW, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"inserted {len(data)} peaks; total now {total}")
    print("review saved", REVIEW)


if __name__ == "__main__":
    main()
