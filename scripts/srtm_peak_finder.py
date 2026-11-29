#!/usr/bin/env python3
"""
یافتن قله‌ها با شبکه SRTM30m + بیشینه‌های محلی:
- نمونه‌برداری شبکه‌ای ریز (0.002 درجه ~ 200 متر)
- یافتن بیشینه‌های محلی با prominence >= 80 متر
- تطبیق ارتفاع بیشینه‌ها با ارتفاع قله‌های هدف لیست
"""
import json
import sys
import time
import urllib.request

BASE = "https://api.opentopodata.org/v1/srtm30m?locations="


def fetch_chunk(points):
    locs = "|".join(f"{la:.4f},{lo:.4f}" for la, lo in points)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(BASE + locs, timeout=40) as r:
                data = json.loads(r.read().decode())
            return [res.get("elevation") for res in data.get("results", [])]
        except Exception as e:
            if attempt == 3:
                print(f"\n!! خطا در chunk: {e}", file=sys.stderr)
                return [None] * len(points)
            time.sleep(3)


def sample_grid(la0, la1, lo0, lo1, step, cache):
    las = []
    la = la0
    while la <= la1 + 1e-9:
        las.append(round(la, 4))
        la += step
    los = []
    lo = lo0
    while lo <= lo1 + 1e-9:
        los.append(round(lo, 4))
        lo += step
    key = f"{la0}|{la1}|{lo0}|{lo1}|{step}"
    if key in cache:
        return cache[key], las, los
    elev = {}
    all_pts = [(la, lo) for la in las for lo in los]
    print(f"نمونه‌برداری {len(all_pts)} نقطه …", end="", flush=True)
    for i in range(0, len(all_pts), 100):
        chunk = all_pts[i:i + 100]
        els = fetch_chunk(chunk)
        for (la, lo), e in zip(chunk, els):
            elev[(la, lo)] = e
        if i + 100 < len(all_pts):
            time.sleep(1.05)
    print(" تمام")
    cache[key] = elev
    return elev, las, los


def local_maxima(elev, las, los, prom=70, radius=3):
    """بیشینه‌های محلی: نقطه‌ای که از همه همسایه‌ها در شعاع radius بالاتر باشد."""
    maxima = []
    for i, la in enumerate(las):
        for j, lo in enumerate(los):
            e = elev.get((la, lo))
            if e is None:
                continue
            is_max = True
            for di in range(-radius, radius + 1):
                for dj in range(-radius, radius + 1):
                    if di == 0 and dj == 0:
                        continue
                    nb = elev.get((las[i + di], los[j + dj])) if (0 <= i + di < len(las) and 0 <= j + dj < len(los)) else None
                    if nb is not None and nb >= e:
                        # اجازه: اگر برابر است ولی همسایه خودش بیشینه نیست — برای سادگی رد می‌کنیم
                        is_max = False
                        break
                if not is_max:
                    break
            if is_max:
                # prominence تقریبی نسبت به کمینه در شعاع بزرگ‌تر
                ring_min = None
                for di in range(-radius * 3, radius * 3 + 1):
                    for dj in range(-radius * 3, radius * 3 + 1):
                        nb = elev.get((las[i + di], los[j + dj])) if (0 <= i + di < len(las) and 0 <= j + dj < len(los)) else None
                        if nb is not None and (ring_min is None or nb < ring_min):
                            ring_min = nb
                if ring_min is not None and e - ring_min >= prom:
                    maxima.append((la, lo, e))
    maxima.sort(key=lambda x: -x[2])
    return maxima


def main():
    region = sys.argv[1] if len(sys.argv) > 1 else "grin"
    cache_file = f"/home/z/my-project/scripts/srtm_grid_cache_{region}.json"
    try:
        cache = json.load(open(cache_file))
        cache = {k: {tuple(map(float, kk.split(","))): vv for kk, vv in v.items()} for k, v in cache.items()}
    except Exception:
        cache = {}

    CFG = {
        "grin": {
            "bbox": (36.28, 36.56, 50.28, 50.60), "step": 0.002,
            "targets": [("هجده یال", 3620), ("فاماس", 3490), ("شاه نشین", 3456),
                        ("سوزنی غربی", 3414), ("نسار پهن", 3403), ("چهل تن", 3318)],
            "known": [("خشچال", 36.5497, 50.5103)],
        },
        "masouleh": {
            "bbox": (37.11, 37.26, 48.88, 49.09), "step": 0.002,
            "targets": [("گدوک", 2800), ("آسمان کوه", 2760), ("لاسه سر", 2620), ("کله قندی", 2480)],
            "known": [("ماسوله (روستا)", 37.1556, 48.9884), ("شاه معلم", 37.2092, 48.8994)],
        },
        "alamkuh": {
            "bbox": (36.33, 36.42, 50.88, 51.08), "step": 0.002,
            "targets": [("شکر لقاس", 4278), ("حصار چال", 3750)],
            "known": [("علم کوه", 36.3752, 50.9610), ("تخت سلیمان", 36.3906, 50.9592)],
        },
        "dobarar": {
            "bbox": (36.00, 36.15, 51.10, 51.30), "step": 0.002,
            "targets": [("دوبرار", 2470), ("بیجی کوه", 2215)],
            "known": [],
        },
    }[region]

    la0, la1, lo0, lo1 = CFG["bbox"]
    elev, las, los = sample_grid(la0, la1, lo0, lo1, CFG["step"], cache)
    # ذخیره کش
    cache_out = {k: {",".join(map(str, kk)): vv for kk, vv in v.items()} for k, v in cache.items()}
    json.dump(cache_out, open(cache_file, "w"))

    print("\nنقاط مرجع:")
    for nm, la, lo in CFG["known"]:
        print(f"  {nm}: ({la}, {lo}) → ارتفاع {elev.get((round(la, 4), round(lo, 4)))}")

    maxima = local_maxima(elev, las, los)
    print(f"\nبیشینه‌های محلی (prom>=70m): {len(maxima)}")
    for la, lo, e in maxima[:40]:
        print(f"  {e:.0f}m @ ({la:.4f}, {lo:.4f})")

    print("\n=== تطبیق با اهداف ===")
    for tname, te in CFG["targets"]:
        best = min(maxima, key=lambda m: abs(m[2] - te), default=None)
        if best:
            print(f"  {tname} ({te}م) → نزدیک‌ترین: {best[2]:.0f}m @ ({best[0]:.4f}, {best[1]:.4f}) اختلاف={abs(best[2]-te):.0f}m")
        else:
            print(f"  {tname} ({te}م) → یافت نشد")


if __name__ == "__main__":
    main()
