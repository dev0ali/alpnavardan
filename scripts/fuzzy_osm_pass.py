#!/usr/bin/env python3
"""
پاس دوم تطبیق OSM با آستانه پایین‌تر برای قله‌های بدون مختصات:
- جستجوی نام با آستانه ۰.۵ (به‌جای ۰.۷) فقط داخل bbox استان
- پنجره ارتفاع ±۶۰۰ متر (به‌جای ±۵۰۰)
- نمایش کاندیدها برای بازبینی دستی
خروجی: scripts/fuzzy_osm_results.json
"""
import json
import re
import sys

sys.path.insert(0, "/home/z/my-project/scripts")
from match_new_peaks_osm import (
    norm, name_candidates, parse_ele, parse_list, load_osm,
    name_score, prov_score, PROV_BBOX,
)

MATCH_FILE = "/home/z/my-project/scripts/new_peaks_match.json"
OSM_FILE = "/home/z/my-project/scripts/overpass_iran_peaks.json"
OUT = "/home/z/my-project/scripts/fuzzy_osm_results.json"


def main():
    data = json.load(open(MATCH_FILE, encoding="utf-8"))
    osm = load_osm()

    # هدف: قله‌های بدون OSM match (unmatched یا nominatim مشکوک یا rejected)
    targets = []
    for d in data:
        if d.get("existing"):
            continue
        if d.get("osm_id") and not d.get("rejected"):
            continue
        targets.append(d)

    print(f"اهداف: {len(targets)} قله\n")
    results = []
    for e in targets:
        cands = name_candidates(e["name"])
        scored = []
        for node in osm:
            ns, pair = name_score(cands, node["names"])
            if ns < 0.45:
                continue
            ps = prov_score(node["lat"], node["lng"], e["province"])
            if ps == 0.0:
                continue  # فقط داخل/حاشیه استان
            if node["ele"]:
                es = max(0.0, 1 - abs(node["ele"] - e["height"]) / 600)
            else:
                es = 0.4
            scored.append((ns * 0.5 + es * 0.3 + ps * 0.2, ns, es, ps, node, pair))
        scored.sort(key=lambda t: t[0], reverse=True)
        rec = {
            "num": e["num"], "name": e["name"], "height": e["height"],
            "province": e["province"],
            "has_nominatim": bool(e.get("nominatim")),
            "rejected": e.get("rejected"),
            "candidates": [
                {
                    "total": round(t[0], 3), "name_score": round(t[1], 3),
                    "ele_score": round(t[2], 3), "prov_score": round(t[3], 3),
                    "id": t[4]["id"], "lat": t[4]["lat"], "lng": t[4]["lng"],
                    "ele": t[4]["ele"], "name": t[4]["name"],
                    "matched_with": t[5][1],
                }
                for t in scored[:5]
            ],
        }
        results.append(rec)
        if scored:
            t = scored[0]
            print(f"{e['num']:3d} | {e['name']:22s} | best: {t[4]['name']!r:28s} "
                  f"ns={t[1]:.2f} es={t[2]:.2f} ps={t[3]:.2f} ele={t[4]['ele']} "
                  f"@({t[4]['lat']:.4f},{t[4]['lng']:.4f})")
        else:
            print(f"{e['num']:3d} | {e['name']:22s} | —")
    json.dump(results, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nذخیره شد: {OUT}")


if __name__ == "__main__":
    main()
