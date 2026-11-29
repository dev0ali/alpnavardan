#!/usr/bin/env python3
"""
جست‌وجوی نامی با Nominatim برای قله‌های بدون تطبیق محلی (دادهٔ خام برای بازبینی).
q = نام قله، bounded=1، جعبهٔ دید ±۱.۲ درجه دور مختصات فعلی.
خروجی: scripts/nominatim_cache.json
"""
import json
import sys
import time
import urllib.parse
import urllib.request

UA = "TehranAlpineNord/1.0 (peak coordinate calibration)"
OUT = "/home/z/my-project/scripts/nominatim_cache.json"

# (کلید کش، نام جستجو، نام نمایشی، lat, lng)
TARGETS = [
    ("الوند", "الوند همدان", "الوند", 34.637, 48.437),
    ("اورین", "اورین", "اورین", 38.5567, 44.6322),
    ("بل", "بل اقلید", "بل (اقلید)", 30.8228, 52.6347),
    ("تشگر", "تشگر", "تشگر", 27.9519, 56.265),
    ("دومیر", "دومیر", "دومیر", 33.9983, 50.9467),
    ("زردکوه", "زرد کوه بختیاری", "زردکوه بختیاری", 32.652, 50.05),
    ("زلیخا", "زلیخا", "زلیخا", 35.8558, 46.6336),
    ("سبلان", "سبلان", "سبلان", 38.437, 47.835),
    ("شاه‌جهان", "شاه جهان", "شاه‌جهان", 37.1369, 57.7981),
    ("پازنان", "پازنان", "پازنان", 28.6858, 51.4044),
    ("کان‌صیفی", "کان صیفی", "کان‌صیفی", 33.5419, 46.7742),
    ("کندر", "کندر", "کندر", 35.881996, 51.11715),
    ("کینو", "کینو", "کینو", 32.335, 49.685),
    ("گاوکشان", "گاوکشان", "گاوکشان", 36.6639, 54.6331),
    ("علم‌کوه", "علم کوه", "علم‌کوه", 36.4347, 50.9747),
    ("کلونچی", "کلونچی", "کلونچی", 32.3375, 50.0789),
    ("بینالود", "بینالود", "بینالود", 36.3822, 58.9583),
    ("برف‌انبار", "برف انبار قم", "برف‌انبار (قم)", 34.2375, 50.9358),
    ("بلقیس", "بلقیس", "بلقیس", 36.6975, 47.2897),
    ("سای", "قله سای", "سای", 35.92287, 51.635032),
    ("بندعیش", "بندعیش", "بندعیش", 35.824312, 51.267237),
    ("کلاهون", "کلاهون", "کلاهون", 35.727694, 52.446),
    ("چودار", "چودار", "چودار", 35.866429, 51.169212),
    ("اسب‌گیرون", "اسب گیرون", "اسب‌گیرون", 35.732611, 52.428056),
]


def search(q: str, lat: float, lng: float, bounded: bool, retry: int = 3) -> list:
    box = f"{lng - 1.2:.5f},{lat + 1.2:.5f},{lng + 1.2:.5f},{lat - 1.2:.5f}"
    params = {
        "q": q, "format": "jsonv2", "limit": "10", "accept-language": "fa",
        "viewbox": box,
    }
    if bounded:
        params["bounded"] = "1"
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(params)
    for attempt in range(retry):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            print(f"    ! {e}", file=sys.stderr)
            time.sleep(3 + attempt * 3)
    return []


def main() -> None:
    try:
        cache = json.load(open(OUT, encoding="utf-8"))
    except Exception:  # noqa: BLE001
        cache = {}

    for key, q, disp, lat, lng in TARGETS:
        if key in cache:
            continue
        res1 = search(q, lat, lng, bounded=True)
        res2 = [] if res1 else search(q.replace(" ", ""), lat, lng, bounded=True)
        rows = []
        for r in res1 + res2:
            if r.get("osm_type") != "node":
                continue
            if not (r.get("class") == "natural" and r.get("type") in ("peak", "volcano")):
                # نام‌های بدون برچسب natural هم نگه داشته می‌شوند اما جدا
                rows.append({"lat": r["lat"], "lng": r["lon"], "name": r.get("name", ""),
                             "type": f"{r.get('class')}/{r.get('type')}", "rank": "other"})
                continue
            rows.append({"lat": r["lat"], "lng": r["lon"], "name": r.get("name", ""),
                         "type": "peak", "display": r.get("display_name", "")})
        cache[key] = {"q": q, "display": disp, "our_lat": lat, "our_lng": lng, "results": rows}
        names = "; ".join(f"{r['name']}({r['type']})" for r in rows[:6]) or "—"
        print(f"  {disp}: {names}")
        time.sleep(1.15)

    json.dump(cache, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"ذخیره شد: {OUT}")


if __name__ == "__main__":
    main()
