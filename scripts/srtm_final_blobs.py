#!/usr/bin/env python3
"""حل نهایی مختصات قله‌های باقی‌مانده با جستجوی شبکه‌ای SRTM."""
import json
import sys
import time

sys.path.insert(0, "/home/z/my-project/scripts")
from srtm_peak_finder import sample_grid, local_maxima

JOB = sys.argv[1]

JOBS = {
    # (la0, la1, lo0, lo1, step, [(نام، ارتفاع هدف)])
    "kaleghandi": (37.10, 37.17, 48.94, 49.05, 0.002,
                   [("کله قندی", 2480)]),
    "kalangeh": (34.17, 34.29, 50.74, 50.86, 0.002,
                 [("کلنگه", 2930), ("کلنگه-ب", 3045)]),
    "sookhteh": (31.96, 32.09, 50.64, 50.79, 0.002,
                 [("سوخته", 3440)]),
    "jahanbin": (32.09, 32.23, 50.79, 50.95, 0.002,
                 [("جهانبین", 3340)]),
    "dobarar": (36.01, 36.12, 50.92, 51.10, 0.002,
                [("دوبرار", 2470), ("بیجی کوه", 2230)]),
    "tudaj": (29.15, 29.30, 53.50, 53.70, 0.002,
              [("تودج", 3150)]),
    "malga": (33.78, 33.94, 49.34, 49.56, 0.002,
              [("مالگا", 3250)]),
    "poshtekuh": (36.74, 36.92, 49.22, 49.44, 0.002,
                  [("پشته کوه", 2787)]),
    "shahsabzeh": (36.08, 36.26, 50.16, 50.42, 0.002,
                   [("شاه سبزه پوش", 2480), ("شاه سبزه پوش-ب", 2510), ("بریال", 2840)]),
}

la0, la1, lo0, lo1, step, targets = JOBS[JOB]
label = JOB
print(f"=== {label} bbox=({la0},{la1},{lo0},{lo1}) اهداف: {[t[0] for t in targets]}")
cache_file = f"/home/z/my-project/scripts/srtm_grid_cache_{label}.json"
try:
    cache = json.load(open(cache_file))
    cache = {k: {tuple(map(float, kk.split(","))): vv for kk, vv in v.items()} for k, v in cache.items()}
except Exception:
    cache = {}
elev, las, los = sample_grid(la0, la1, lo0, lo1, step, cache)
cache_out = {k: {",".join(map(str, kk)): vv for kk, vv in v.items()} for k, v in cache.items()}
json.dump(cache_out, open(cache_file, "w"))

# نقاط مرجع شناخته‌شده
REFS = {
    "dobarar": [("عظیمیه کرج (تقریبی)", 35.99, 50.99)],
    "kalangeh": [("پلنگ آبی OSM", 34.2196, 50.8112), ("قرقر OSM", 34.2331, 50.8056), ("درمباز OSM", 34.2221, 50.7707)],
    "sookhteh": [("برف پیر OSM", 32.0153, 50.7218)],
    "malga": [("شهباز OSM", 33.8524, 49.4363)],
    "poshtekuh": [("رستم آباد (تقریبی)", 36.89, 49.40)],
    "tudaj": [("خرمن کوه OSM", 29.2149, 53.5780)],
    "jahanbin": [("روستای جهانبین", 32.1653, 50.8517)],
    "kaleghandi": [("ماسوله", 37.1556, 48.9884), ("آسمان کوه", 37.1083, 48.9908)],
}
for nm, la, lo in REFS.get(JOB, []):
    print(f"  مرجع {nm} ({la},{lo}) → {elev.get((round(la,4), round(lo,4)))}m")

maxima = local_maxima(elev, las, los, prom=60)
print(f"بیشینه‌ها: {len(maxima)}")
for tname, te in targets:
    near = sorted([m for m in maxima if abs(m[2] - te) <= 80], key=lambda m: abs(m[2] - te))
    print(f"\n  --- {tname} ({te}م):")
    for la, lo, e in near[:8]:
        print(f"      {e:.0f}m @ ({la:.4f}, {lo:.4f})")
    if not near:
        print("      یافت نشد!")
