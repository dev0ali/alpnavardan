#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""درج نهایی قله‌های جدید در دیتابیس آلپ‌نوردان."""
import json
import re
import shutil
import sqlite3
import sys

sys.path.insert(0, "/home/z/my-project/scripts")
from insert_new_peaks_data import (
    RESOLVED, NOMINATIM_OVERRIDE, NOMINATIM_KEEP, SKIP, PROVINCE_FIX,
    peak_range, best_season, make_cuid, SPECIAL_DESC,
)

DB = "/home/z/my-project/db/custom.db"
MATCH = "/home/z/my-project/scripts/new_peaks_match.json"
REVIEW_OUT = "/home/z/my-project/scripts/insert_review.json"


def clean_name(raw):
    """نام اصلی قبل از پرانتز + نیم‌فاصله‌های استاندارد."""
    name = re.split(r"\s*\(", raw)[0].strip()
    name = name.replace("‌ ", "‌")
    return name


def fallback_desc(name, prov, rng, height, lat, lng):
    if height >= 4200:
        return (f"قله {name} با ارتفاع {height} متر از قلل مرتفع {rng or prov} است؛ "
                "صعود آن به دلیل ارتفاع زیاد نیازمند سازگاری و تجربه کوهپیمایی است.")
    if height >= 3200:
        return (f"قله {name} در {rng or prov} با ارتفاع {height} متر؛ "
                "خط‌الراس سنگی و چشم‌انداز گسترده کوهستان را برای برنامه‌های پاییزه و بهاره پیشنهاد می‌کند.")
    if height >= 2400:
        return (f"قله {name} با ارتفاع {height} متر در {rng or prov}؛ "
                "مسیر نسبتاً هموار و چشم‌انداز دشت‌ها و دامنه‌های سرسبز آن برای پیمایش‌های فصلی مناسب است.")
    return (f"قله {name} با ارتفاع {height} متر در {rng or prov}؛ "
            "برنامه‌ای کوتاه و جنگلی که برای تمرین و طبیعت‌گردی‌های یک‌روزه گزینه خوبی است.")


def main(dry=False):
    data = json.load(open(MATCH, encoding="utf-8"))
    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.execute("SELECT name FROM Peak")
    existing_names = {r[0] for r in cur.fetchall()}
    existing_norm = {re.sub(r"[\s\u200c]+", "", n) for n in existing_names}

    to_insert = []
    skipped_dup, skipped_nocoord, review = [], [], []

    for d in data:
        if d.get("existing") or d["num"] in SKIP:
            continue
        num = d["num"]
        name = clean_name(d["name"])
        # نام تکراری؟
        if re.sub(r"[\s\u200c]+", "", name) in existing_norm:
            skipped_dup.append((num, name))
            continue
        # مختصات
        if num in RESOLVED:
            lat, lng, src = RESOLVED[num]
        elif num in NOMINATIM_OVERRIDE:
            lat, lng, src = NOMINATIM_OVERRIDE[num]
        elif d.get("osm_id"):
            lat, lng = d["osm_lat"], d["osm_lng"]
            src = f"OSM «{d.get('osm_name','')}» {d.get('osm_ele') or ''}"
        elif d.get("nominatim"):
            if num in NOMINATIM_KEEP:
                lat, lng = d["nominatim"]["lat"], d["nominatim"]["lng"]
                src = f"Nominatim «{d['nominatim'].get('name','')}»"
            else:
                skipped_nocoord.append((num, name, "nominatim-رد‌شده"))
                continue
        else:
            skipped_nocoord.append((num, name, "بدون مختصات"))
            continue

        prov = PROVINCE_FIX.get(num, d["province"])
        rng = peak_range(num, name, prov, lat, lng, d["height"])
        season = best_season(num, prov, d["height"])
        desc = SPECIAL_DESC.get(num) or fallback_desc(name, prov, rng, d["height"], lat, lng)

        to_insert.append({
            "num": num, "name": name, "height": d["height"], "province": prov,
            "range": rng, "bestSeason": season, "lat": round(lat, 6), "lng": round(lng, 6),
            "description": desc,
        })
        review.append({"num": num, "name": name, "lat": lat, "lng": lng, "source": src})

    print(f"درج: {len(to_insert)} | تکراری: {len(skipped_dup)} | بدون مختصات: {len(skipped_nocoord)}")
    if skipped_dup:
        print("  تکراری:", skipped_dup)
    if skipped_nocoord:
        print("  بدون مختصات:", skipped_nocoord)

    if dry:
        for p in to_insert:
            print(f"{p['num']:3d} {p['name']:26s} {p['height']:5d}م {p['province'][:12]:14s} {str(p['range'])[:28]:30s} {p['bestSeason']:16s} @({p['lat']:.4f},{p['lng']:.4f})")
        json.dump(review, open(REVIEW_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        return

    # بکاپ
    shutil.copy2(DB, DB + ".pre-new-peaks-2026-11-27.bak")

    rows = []
    for p in to_insert:
        rows.append((
            make_cuid(), p["name"], p["height"], p["province"], p["range"],
            "منتشرشده", p["bestSeason"], "", "", p["description"],
            0.0, 0.0, p["lat"], p["lng"], 0, "[]", "", "", 6, 0, "[]",
        ))
    cur.executemany(
        """INSERT INTO Peak (id, name, height, province, range, status, bestSeason,
           image, imageFocus, description, mapX, mapY, lat, lng, programsCount,
           route, trackSlug, forecastUrl, forecastCacheHours, simorgh, extraMarkers)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", rows)
    con.commit()
    cur.execute("SELECT COUNT(*) FROM Peak")
    print("تعداد کل قله‌ها پس از درج:", cur.fetchone()[0])
    con.close()
    json.dump(review, open(REVIEW_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("گزارش بازبینی:", REVIEW_OUT)


if __name__ == "__main__":
    main(dry="--dry" in sys.argv)
