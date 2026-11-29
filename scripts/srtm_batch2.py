#!/usr/bin/env python3
"""جستجوی SRTM چند منطقه: اسپیناس، تودج، مالگا، شاه سبزه پوش + چک تک‌نقطه‌ای."""
import json
import sys
import time

sys.path.insert(0, "/home/z/my-project/scripts")
from srtm_peak_finder import sample_grid, local_maxima, fetch_chunk

# چک تک‌نقطه‌ای برای کاندیدها
CHECKS = [
    ("حصار چال @ (36.380, 50.960)", 36.380, 50.960),
    ("حصار چال @ (36.385, 50.955)", 36.385, 50.955),
    ("ارفع کوه nominatim @ (35.9993, 52.9911)", 35.9993, 52.9911),
    ("جهانبین nominatim @ (32.1653, 50.8517)", 32.1653, 50.8517),
    ("ولیجیا nominatim @ (33.9907, 50.6964)", 33.9907, 50.6964),
    ("سوخته nominatim @ (33.4124, 50.6399)", 33.4124, 50.6399),
    ("میشو داغی nominatim @ (38.3185, 45.7715)", 38.3185, 45.7715),
    ("آق داغ خلخال nominatim @ (37.3861, 48.5500)", 37.3861, 48.5000),
    ("تاسک nominatim @ (29.8541, 51.8218)", 29.8541, 51.8218),
    ("لشگردر nominatim @ (34.2442, 48.9202)", 34.2442, 48.9202),
    ("بریال GPS @ (36.2789, 50.3746)", 36.2789, 50.3746),
    ("پهنه سار OSM @ (35.8892, 51.1857)", 35.8892, 51.1857),
]

print("=== چک تک‌نقطه‌ای ===")
els = fetch_chunk([(la, lo) for _, la, lo in CHECKS])
for (nm, la, lo), e in zip(CHECKS, els):
    print(f"  {nm} → {e}m")

# مناطق شبکه‌ای
REGIONS = [
    ("espinas", "اسپیناس ~2100-2160 آستارا/اردبیل", 38.38, 38.62, 48.72, 49.12, [2160, 2105]),
    ("tudaj", "تودج ۳۱۵۰ شمال فسا", 28.90, 29.15, 53.50, 53.95, [3150]),
    ("malga", "مالگا ۳۲۵۰ شازند راستوند", 33.72, 33.98, 49.15, 49.65, [3250]),
    ("shahsabzeh", "شاه سبزه پوش ~2480-2510 نزدیک بریال", 36.20, 36.34, 50.28, 50.48, [2480, 2510]),
]

for key, label, la0, la1, lo0, lo1, targets in REGIONS:
    print(f"\n=== {label} ===")
    cache_file = f"/home/z/my-project/scripts/srtm_grid_cache_{key}.json"
    try:
        cache = json.load(open(cache_file))
        cache = {k: {tuple(map(float, kk.split(","))): vv for kk, vv in v.items()} for k, v in cache.items()}
    except Exception:
        cache = {}
    elev, las, los = sample_grid(la0, la1, lo0, lo1, 0.002, cache)
    cache_out = {k: {",".join(map(str, kk)): vv for kk, vv in v.items()} for k, v in cache.items()}
    json.dump(cache_out, open(cache_file, "w"))
    maxima = local_maxima(elev, las, los, prom=70)
    for t in targets:
        near = [m for m in maxima if abs(m[2] - t) <= 70]
        near.sort(key=lambda m: abs(m[2] - t))
        print(f"  هدف {t}م:")
        for la, lo, e in near[:6]:
            print(f"    {e:.0f}m @ ({la:.4f}, {lo:.4f})")
