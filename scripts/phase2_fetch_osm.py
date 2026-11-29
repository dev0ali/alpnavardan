#!/usr/bin/env python3
"""Phase 2: fetch every named OSM peak node in the areas around existing peaks.

Scope: a 0.12-degree (~13 km) margin around every peak/extra marker in the DB,
merged into overlapping clusters.  This deliberately does NOT scan all of Iran.

Output: scripts/phase2_osm_peaks.json  (list of raw Overpass elements)
"""
import json
import sqlite3
import sys
import time
import urllib.parse
import urllib.request

DB = "/home/z/my-project/db/custom.db"
OUT = "/home/z/my-project/scripts/phase2_osm_peaks.json"
MIRRORS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
]
UA = "TehranAlpineNord/1.0 (phase2 peak survey; contact: site admin)"
MARGIN = 0.12


def clusters():
    con = sqlite3.connect(DB)
    cur = con.cursor()
    pts = []
    for lat, lng, extra in cur.execute("SELECT lat, lng, extraMarkers FROM Peak"):
        pts.append((lat, lng))
        try:
            markers = json.loads(extra or "[]")
        except Exception:
            markers = []
        for m in markers:
            if isinstance(m, dict) and isinstance(m.get("lat"), (int, float)) and isinstance(m.get("lng"), (int, float)):
                pts.append((float(m["lat"]), float(m["lng"])))
    con.close()
    boxes = sorted((lat - MARGIN, lng - MARGIN, lat + MARGIN, lng + MARGIN) for lat, lng in pts)
    merged = []
    for b in boxes:
        hit = None
        for c in merged:
            if not (b[1] > c[3] or b[3] < c[1] or b[0] > c[2] or b[2] < c[0]):
                hit = c
                break
        if hit:
            hit[0] = min(hit[0], b[0]); hit[1] = min(hit[1], b[1])
            hit[2] = max(hit[2], b[2]); hit[3] = max(hit[3], b[3])
        else:
            merged.append(list(b))
    return merged


def overpass(bbox, timeout=120):
    query = (
        f'[out:json][timeout:{timeout}];'
        f'node["natural"~"^(peak|volcano)$"]["name"]'
        f'({bbox[0]:.5f},{bbox[1]:.5f},{bbox[2]:.5f},{bbox[3]:.5f});'
        'out body;'
    )
    last = None
    for mirror in MIRRORS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    mirror,
                    data=urllib.parse.urlencode({"data": query}).encode(),
                    headers={"User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded"},
                )
                with urllib.request.urlopen(req, timeout=timeout + 20) as r:
                    raw = r.read()
                d = json.loads(raw)
                return d.get("elements", [])
            except Exception as e:  # noqa: BLE001
                last = e
                print(f"    ! {mirror.split('/')[2]} attempt {attempt+1}: {e}", file=sys.stderr)
                time.sleep(5 + attempt * 5)
    raise RuntimeError(f"Overpass failed for {bbox}: {last}")


def main():
    boxes = clusters()
    print(f"{len(boxes)} clusters, {sum((b[2]-b[0])*(b[3]-b[1]) for b in boxes):.2f} sq deg")
    all_nodes = {}
    for i, b in enumerate(boxes, 1):
        try:
            els = overpass(b)
        except Exception as e:  # noqa: BLE001
            print(f"  [{i}/{len(boxes)}] FAILED {b}: {e}")
            continue
        new = 0
        for e in els:
            if "id" in e and e["id"] not in all_nodes:
                all_nodes[e["id"]] = e
                new += 1
        print(f"  [{i}/{len(boxes)}] bbox={tuple(round(x,2) for x in b)} got={len(els)} new={new} total={len(all_nodes)}")
        time.sleep(1.2)
    out = list(all_nodes.values())
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(f"saved {len(out)} unique OSM nodes -> {OUT}")


if __name__ == "__main__":
    main()
