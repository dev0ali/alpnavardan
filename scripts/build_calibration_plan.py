#!/usr/bin/env python3
"""
جدول تصمیم نهایی کالیبراسیون مختصات قله‌ها بر مبنای دادهٔ OSM.
خروجی: scripts/osm_calibration_plan.json + جدول بازبینی
"""
import json
import math
import re

CACHE = "/home/z/my-project/scripts/osm_peak_cache.json"
PLAN = "/home/z/my-project/scripts/osm_calibration_plan.json"

FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def norm(s: str | None) -> str:
    if not s:
        return ""
    s = s.translate(FA_DIGITS)
    s = s.replace("\u200c", " ")
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ِ", "").replace("ُ", "").replace("َ", "")
    s = re.sub(r"[\(\)«»\"']", " ", s)
    s = re.sub(r"\bقله\b", " ", s)
    s = re.sub(r"[\s\-_/]+", " ", s).strip()
    return re.sub(r"\s+", " ", s)


def haversine(a_lat, a_lng, b_lat, b_lng):
    r = 6371000.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b_lng - a_lng) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def find_node(cache, our_name, osm_name, kind="peak"):
    """یافتن گره OSM با نام دقیق (نزدیک‌ترین به مختصات فعلی)."""
    e = cache[our_name] if our_name in cache else None
    if e is None:
        return None
    best = None
    for n in e["nodes"]:
        t = n["tags"]
        if t.get("natural") != kind:
            continue
        names = [t.get(k) for k in ("name", "name:fa", "alt_name", "loc_name", "old_name") if t.get(k)]
        flat = [p.strip() for v in names if v for p in re.split(r"[;,]", v)]
        if any(norm(x) == norm(osm_name) for x in flat):
            d = haversine(e["lat"], e["lng"], n["lat"], n["lng"])
            if best is None or d < best[0]:
                best = (d, n)
    return best


def direct(lat, lng):
    return {"lat": lat, "lng": lng, "d": None}


def main() -> None:
    cache = json.load(open(CACHE, encoding="utf-8"))
    # نمایه نام → کلید (نام‌ها یکتا هستند؛ نشانگرهای فرعی نام خود را دارند)
    by_name = {}
    for key, e in cache.items():
        by_name.setdefault(e["name"], key)

    def key_of(name):
        k = by_name.get(name)
        if k is None:
            print(f"  !! کلید کش یافت نشد: {name}")
        return k

    # ── ۱) تطبیق خودکار: برابری نام (با یا بدون فاصله) با گره OSM ──
    plan = {}  # cache-key → {lat,lng,d,osm_name,note}
    for key, e in cache.items():
        o_norm = norm(e["name"])
        o_compact = o_norm.replace(" ", "")
        best = None
        for n in e["nodes"]:
            t = n["tags"]
            names = [t.get(k) for k in ("name", "name:fa", "alt_name", "loc_name", "old_name") if t.get(k)]
            for v in names:
                for cand in re.split(r"[;,]", v):
                    if not cand.strip():
                        continue
                    c_norm = norm(cand)
                    if c_norm == o_norm or c_norm.replace(" ", "") == o_compact:
                        d = haversine(e["lat"], e["lng"], n["lat"], n["lng"])
                        if d <= 2600 and (best is None or d < best["d"]):
                            best = {"lat": n["lat"], "lng": n["lng"], "d": d,
                                    "osm_name": t.get("name") or cand.strip(), "via": "name"}
        if best:
            plan[key] = best

    # ── ۲) استثناها: قله‌هایی که نباید جابه‌جا شوند (گره OSM با نام دیگر یا بدون تطبیق) ──
    KEEP = ["سای", "بندعیش", "کلاهون", "چودار", "اسب\u200cگیرون", "شاه\u200cورس", "قره\u200cداغ ۱",
            "قره\u200cداغ ۲", "رخش ۲", "پاشوره ۲", "سربازارک", "سیاه سنگ", "دو شاخ",
            "برف\u200cانبار", "سیاه بند", "زردکوه بختیاری"]
    for k in KEEP:
        ck = by_name.get(k)
        if ck:
            plan.pop(ck, None)

    # ── ۳) بازنویسی‌های دستی (تطبیق نامیِ نوع دوم/نام‌های متفاوت) ──
    def ov(our_name, osm_name, note=""):
        k = key_of(our_name)
        if k is None:
            return
        r = find_node(cache, k, osm_name)
        if r:
            plan[k] = {"lat": r[1]["lat"], "lng": r[1]["lng"], "d": r[0],
                       "osm_name": r[1]["tags"].get("name") or osm_name, "via": note or "manual"}
        else:
            print(f"  !! بازنویسی یافت نشد: {our_name} ← {osm_name}")

    ov("رندون", "رندان", "تغییر نام به رندان + کالیبره")          # → تغییر نام
    ov("منار", "مِنار", "پین ما روی گره گُلوی بود؛ گره مِنار واقعی")
    ov("سیرباد", "شیرباد", "املای س/ش")
    ov("یخچال", "یخچال", "در جعبهٔ محلی نیامده بود (۵ کیلومتر)")
    ov("شاه دژ", "شاهدژ", "فاصلهٔ زیاد ولی تنها گره هم‌نام")
    ov("برج خلنو", "برج", "خانوادهٔ خلنو")
    ov("کلون بستک", "کلوم بستک", "املای م/ن")
    ov("پروانه ۱", "پروانه غربی", "شماره‌گذاری جهت‌دار OSM")
    ov("پروانه ۲", "پروانه شرقی", "شماره‌گذاری جهت‌دار OSM")
    ov("چنگیزچال", "چنگیز چال ۲", "پین اصلی روی گره ۲")
    ov("چنگیزچال ۱", "چنگیز چال ۱", "")
    ov("چنگیزچال ۳", "چنگیز چال ۳", "")
    ov("سرکچال", "سرکچال", "alt: سرکچال ۳")
    ov("جانستون", "جانستون شرقی", "پین ما دقیقاً روی گره جانستون شرقی است")
    ov("دنا (قاش مستان)", "دنا", "alt_name: قاش مستان")
    ov("سن\u200cبران (اشترانکوه)", "اشترانکوه", "alt_name: سن بران")
    ov("سهند (کمال)", "کمال", "بلندترین قلهٔ سهند")
    ov("بلقیس", "بلقیس شمالی", "دو گره شمالی/جنوبی — شمالی")
    ov("زلیخا", "قولی زلیخا", "تنها گرهٔ زلیخانام منطقه")
    ov("کندر", "کندر", "فاصلهٔ زیاد ولی تنها گره هم‌نام")

    def find_node_any_kind(cache, our_name, osm_name):
        """یافتن گره با نام دقیق بدون توجه به نوع (peak/volcano)."""
        k = key_of(our_name)
        if k is None:
            return None
        e = cache[k]
        best = None
        for n in e["nodes"]:
            t = n["tags"]
            names = [t.get(kk) for kk in ("name", "name:fa", "alt_name", "loc_name", "old_name") if t.get(kk)]
            flat = [p.strip() for v in names if v for p in re.split(r"[;,]", v)]
            if any(norm(x) == norm(osm_name) for x in flat):
                d = haversine(e["lat"], e["lng"], n["lat"], n["lng"])
                if best is None or d < best[0]:
                    best = (d, n)
        return best

    # سهند (کمال) — گره OSM از نوع volcano است
    r = find_node_any_kind(cache, "سهند (کمال)", "کمال")
    if r:
        plan[key_of("سهند (کمال)")] = {"lat": r[1]["lat"], "lng": r[1]["lng"], "d": r[0],
                                       "osm_name": "کمال", "via": "گره volcano سهند (بلندترین نقطه)"}

    # مختصات مستقیم از Nominatim/پروب (بیرون از جعبهٔ محلی)
    DIRECT = {
        "علم\u200cکوه": (36.3752238, 50.9610108, "گره علم‌ کوه OSM؛ با ویکی‌پدیا (۳۶°۲۲′N ۵۰°۵۸′E) تأیید"),
        "سبلان": (38.2681344, 47.8369882, "گره peak سبلان ۴۸۱۱"),
        "الوند": (34.7633513, 48.4024727, "ویکی‌پدیا ۳۴°۴۵′۴۴″N ۴۸°۲۴′E"),
        "اورین": (38.5539864, 44.5737244, "گره اورین OSM"),
        "بل (اقلید)": (30.7772116, 52.7505442, "گره بل OSM"),
        "تشگر": (27.8949996, 56.3308274, "گره تشگر OSM"),
        "دومیر": (33.9267339, 51.0430794, "گره دومیر OSM"),
        "شاه\u200cجهان": (37.0327236, 57.9003257, "گره شاه جهان OSM"),
        "پازنان": (28.7204641, 51.4676848, "گره بیرمی (alt_name: پازنان)"),
        "کان\u200cصیفی": (33.3932219, 46.7810166, "گره کان صیفی OSM"),
        "کینو": (32.5673237, 49.5640836, "گره کینو OSM"),
        "گاوکشان": (36.5235536, 54.4562092, "گره گاوکشان OSM"),
        "بینالود": (36.4267224, 58.8475510, "گره بینالود OSM"),
        "زردکوه بختیاری": (32.3645807, 50.0773489, "گره زردکوه (alt: کلونچین) ۴۲۱۳م"),
        "کلونچی": (32.3645807, 50.0773489, "گره کلونچین = قلّهٔ زردکوه (alt_name)"),
        "بلقیس": (36.6687900, 47.2984276, "گره بلقیس شمالی OSM (۳۳۳۰م)"),
        "زلیخا": (35.8191925, 46.5366209, "گره قولی زلیخا OSM (۳۱۶۸م)"),
        "کندر": (35.8709936, 51.1636367, "گره کندر OSM (۳۲۲۰م)"),
    }
    for k, (lat, lng, note) in DIRECT.items():
        ck = key_of(k)
        if ck is None:
            continue
        d = haversine(cache[ck]["lat"], cache[ck]["lng"], lat, lng)
        plan[ck] = {"lat": lat, "lng": lng, "d": d, "osm_name": "direct", "via": note}

    # ── گزارش ──
    rows = []
    for key in sorted(plan):
        e = cache[key]
        p = plan[key]
        if p["d"] is not None and p["d"] <= 1.5:
            continue  # جابه‌جایی نامحسوس
        rows.append((key, e["name"], e["lat"], e["lng"], p))
    rows.sort(key=lambda r: -(r[4]["d"] or 0))
    print(f"\n◆ {len(plan)} قله کالیبره می‌شود ({len(rows)} مورد با جابه‌جایی >۱.۵ متر):\n")
    for key, nm, lat, lng, p in rows:
        print(f"  {nm:<26} {p['d'] or 0:>6.0f}m → {p['lat']:.6f},{p['lng']:.6f}"
              f"  ({p['osm_name'] if isinstance(p['osm_name'], str) else ''} :: {p['via']})")
    json.dump(plan, open(PLAN, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nذخیره شد: {PLAN}")


if __name__ == "__main__":
    main()
