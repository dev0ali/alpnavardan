#!/usr/bin/env python3
"""
تطبیق قله‌های سایت با گره‌های natural=peak در OSM و پیشنهاد کالیبراسیون.
- نرمال‌سازی نام فارسی (حذف نیم‌فاصله/فاصله، ی/ي، ک/ك، پیشوند «قله»، ارقام فارسی/لاتین)
- امتیازدهی نام + فاصله + ارتفاع (ele)
- خروجی: scripts/osm_match_report.json
"""
import json
import math
import re
import sqlite3

DB = "/home/z/my-project/db/custom.db"
CACHE = "/home/z/my-project/scripts/osm_peak_cache.json"
REPORT = "/home/z/my-project/scripts/osm_match_report.json"

FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def norm(s: str | None) -> str:
    """نرمال‌سازی نام فارسی برای مقایسهٔ تقریبی."""
    if not s:
        return ""
    s = s.translate(FA_DIGITS)
    s = s.replace("\u200c", " ")          # نیم‌فاصله → فاصله
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه").replace("أ", "ا").replace("إ", "ا").replace("ؤ", "و")
    s = re.sub(r"[\(\)«»\"']", " ", s)
    s = s.replace("ـ", "")
    s = re.sub(r"\bقله\b", " ", s)         # حذف واژهٔ «قله»
    s = re.sub(r"[\s\-_/]+", " ", s).strip()
    s = re.sub(r"\s+", " ", s)
    # حذف پسوندهای شماره (۱/۲/I/II) برای مقایسهٔ پایهٔ نام
    return s


def base_key(s: str) -> str:
    """کلید پایهٔ نام بدون شماره."""
    s = norm(s)
    s = re.sub(r"\s*[\d]+\s*$", "", s)      # «رخش 1» → «رخش»
    s = re.sub(r"\s*[ivx]+\s*$", "", s, flags=re.I)
    return s.strip()


def num_of(s: str) -> str:
    """شمارهٔ پسوند اگر وجود داشت (برای تفکیک رخش ۱ از رخش ۲)."""
    s = norm(s)
    m = re.search(r"(\d+)\s*$", s)
    return m.group(1) if m else ""


def haversine(a_lat, a_lng, b_lat, b_lng):
    r = 6371000.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp = p2 - p1
    dl = math.radians(b_lng - a_lng)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def parse_ele(t):
    try:
        return float(str(t).replace("m", "").strip())
    except Exception:  # noqa: BLE001
        return None


def candidate_names(tags: dict) -> list[str]:
    keys = ("name", "name:fa", "alt_name", "loc_name", "old_name", "name:en")
    names = []
    for k in keys:
        v = tags.get(k)
        if v:
            names.extend([p.strip() for p in re.split(r"[;,]", v) if p.strip()])
    return names


def match_score(our_name: str, node: dict) -> float:
    """بیشینهٔ شباهت نام ما با نام‌های گره (0..1)."""
    o_base, o_num = base_key(our_name), num_of(our_name)
    o_compact = o_base.replace(" ", "")
    best = 0.0
    for cand in candidate_names(node["tags"]):
        c_base, c_num = base_key(cand), num_of(cand)
        if not c_base:
            continue
        c_compact = c_base.replace(" ", "")
        # ۱) برابری واژه‌به‌واژه ۲) برابری فشرده (بدون فاصله: «آتش کوه»=«آتشکوه»)
        sim = 1.0 if c_base == o_base or c_compact == o_compact else 0.0
        if not sim:
            # توکن مشترک بلند (برای نام‌های مرکب مثل «چشمه شاهی» ↔ «بارو»)
            ot, ct = set(o_base.split()), set(c_base.split())
            inter = ot & ct
            if inter:
                joined = "".join(sorted(inter))
                sim = min(1.0, len(joined) / max(len(o_compact), 1) * 0.9)
        if sim and o_num and c_num and o_num != c_num:
            sim *= 0.25  # شمارهٔ متفاوت → قلهٔ متفاوت
        best = max(best, sim)
    return best


def main() -> None:
    cache = json.load(open(CACHE, encoding="utf-8"))
    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.execute("SELECT id, name, height, lat, lng FROM Peak")
    db = {r[0]: {"name": r[1], "height": r[2], "lat": r[3], "lng": r[4]} for r in cur.fetchall()}
    con.close()

    report = []
    for key, entry in cache.items():
        our_name, our_h = entry["name"], entry["height"]
        lat, lng = entry["lat"], entry["lng"]
        cands = []
        for n in entry["nodes"]:
            d = haversine(lat, lng, n["lat"], n["lng"])
            if d > 2600:
                continue
            sim = match_score(our_name, n)
            ele = parse_ele(n["tags"].get("ele"))
            dEle = None if ele is None else abs(ele - our_h)
            names = {k: n["tags"][k] for k in ("name", "name:fa", "alt_name", "ele", "name:en") if k in n["tags"]}
            cands.append({"osm_id": n["id"], "lat": n["lat"], "lng": n["lng"], "d": round(d),
                          "sim": round(sim, 2), "dEle": (None if dEle is None else round(dEle)), "names": names})
        cands.sort(key=lambda c: (-c["sim"], c["d"]))
        report.append({
            "key": key,
            "kind": entry["kind"],
            "our_name": our_name,
            "our_height": our_h,
            "our_lat": lat, "our_lng": lng,
            "best": cands[0] if cands else None,
            "others": [c for c in cands[1:4] if c["sim"] >= 0.5],
        })

    json.dump(report, open(REPORT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # خلاصهٔ کنسولی
    n_match = sum(1 for r in report if r["best"] and r["best"]["sim"] >= 0.9)
    n_soft = sum(1 for r in report if r["best"] and 0.45 <= r["best"]["sim"] < 0.9)
    n_none = sum(1 for r in report if not r["best"] or r["best"]["sim"] < 0.45)
    print(f"تطبیق قوی: {n_match} · تطبیق ضعیف (بازبینی): {n_soft} · بدون تطبیق: {n_none}")
    print("\n=== موارد نیازمندهٔ کالیبراسیون (تطبیق قوی با فاصلهٔ >۶۰ متر) ===")
    for r in report:
        b = r["best"]
        if b and b["sim"] >= 0.9 and b["d"] > 60:
            print(f"  {r['our_name']:<28} d={b['d']:>5}m dEle={b['dEle']} → OSM {b['lat']:.6f},{b['lng']:.6f} name={b['names'].get('name')}")
    print("\n=== تطبیق ضعیف (بازبینی دستی) ===")
    for r in report:
        b = r["best"]
        if b and 0.45 <= b["sim"] < 0.9:
            print(f"  {r['our_name']:<28} sim={b['sim']} d={b['d']:>5}m dEle={b['dEle']} osm={b['names'].get('name')} alt={b['names'].get('alt_name')}")
    print("\n=== بدون تطبیق در OSM ===")
    for r in report:
        b = r["best"]
        if not b or b["sim"] < 0.45:
            near = f"(نزدیک: d={b['d']} {b['names'].get('name')})" if b else ""
            print(f"  {r['our_name']:<28} {near}")


if __name__ == "__main__":
    main()
