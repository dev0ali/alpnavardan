#!/usr/bin/env python3
"""
واکشی داده‌های قله‌های OSM برای کالیبره کردن مختصات قله‌های سایت.
- برای هر قله (و هر نشانگر فرعی)، یک bbox کوچک (~۲.۲ کیلومتر) دور مختصات فعلی از
  OSM Main API (api.openstreetmap.org) واکشی می‌شود و همهٔ گره‌های natural=peak/volcano
  با نام ذخیره می‌شوند.
- خروجی: scripts/osm_peak_cache.json (id/node برای هر قله)
- نرخ درخواست: ~1 req/s (محدودیت OSM API)
"""
import json
import sqlite3
import ssl
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

DB = "/home/z/my-project/db/custom.db"
CACHE = "/home/z/my-project/scripts/osm_peak_cache.json"
UA = "TehranAlpineNord/1.0 (peak coordinate calibration; contact: site admin)"
BBOX_DEG = 0.020  # ± درجه ≈ ±۲.۲ کیلومتر


def fetch_bbox(lat: float, lng: float, retry: int = 3) -> list[dict]:
    """گره‌های قله (natural=peak|volcano) داخل bbox را از OSM API می‌گیرد."""
    q = urllib.parse.urlencode({
        "bbox": f"{lng - BBOX_DEG:.6f},{lat - BBOX_DEG:.6f},{lng + BBOX_DEG:.6f},{lat + BBOX_DEG:.6f}",
    })
    url = f"https://api.openstreetmap.org/api/0.6/map?{q}"
    for attempt in range(retry):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                xml = r.read()
            root = ET.fromstring(xml)
            out = []
            for node in root.findall("node"):
                tags = {t.get("k"): t.get("v") for t in node.findall("tag")}
                nat = tags.get("natural", "")
                if nat not in ("peak", "volcano"):
                    continue
                out.append({
                    "id": int(node.get("id")),
                    "lat": float(node.get("lat")),
                    "lng": float(node.get("lon")),
                    "tags": tags,
                })
            return out
        except Exception as e:  # noqa: BLE001
            print(f"    ! تلاش {attempt + 1} ناموفق: {e}", file=sys.stderr)
            time.sleep(4 + attempt * 4)
    return []


def main() -> None:
    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.execute("SELECT id, name, height, lat, lng, extraMarkers, province FROM Peak ORDER BY name")
    rows = cur.fetchall()
    con.close()

    # بارهای قبلی
    try:
        cache = json.load(open(CACHE, encoding="utf-8"))
    except Exception:  # noqa: BLE001
        cache = {}

    targets = []  # (کلید یکتا، نام، ارتفاع، lat, lng، kind)
    for rid, name, height, lat, lng, extra, _prov in rows:
        targets.append((rid, name, height, lat, lng, "main"))
        try:
            markers = json.loads(extra or "[]")
        except Exception:  # noqa: BLE001
            markers = []
        for i, m in enumerate(markers):
            if isinstance(m, dict) and isinstance(m.get("lat"), (int, float)):
                targets.append((f"{rid}::m{i + 1}", m.get("name") or name,
                                m.get("height") or height, float(m["lat"]), float(m["lng"]), "sub"))

    print(f"{len(targets)} نقطه برای واکشی (با پرش از موارد کش‌شده)")
    done = 0
    for key, name, height, lat, lng, kind in targets:
        ck = f"{key}"
        if ck in cache:
            continue
        nodes = fetch_bbox(lat, lng)
        cache[ck] = {
            "name": name, "height": height, "lat": lat, "lng": lng, "kind": kind,
            "nodes": nodes,
        }
        done += 1
        n_named = sum(1 for n in nodes if n["tags"].get("name"))
        print(f"  [{len(cache)}/{len(targets)}] {name} ← {len(nodes)} قلهٔ OSM ({n_named} نامدار)")
        time.sleep(1.05)

    json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"ذخیره شد در {CACHE} — {done} واکشی جدید")


if __name__ == "__main__":
    main()
