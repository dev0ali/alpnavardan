#!/usr/bin/env python3
"""Reverse-geocode the Phase 2 shortlist to provinces (Nominatim, 1 req/s)."""
import json
import time
import urllib.parse
import urllib.request

SHORT = "/home/z/my-project/scripts/phase2_shortlist.json"
OUT = "/home/z/my-project/scripts/phase2_geo.json"
UA = "TehranAlpineNord/1.0 (phase2 peak survey; contact: site admin)"


def main():
    peaks = json.load(open(SHORT, encoding="utf-8"))
    try:
        cache = json.load(open(OUT, encoding="utf-8"))
    except Exception:
        cache = {}
    for i, p in enumerate(peaks, 1):
        key = str(p["id"])
        if key in cache and cache[key].get("province"):
            continue
        q = urllib.parse.urlencode({
            "lat": f"{p['lat']:.6f}", "lon": f"{p['lng']:.6f}",
            "format": "jsonv2", "zoom": "5", "accept-language": "fa",
        })
        url = f"https://nominatim.openstreetmap.org/reverse?{q}"
        prov = ""
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=25) as r:
                    d = json.loads(r.read())
                addr = d.get("address", {})
                prov = (addr.get("province") or addr.get("state") or addr.get("region") or "").replace("استان ", "").strip()
                break
            except Exception as e:  # noqa: BLE001
                print(f"  ! {p['name']}: {e}")
                time.sleep(3)
        cache[key] = {"name": p["name"], "province": prov}
        print(f"  [{i}/{len(peaks)}] {p['name']} -> {prov or '-'}")
        time.sleep(1.1)
    json.dump(cache, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("saved", OUT)


if __name__ == "__main__":
    main()
