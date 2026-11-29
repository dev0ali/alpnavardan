#!/usr/bin/env python3
"""جستجوی منطقه‌ای در کش OSM برای قله‌های یک رشته‌کوه خاص."""
import json
import sys

sys.path.insert(0, "/home/z/my-project/scripts")
from match_new_peaks_osm import load_osm, norm

REGIONS = {
    # نام: (lat0, lat1, lng0, lng1, ele_min, ele_max)
    "grin_ridge": (36.15, 36.50, 50.10, 50.65, 3200, 3750, "خط الرأس گرین (قزوین): چهل تن ۳۳۱۸، شاه نشین گرین ۳۴۵۶، نسار پهن ۳۴۰۳، سوزنی غربی ۳۴۱۴، فاماس ۳۴۹۰، هجده یال ۳۶۲۰"),
    "takht_soleyman": (36.30, 36.45, 50.80, 51.10, 3700, 4700, "تخت سلیمان: شکر لقاس ۴۲۷۸، حصار چال ۳۷۵۰"),
    "sabalan_area": (38.15, 38.40, 47.70, 48.00, 4000, 4600, "سبلان: بالا ساوالان ۴۴۰۱، (هرم ۴۵۸۷ و کسری ۴۵۷۳ قبلا مچ شده)"),
    "masouleh_gilan": (36.90, 37.20, 48.80, 49.10, 2000, 2700, "ماسوله گیلان: لاسه سر ۲۶۲۰، کله قندی ۲۴۸۰، گردسایه ۲۳۰۰"),
    "dena_area": (30.70, 31.10, 51.20, 51.60, 3900, 4400, "دنا: سیچانی ۴۱۸۵، (بقیه قبلا مچ شده)"),
}

osm = load_osm()
for region, (la0, la1, lo0, lo1, e0, e1, desc) in REGIONS.items():
    print(f"\n{'='*80}\n### {region} — {desc}\n{'='*80}")
    found = []
    for n in osm:
        if not (la0 <= n["lat"] <= la1 and lo0 <= n["lng"] <= lo1):
            continue
        if n["ele"] is None or not (e0 <= n["ele"] <= e1):
            continue
        found.append(n)
    found.sort(key=lambda x: -x["ele"])
    for n in found[:30]:
        names = " / ".join(list(n["names"])[:3])
        print(f"  {n['ele']:.0f}m @ ({n['lat']:.4f}, {n['lng']:.4f}) id={n['id']} :: {names}")
