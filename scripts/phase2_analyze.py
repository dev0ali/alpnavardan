#!/usr/bin/env python3
"""Analyse OSM peak nodes around the existing peaks and build a candidate list."""
import json
import math
import re
import sqlite3

DB = "/home/z/my-project/db/custom.db"
OSM = "/home/z/my-project/scripts/phase2_osm_iran.json"
OUT = "/home/z/my-project/scripts/phase2_candidates.json"

FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def norm(s: str) -> str:
    if not s:
        return ""
    s = s.translate(FA_DIGITS)
    s = s.replace("\u200c", " ").replace("ي", "ی").replace("ك", "ک").replace("ة", "ه")
    s = s.replace("أ", "ا").replace("إ", "ا").replace("ؤ", "و").replace("ئ", "ی").replace("آ", "ا")
    s = s.replace("\u06c0", "ه")
    s = re.sub(r"[\(\)«»\"'\[\]]", " ", s)
    s = s.replace("ـ", "")
    s = re.sub(r"\b(قله|کوه|كوه|سرکوه|جبل|تپه|شاخی|چیای|لووتکەی)\b", " ", s)
    s = re.sub(r"[\s\-_/،,·]+", " ", s).strip()
    return re.sub(r"\s+", " ", s)


def hav(lat1, lon1, lat2, lon2):
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def load_existing():
    con = sqlite3.connect(DB)
    cur = con.cursor()
    pts = []
    for name, lat, lng, extra in cur.execute("SELECT name, lat, lng, extraMarkers FROM Peak"):
        pts.append((name, lat, lng))
        try:
            markers = json.loads(extra or "[]")
        except Exception:
            markers = []
        for m in markers:
            if isinstance(m, dict) and isinstance(m.get("lat"), (int, float)) and isinstance(m.get("lng"), (int, float)):
                pts.append((m.get("name") or name, float(m["lat"]), float(m["lng"])))
    con.close()
    return pts


def main():
    nodes = json.load(open(OSM, encoding="utf-8"))["elements"]
    existing = load_existing()
    ex_names = {}
    for name, lat, lng in existing:
        ex_names.setdefault(norm(name), []).append((lat, lng, name))

    cands = []
    seen_ids = set()
    for e in nodes:
        if e.get("type") != "node" or e["id"] in seen_ids:
            continue
        seen_ids.add(e["id"])
        tags = e.get("tags", {})
        if tags.get("natural") not in ("peak", "volcano"):
            continue
        name = (tags.get("name") or "").strip()
        if not name:
            continue
        try:
            ele = float(tags.get("ele", ""))
        except Exception:
            continue
        lat, lng = float(e["lat"]), float(e["lon"])
        # nearest existing point
        dmin, near = 1e9, None
        for nm, la, lo in existing:
            d = hav(lat, lng, la, lo)
            if d < dmin:
                dmin, near = d, (nm, la, lo)
        if dmin > 25:
            continue
        n = norm(name)
        same_name = ex_names.get(n, [])
        same_name_far = any(hav(lat, lng, la, lo) > 5 for _, la, _ in same_name)
        # exact same summit?
        too_close = dmin < 1.0
        if too_close:
            continue
        prom = None
        try:
            prom = float(tags.get("prominence", ""))
        except Exception:
            pass
        cands.append({
            "id": e["id"], "name": name, "ele": ele, "lat": lat, "lng": lng,
            "prom": prom, "dist": round(dmin, 2), "near": near[0],
            "same_name_far": same_name_far,
            "wikidata": tags.get("wikidata"), "wikipedia": tags.get("wikipedia"),
            "names": sorted({v for k, v in tags.items() if k == "name" or k.startswith("name:")} - {None, ""}),
            "tags": tags,
        })

    print("OSM named peaks:", len(nodes))
    print("Candidates within 25km, not within 1km, with ele:", len(cands))
    for thr in (1500, 1800, 2000, 2200, 2500, 2800, 3000, 3500, 4000):
        print(f"  ele >= {thr}: {sum(1 for c in cands if c['ele'] >= thr)}")
    print("same_name_far:", sum(1 for c in cands if c["same_name_far"]))
    print("prominence>=100:", sum(1 for c in cands if c["prom"] and c["prom"] >= 100))
    print("no prom tag:", sum(1 for c in cands if c["prom"] is None))
    cands.sort(key=lambda c: (-c["ele"], c["name"]))
    json.dump(cands, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("saved", OUT)
    for c in cands[:15]:
        print(f"  {c['name'][:30]:32s} {c['ele']:5.0f}m d={c['dist']:5.1f}km prom={c['prom']} same_name_far={c['same_name_far']} near={c['near'][:20]}")


if __name__ == "__main__":
    main()
