#!/usr/bin/env python3
"""جستجوی SRTM در رشته گرین واقعی — نهاوند/لرستان."""
import sys

sys.path.insert(0, "/home/z/my-project/scripts")
from srtm_peak_finder import sample_grid, local_maxima
import json

# رشته کوه گرین: بین نهاوند (34.19, 48.58) و بروجرد/سلسله جنوب غربی — bbox کلی
cache_file = "/home/z/my-project/scripts/srtm_grid_cache_grin_real.json"
try:
    cache = json.load(open(cache_file))
    cache = {k: {tuple(map(float, kk.split(","))): vv for kk, vv in v.items()} for k, v in cache.items()}
except Exception:
    cache = {}

elev, las, los = sample_grid(33.90, 34.12, 48.20, 48.60, 0.002, cache)
cache_out = {k: {",".join(map(str, kk)): vv for kk, vv in v.items()} for k, v in cache.items()}
json.dump(cache_out, open(cache_file, "w"))

# نقاط مرجع
for nm, la, lo in [("نهاوند", 34.1890, 48.5942), ("سراب گیان", 34.04, 48.52)]:
    e = elev.get((round(la, 4), round(lo, 4)))
    print(f"مرجع {nm}: {e}")

maxima = local_maxima(elev, las, los, prom=70)
print(f"\nبیشینه‌های محلی: {len(maxima)}")
for la, lo, e in maxima:
    if e >= 3100:
        print(f"  {e:.0f}m @ ({la:.4f}, {lo:.4f})")

print("\n=== تطبیق با گرین ===")
targets = [("هجده یال", 3620), ("فاماس", 3490), ("شاه نشین", 3456),
           ("سوزنی غربی", 3414), ("نسار پهن", 3403), ("چهل تن", 3318)]
used = set()
for tname, te in targets:
    cands = [(la, lo, e) for la, lo, e in maxima if abs(e - te) <= 60 and (round(la, 4), round(lo, 4)) not in used]
    if cands:
        la, lo, e = max(cands, key=lambda x: x[2])
        used.add((round(la, 4), round(lo, 4)))
        print(f"  {tname} ({te}م) → {e:.0f}m @ ({la:.4f}, {lo:.4f}) اختلاف={abs(e-te):.0f}m")
    else:
        print(f"  {tname} ({te}م) → یافت نشد")
