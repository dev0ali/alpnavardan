#!/usr/bin/env python3
"""
جستجوی شبکه‌ای ارتفاع با opentopodata (SRTM90):
- برای هر منطقه هدف، شبکه‌ای از نقاط را نمونه‌برداری می‌کند
- نقاطی که ارتفاعشان به قله هدف نزدیک است (±۶۰م) را به‌عنوان کاندید گزارش می‌دهد
نرخ: 1 درخواست/ثانیه، حداکثر ۱۰۰ نقطه در هر درخواست
"""
import json
import math
import sys
import time
import urllib.request

BASE = "https://api.opentopodata.org/v1/srtm90m?locations="


def fetch_elevations(points):
    """points: list of (lat, lng) → list of elevations (None در خطا)"""
    locs = "|".join(f"{la:.5f},{lo:.5f}" for la, lo in points)
    url = BASE + locs
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                data = json.loads(r.read().decode())
            return [res.get("elevation") for res in data.get("results", [])]
        except Exception as e:
            if attempt == 2:
                print(f"خطا: {e}", file=sys.stderr)
                return [None] * len(points)
            time.sleep(3)
    return [None] * len(points)


def grid(la0, la1, lo0, lo1, step_deg):
    pts = []
    la = la0
    while la <= la1:
        lo = lo0
        while lo <= lo1:
            pts.append((la, lo))
            lo += step_deg
        la += step_deg
    return pts


def search_region(name, bbox, step, targets):
    print(f"\n### {name} bbox={bbox} step={step}")
    pts = grid(*bbox, step)
    print(f"نقاط: {len(pts)}")
    elevs = []
    for i in range(0, len(pts), 100):
        chunk = pts[i:i + 100]
        elevs.extend(fetch_elevations(chunk))
        if i + 100 < len(pts):
            time.sleep(1.1)
    # کاندیدها برای هر قله هدف
    for tname, theight in targets:
        cands = []
        for (la, lo), e in zip(pts, elevs):
            if e is None:
                continue
            if abs(e - theight) <= 60:
                cands.append((la, lo, e))
        print(f"\n  --- {tname} ({theight}م): {len(cands)} کاندید")
        # خوشه‌بندی ساده: چاپ حداکثر 12 نقطه مرتب
        cands.sort(key=lambda x: -x[2])
        for la, lo, e in cands[:12]:
            print(f"      {e:.0f}m @ ({la:.4f}, {lo:.4f})")
    return pts, elevs


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    if which in ("all", "masouleh"):
        search_region(
            "ماسوله — گدوک ۲۸۰۰، آسمان کوه ۲۷۶۰، لاسه سر ۲۶۲۰، کله قندی ۲۴۸۰",
            (37.12, 37.24, 48.92, 49.08), 0.01,
            [("گدوک", 2800), ("آسمان کوه", 2760), ("لاسه سر", 2620), ("کله قندی", 2480)],
        )
    if which in ("all", "grin"):
        search_region(
            "گرین — هجده یال ۳۶۲۰، فاماس ۳۴۹۰، شاه نشین ۳۴۵۶، سوزنی ۳۴۱۴، نسار پهن ۳۴۰۳، چهل تن ۳۳۱۸",
            (36.28, 36.56, 50.22, 50.56), 0.01,
            [("هجده یال", 3620), ("فاماس", 3490), ("شاه نشین", 3456),
             ("سوزنی", 3414), ("نسار پهن", 3403), ("چهل تن", 3318)],
        )
    if which in ("all", "alamkuh"):
        search_region(
            "علم‌کوه — شکر لقاس ۴۲۷۸، حصار چال ۳۷۵۰",
            (36.33, 36.42, 50.88, 51.06), 0.008,
            [("شکر لقاس", 4278), ("حصار چال", 3750)],
        )
