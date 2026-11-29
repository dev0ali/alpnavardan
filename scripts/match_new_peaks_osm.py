#!/usr/bin/env python3
"""
پایپ‌لاین قله‌های جدید:
۱) پارس «upload/لیست قله ها.txt» → (شماره، نام، ارتفاع، لینک wikiloc، استان)
۲) نادیده‌گرفتن قله‌های موجود در DB (با نرمال‌سازی نام + نام‌های جایگزین دستی)
۳) تطبیق با گره‌های natural=peak/volcano ایران (scripts/overpass_iran_peaks.json)
   — امتیاز: نام (نرمال‌شده) + ارتفاع ele + بودن در bbox استان
خروجی: scripts/new_peaks_match.json
"""
import json
import re
import sqlite3
import unicodedata

LIST_FILE = "/home/z/my-project/upload/لیست قله ها.txt"
OSM_FILE = "/home/z/my-project/scripts/overpass_iran_peaks.json"
DB = "/home/z/my-project/db/custom.db"
OUT = "/home/z/my-project/scripts/new_peaks_match.json"

FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

SECTION_TO_PROVINCE = {
    "استان گیلان": "گیلان",
    "استان قزوین": "قزوین",
    "استان زنجان": "زنجان",
    "استان همدان": "همدان",
    "خط الرأس گرین": "قزوین",
    "استان فارس": "فارس",
    "استان مازندران": "مازندران",
    "استان مرکزی": "مرکزی",
    "استان آذربایجان شرقی": "آذربایجان شرقی",
    "استان اردبیل": "اردبیل",
    "استان سیستان و بلوچستان": "سیستان و بلوچستان",
    "استان قم": "قم",
    "استان چهارمحال و بختیاری": "چهارمحال و بختیاری",
    "استان گلستان": "گلستان",
    "استان یزد": "یزد",
    "استان کهگیلویه و بویراحمد": "کهگیلویه و بویراحمد",
    "استان سمنان": "سمنان",
    "استان تهران و البرز": "تهران",
}

# bbox تقریبی استان‌ها (فقط برای ابهام‌زدایی بین هم‌نام‌ها)
PROV_BBOX = {
    "گیلان": (36.6, 38.3, 48.4, 50.9),
    "قزوین": (35.3, 36.7, 48.8, 51.0),
    "زنجان": (35.6, 37.4, 46.9, 49.1),
    "همدان": (33.8, 35.3, 47.4, 49.6),
    "فارس": (27.4, 31.9, 51.2, 55.4),
    "مازندران": (35.6, 37.2, 50.5, 54.6),
    "مرکزی": (33.5, 35.3, 49.4, 51.3),
    "آذربایجان شرقی": (37.3, 39.4, 45.4, 48.1),
    "اردبیل": (38.0, 39.7, 47.2, 48.9),
    "سیستان و بلوچستان": (25.3, 31.5, 58.5, 63.5),
    "قم": (34.2, 35.1, 50.4, 51.1),
    "چهارمحال و بختیاری": (31.4, 32.8, 49.6, 51.3),
    "گلستان": (36.3, 38.1, 53.8, 56.3),
    "یزد": (30.3, 33.6, 52.8, 56.3),
    "کهگیلویه و بویراحمد": (30.2, 31.6, 50.4, 52.1),
    "سمنان": (33.9, 37.2, 51.5, 56.5),
    "تهران": (35.4, 36.3, 50.6, 53.3),
}

# قله‌های موجود DB که با نام متفاوتی در لیست آمده‌اند → «موجود» علامت می‌خورند
MANUAL_EXISTING = {
    "بل": "بل (اقلید)",
    "کلونچین": "کلونچی",
    "قاش مستان (دنا)": "دنا (قاش مستان)",
    "علم کوه": "علم‌کوه",
    "آزاد کوه": "آزادکوه",
    "شاه البرز": "شاه‌البرز",
    "سهند": "سهند (کمال)",
    "برف انبار": "برف‌انبار",
    "کلکچال": "کلک چال",
    # این‌ها موجودند ولی نامشان همان است — برای اطمینان:
    "پاشوره": "پاشوره",
    "بزم چال": "بزم‌چال",
    "توچال": "توچال",
    "جانستون": "جانستون",
    "خرسنگ": "خرسنگ",
    "دارآباد": "دارآباد",
    "ریزان": "ریزان",
    "سی چال": "سی چال",
    "شاه دژ": "شاه دژ",
    "دماوند": "دماوند",
    "تخت سلیمان": "تخت سلیمان",
    "سماموس": "سماموس",
    "الوند": "الوند",
    "یخچال": "یخچال",
    "سبلان": "سبلان",
    "تفتان": "تفتان",
    "شاهوار": "شاهوار",
    "دومیر": "دومیر",
    "گاوکشان": "گاوکشان",
    "زردکوه": "زردکوه بختیاری",
}


def norm(s):
    if not s:
        return ""
    s = s.translate(FA_DIGITS)
    s = s.replace("\u200c", " ")
    s = (s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه")
          .replace("أ", "ا").replace("إ", "ا").replace("ؤ", "و").replace("ئ", "ی")
          .replace("آ", "ا").replace("ٱ", "ا"))
    s = s.replace("\u06c0", "ه")
    s = re.sub(r"[\(\)«»\"'\[\]]", " ", s)
    s = s.replace("ـ", "")
    s = re.sub(r"\bقله\b", " ", s)
    s = re.sub(r"[\s\-_/،,·]+", " ", s).strip()
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s*\d+\s*$", "", s)
    return s


def name_candidates(raw):
    """نام خام → نام‌های جایگزین کاندید: کل رشته، بخش‌های داخل پرانتز، بخش‌های جدا با «/»."""
    out = {norm(raw)}
    inner = re.findall(r"\(([^)]+)\)", raw or "")
    for part in inner:
        for sub in re.split(r"[/،]", part):
            out.add(norm(sub))
        out.add(norm(re.sub(r"\([^)]*\)", " ", raw)))
    for sub in re.split(r"[/،]", raw or ""):
        out.add(norm(sub))
    out.discard("")
    return out


def parse_ele(t):
    if t is None:
        return None
    try:
        return float(str(t).replace("m", "").replace(",", "").replace("٬", "").strip())
    except Exception:
        return None


def parse_list():
    entries = []
    section = None
    text = open(LIST_FILE, encoding="utf-8").read()
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("===="):
            continue
        if line.startswith("استان") or line.startswith("خط الرأس"):
            if "فهرست" in line or "+" in line:
                continue
            section = line.strip()
            continue
        m = re.match(r"^(\d+)\s*\|\s*(.+?)\s*\|\s*(\d+)\s*متر", line)
        if m and section:
            num = int(m.group(1))
            name = m.group(2).strip()
            height = int(m.group(3))
            entries.append({
                "num": num, "name": name, "height": height,
                "province": SECTION_TO_PROVINCE.get(section, section), "section": section,
            })
    return entries


def load_osm():
    d = json.load(open(OSM_FILE, encoding="utf-8"))
    out = []
    for e in d.get("elements", []):
        tags = e.get("tags", {})
        names = set()
        for k in ("name", "name:fa", "alt_name", "loc_name", "old_name"):
            v = tags.get(k)
            if v:
                for p in re.split(r"[;,]", v):
                    p = p.strip()
                    if p:
                        names.add(p)
        if not names:
            continue
        out.append({
            "id": e["id"], "lat": e["lat"], "lng": e["lon"],
            "ele": parse_ele(tags.get("ele")),
            "names": names,
            "name": tags.get("name") or "",
            "name_fa": tags.get("name:fa") or "",
        })
    return out


def name_score(cands, node_names):
    """بهترین امتیاز نام بین کاندیدهای لیست و نام‌های گره."""
    best = 0.0
    best_pair = None
    nn = {n: norm(n) for n in node_names}
    for c in cands:
        if not c:
            continue
        for raw, n in nn.items():
            if not n:
                continue
            if c == n:
                if best < 1.0:
                    best, best_pair = 1.0, (c, raw)
            else:
                shorter, longer = (c, n) if len(c) <= len(n) else (n, c)
                if shorter and shorter in longer:
                    sc = 0.72
                else:
                    tc = set(c.split())
                    tn = set(n.split())
                    if tc and tn:
                        inter = len(tc & tn)
                        sc = 0.45 * inter / max(len(tc), len(tn))
                    else:
                        sc = 0.0
                if sc > best:
                    best, best_pair = sc, (c, raw)
    return best, best_pair


def prov_score(lat, lng, prov):
    bb = PROV_BBOX.get(prov)
    if not bb:
        return 0.5
    la0, la1, lo0, lo1 = bb
    if la0 <= lat <= la1 and lo0 <= lng <= lo1:
        return 1.0
    pad = 0.35
    if la0 - pad <= lat <= la1 + pad and lo0 - pad <= lng <= lo1 + pad:
        return 0.5
    return 0.0


def main():
    entries = parse_list()
    osm = load_osm()
    con = sqlite3.connect(DB)
    db_names = [r[0] for r in con.execute("SELECT name FROM Peak").fetchall()]
    con.close()
    db_norm = {}
    for n in db_names:
        db_norm[norm(n)] = n
    # نام‌های جایگزین دستی (لیست → نام DB)
    manual_db = {}
    for k, v in MANUAL_EXISTING.items():
        manual_db[norm(k)] = v

    results = []
    for e in entries:
        cands = name_candidates(e["name"])
        db_hit = None
        for c in cands:
            if c in manual_db:
                db_hit = manual_db[c]
                break
        if not db_hit:
            for c in cands:
                if c in db_norm:
                    db_hit = db_norm[c]
                    break
        rec = dict(e)
        if db_hit:
            rec["existing"] = db_hit
            results.append(rec)
            continue
        # تطبیق OSM
        scored = []
        for node in osm:
            ns, pair = name_score(cands, node["names"])
            if ns < 0.7:
                continue
            ps = prov_score(node["lat"], node["lng"], e["province"])
            if node["ele"]:
                es = max(0.0, 1 - abs(node["ele"] - e["height"]) / 500)
            else:
                es = 0.5
            total = ns * 0.55 + es * 0.25 + ps * 0.20
            if ns == 1.0 and ps >= 0.5:
                total = max(total, 0.86)
            if total >= 0.75:
                scored.append((total, ns, es, ps, node, pair))
        scored.sort(key=lambda t: t[0], reverse=True)
        if scored:
            total, ns, es, ps, node, pair = scored[0]
            rec.update({
                "match_score": round(total, 3),
                "osm_id": node["id"],
                "osm_lat": node["lat"], "osm_lng": node["lng"],
                "osm_name": node["name"], "osm_name_fa": node["name_fa"],
                "osm_ele": node["ele"],
                "matched_with": pair[1],
                "alt_candidates": [
                    {"id": s[4]["id"], "name": s[4]["name"], "lat": s[4]["lat"],
                     "lng": s[4]["lng"], "ele": s[4]["ele"], "score": round(s[0], 3)}
                    for s in scored[1:4]
                ],
            })
        else:
            rec["unmatched"] = True
        results.append(rec)

    json.dump(results, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    n_exist = sum(1 for r in results if r.get("existing"))
    n_match = sum(1 for r in results if r.get("osm_id"))
    n_un = sum(1 for r in results if r.get("unmatched"))
    print(f"کل: {len(results)} | موجود در سایت: {n_exist} | جدید با تطبیق OSM: {n_match} | بدون تطبیق: {n_un}")
    print("\n--- بدون تطبیق (نیاز به Nominatim/wikiloc) ---")
    for r in results:
        if r.get("unmatched"):
            print(f"  {r['num']}. {r['name']} ({r['height']}م, {r['province']})")


if __name__ == "__main__":
    main()
