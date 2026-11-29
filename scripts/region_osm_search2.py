#!/usr/bin/env python3
"""جستجوی منطقه‌ای وسیع‌تر — پاس دوم."""
import json
import sys

sys.path.insert(0, "/home/z/my-project/scripts")
from match_new_peaks_osm import load_osm

REGIONS = {
    "grin_wide": (36.00, 36.60, 49.80, 50.80, 3000, 4000, "گرین: چهل تن ۳۳۱۸، شاه نشین گرین ۳۴۵۶، نسار پهن ۳۴۰۳، سوزنی غربی ۳۴۱۴، فاماس ۳۴۹۰، هجده یال ۳۶۲۰ + شاه سبزه پوش ۲۴۸۰"),
    "takht_soleyman2": (36.30, 36.45, 50.80, 51.10, 3600, 4300, "تخت سلیمان: شکر لقاس ۴۲۷۸، حصار چال ۳۷۵۰"),
    "masouleh_wide": (36.70, 37.40, 48.50, 49.50, 2000, 2900, "گیلان غربی: لاسه سر ۲۶۲۰، کله قندی ۲۴۸۰، گردسایه ۲۳۰۰، چرم کش ۲۲۹۸، پشته کوه ۲۷۸۷، آسمان کوه گیلان ۲۷۶۰، اسپیناس ۲۱۶۰، گدوک ۲۸۰۰"),
    "khalkhal_west_gilan": (36.90, 37.70, 48.30, 49.20, 2000, 3000, "خلخال/طارم: ناتشکوه ۲۴۲۵"),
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
    for n in found[:40]:
        names = " / ".join(list(n["names"])[:3])
        print(f"  {n['ele']:.0f}m @ ({n['lat']:.4f}, {n['lng']:.4f}) id={n['id']} :: {names}")
    if not found:
        print("  — هیچ —")
