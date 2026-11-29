#!/usr/bin/env python3
"""
fallback برای قله‌های بدون تطبیق: جستجوی نام در Nominatim (محدود به ایران).
- اول «قله <نام>» بعد «<نام>»
- ترجیح: type=peak، سپس بودن استان درست در display_name، سپس نزدیکی ارتفاع (اگر نمایش داده شود)
- خروجی: scripts/new_peaks_match.json به‌روزرسانی می‌شود (کلید nominatim)
"""
import json
import re
import time
import urllib.parse
import urllib.request

MATCH = "/home/z/my-project/scripts/new_peaks_match.json"
CACHE = "/home/z/my-project/scripts/nominatim_new_cache.json"
UA = "TehranAlpineNord/1.0 (peak coordinate calibration; contact: site admin)"

REJECT = {41, 44, 47, 153}
OVERRIDE_SULTAN = {22}


def norm(s):
    if not s:
        return ""
    s = s.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    s = s.replace("\u200c", " ")
    s = (s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه")
          .replace("أ", "ا").replace("إ", "ا").replace("آ", "ا"))
    s = re.sub(r"[\(\)«»\"'\[\]]", " ", s)
    s = re.sub(r"\bقله\b", " ", s)
    s = re.sub(r"[\s\-_/،,·]+", " ", s).strip()
    return re.sub(r"\s+", " ", s)


def search(q, cache):
    ck = "q:" + q
    if ck in cache:
        return cache[ck]
    url = ("https://nominatim.openstreetmap.org/search?"
           + urllib.parse.urlencode({"q": q, "countrycodes": "ir", "limit": 10, "format": "jsonv2"}))
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "fa"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)
            cache[ck] = data
            return data
        except Exception as e:
            print(f"    retry {attempt+1}: {e}")
            time.sleep(4)
    cache[ck] = []
    return []


def main():
    rs = json.load(open(MATCH, encoding="utf-8"))
    try:
        cache = json.load(open(CACHE, encoding="utf-8"))
    except Exception:
        cache = {}

    for r in rs:
        # رد تطبیق‌های غلط
        if r["num"] in REJECT and r.get("osm_id"):
            r["rejected"] = r.get("osm_name")
            for k in ("osm_id", "osm_lat", "osm_lng", "osm_name", "osm_name_fa", "osm_ele", "match_score", "alt_candidates", "matched_with"):
                r.pop(k, None)
            r["unmatched"] = True
        # اورراید سلطان ویس → گره ۱
        if r["num"] in OVERRIDE_SULTAN and r.get("osm_id"):
            r["osm_name"] = "سلطان ویس ۱"
            r["osm_lat"], r["osm_lng"] = 36.4426, 50.0378
            r["osm_ele"] = None
            r["override"] = "سلطان ویس ۱ (گره اصلی)"

    todo = [r for r in rs if r.get("unmatched") and not r.get("existing")]
    print(f"{len(todo)} قله برای جستجوی Nominatim")
    for r in todo:
        name = r["name"]
        prov = r["province"]
        print(f"  {r['num']}. {name} …", end=" ")
        cands = []
        for q in (f"قله {name}", name):
            data = search(q, cache)
            if data:
                cands = data
                if any(c.get("type") == "peak" for c in cands):
                    break
        if not cands:
            print("نتیجه‌ای نیست")
            continue
        best, best_score, why = None, -1, ""
        for c in cands:
            sc = 0.0
            t = c.get("type", "")
            if t == "peak":
                sc += 3
            elif t in ("mountain", "volcano", "ridge", "hill"):
                sc += 2
            elif t == "path":
                sc += 1
            dn = c.get("display_name", "")
            nm = c.get("name", "")
            if nm and norm(name) and (norm(name) in norm(nm) or norm(nm) in norm(name)):
                sc += 2
            for tok in (norm(name).split() if norm(name) else []):
                if tok in norm(dn):
                    sc += 0.2
            prov_variants = [prov, prov.replace(" و ", " و "), prov.replace("آذربایجان شرقی", "آذربایجان شرقی")]
            if prov in dn:
                sc += 4
            elif any(w in dn for w in (prov.replace("آذربایجان", "آذربايجان"), prov.replace("چهارمحال و بختیاری", "چهارمحال"))):
                sc += 3.5
            if sc > best_score:
                best, best_score, why = c, sc, f"type={t}|name={nm}"
        if best and best_score >= 5:
            r["nominatim"] = {
                "name": best.get("name"), "lat": float(best["lat"]), "lng": float(best["lon"]),
                "type": best.get("type"), "display_name": best.get("display_name"), "score": best_score,
            }
            print(f"→ {best.get('type')}: {best.get('name')} @ {best['lat']},{best['lon']} ({why})")
        else:
            if best:
                print(f"؟ ضعیف: {best.get('name')} ({best.get('type')})")
            else:
                print("نتیجه‌ای نیست")
        time.sleep(1.05)

    json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(rs, open(MATCH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    n_nom = sum(1 for r in rs if r.get("nominatim"))
    n_left = sum(1 for r in rs if r.get("unmatched") and not r.get("nominatim") and not r.get("existing"))
    print(f"\nNominatim: {n_nom} | باقی‌مانده برای wikiloc: {n_left}")


if __name__ == "__main__":
    main()
