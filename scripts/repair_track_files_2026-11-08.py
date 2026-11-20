#!/usr/bin/env python3
"""تعمیر فایل‌های مسیر (GPX) — ۲۰۲۶-۱۱-۰۸:
۱) ردیف‌هایی که فایل اصلی‌شان روی دیسک نیست → بازتولید فایل GPX از نقاط
   ذخیره‌شده (pointsJson + waypointsJson) در همان مسیر fileUrl؛
۲) فایل‌های موجود با نام غیرلاتین (مثل «زرین کوه.gpx») → تغییر نام فینگلیش
   روی دیسک + به‌روزرسانی fileUrl/originalName؛
۳) گزارش کامل؛ idempotent است — اجرای دوباره فقط موارد باقی‌مانده را می‌گیرد.

علت: بسته‌های دانلودی قبلی پوشه‌های ماهانهٔ uploads/tracks را همراه DB
ارجاع‌شده نمی‌بردند → دانلود بعضی مسیرها ۴۰۴ می‌شد.
"""
import json
import os
import re
import sqlite3
import sys
from urllib.parse import unquote

ROOT = "/home/z/my-project"
DB = os.path.join(ROOT, "db/custom.db")
PUB = os.path.join(ROOT, "public")

# ---------- فینگلیش (هم‌ارز src/lib/finglish.ts) ----------
FA_LETTERS = {
    "\u0622": "a", "\u0623": "a", "\u0625": "e", "\u0627": "a", "\u0671": "a",
    "\u0628": "b", "\u067E": "p", "\u062A": "t", "\u062B": "s",
    "\u062C": "j", "\u0686": "ch",
    "\u062D": "h", "\u062E": "kh",
    "\u062F": "d", "\u0630": "z",
    "\u0631": "r", "\u0632": "z", "\u0698": "zh",
    "\u0633": "s", "\u0634": "sh", "\u0635": "s", "\u0636": "z",
    "\u0637": "t", "\u0638": "z",
    "\u0639": "a", "\u063A": "gh",
    "\u0641": "f", "\u0642": "q", "\u0643": "k", "\u06A9": "k", "\u06AF": "g",
    "\u0644": "l", "\u0645": "m", "\u0646": "n",
    "\u0648": "v", "\u0624": "v",
    "\u0647": "h", "\u0629": "h",
    "\u064A": "i", "\u06CC": "i", "\u0626": "i",
    "\u0654": "a",
}
FA_DIGITS = {
    "\u06F0": "0", "\u06F1": "1", "\u06F2": "2", "\u06F3": "3", "\u06F4": "4",
    "\u06F5": "5", "\u06F6": "6", "\u06F7": "7", "\u06F8": "8", "\u06F9": "9",
    "\u0660": "0", "\u0661": "1", "\u0662": "2", "\u0663": "3", "\u0664": "4",
    "\u0665": "5", "\u0666": "6", "\u0667": "7", "\u0668": "8", "\u0669": "9",
}
STRIP_RE = re.compile(r"[\u064B-\u065F\u0670\u0640\u200E\u200F\uFEFF]")
SEPARATORS = re.compile(r"[\s\u200C,،;؛:؟?()\[\]{}\"'«»“”‘’/\\|+*…—–_\u00B7]")


def finglish(raw: str) -> str:
    out = []
    for ch in STRIP_RE.sub("", raw):
        if ch in FA_LETTERS:
            out.append(FA_LETTERS[ch])
        elif ch in FA_DIGITS:
            out.append(FA_DIGITS[ch])
        else:
            out.append(ch)
    s = "".join(out).lower()
    s = SEPARATORS.sub("-", s)
    s = re.sub(r"[^a-z0-9.-]", "-", s)
    s = re.sub(r"-{2,}", "-", s)
    s = re.sub(r"^[.-]+|[.-]+$", "", s)
    return s


def finglish_file_base(name: str, fallback="track", max_len=60) -> str:
    base = re.split(r"[\\/]", name)[-1]
    dot = base.rfind(".")
    stem = base[:dot] if dot > 0 else base
    converted = finglish(stem)[:max_len]
    converted = re.sub(r"^[.-]+|[.-]+$", "", converted)
    return converted or fallback


SAFE_NAME_RE = re.compile(r"^[A-Za-z0-9._-]+$")


# ---------- بازتولید GPX (هم‌ارز buildGpx در src/lib/gpx.ts) ----------
def esc(s):
    return (
        str(s).replace("&", "&amp;").replace("<", "&lt;")
        .replace(">", "&gt;").replace('"', "&quot;")
    )


def coord(n):
    return str(round(round(n * 1000000) / 1000000, 6))


def ele_tag(e):
    if isinstance(e, (int, float)) and e == e:  # not NaN
        return f"<ele>{round(e * 10) / 10}</ele>"
    return ""


def build_gpx(name, points, waypoints):
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<gpx version="1.1" creator="Alpnavardan" xmlns="http://www.topografix.com/GPX/1/1">\n'
        f"  <metadata><name>{esc(name)}</name></metadata>\n"
        f"  <trk><name>{esc(name)}</name><trkseg>\n"
    )
    for p in points:
        t = f"<time>{esc(p['t'])}</time>" if p.get("t") else ""
        xml += f'    <trkpt lat="{coord(p["lat"])}" lon="{coord(p["lng"])}">{ele_tag(p.get("ele"))}{t}</trkpt>\n'
    xml += "  </trkseg></trk>\n"
    for w in waypoints:
        xml += f'  <wpt lat="{coord(w["lat"])}" lon="{coord(w["lng"])}">{ele_tag(w.get("ele"))}<name>{esc(w.get("name", "نقطه"))}</name></wpt>\n'
    xml += "</gpx>\n"
    return xml


def parse_json(raw, default):
    try:
        v = json.loads(raw or "")
        return v if v is not None else default
    except Exception:
        return default


def main():
    dry = "--dry" in sys.argv
    db = sqlite3.connect(DB, timeout=30)
    db.execute("PRAGMA busy_timeout=30000")
    rows = db.execute(
        "SELECT id, name, originalName, fileUrl, fileType, pointsJson, waypointsJson FROM Track"
    ).fetchall()

    all_urls = {r[3] for r in rows}
    regen, renamed, ok, broken = [], [], [], []

    for tid, name, original, file_url, ftype, points_json, wps_json in rows:
        if not file_url or not file_url.startswith("/uploads/tracks/"):
            broken.append((name, file_url, "نشانی فایل نامعتبر"))
            continue
        rel = unquote(file_url)
        fs_path = os.path.join(PUB, rel.lstrip("/"))
        cur_name = rel.split("/")[-1]
        dir_path = os.path.dirname(fs_path)

        if os.path.isfile(fs_path):
            if SAFE_NAME_RE.match(cur_name):
                ok.append((name, cur_name))
                continue
            # نام غیرلاتین → تغییر نام فینگلیش
            stem = finglish_file_base(cur_name, "track")
            dot = cur_name.rfind(".")
            ext = cur_name[dot + 1:].lower() if dot > 0 else ""
            dir_url = "/".join(file_url.split("/")[:-1])
            target = f"{stem}.{ext}" if ext else stem
            n = 2
            while os.path.exists(os.path.join(dir_path, target)) or f"{dir_url}/{target}" in all_urls:
                target = f"{stem}-{n}.{ext}" if ext else f"{stem}-{n}"
                n += 1
            if dry:
                renamed.append((name, cur_name, target + " (dry)"))
                continue
            os.makedirs(dir_path, exist_ok=True)
            os.rename(fs_path, os.path.join(dir_path, target))
            new_url = f"{dir_url}/{target}"
            db.execute(
                "UPDATE Track SET fileUrl=?, originalName=? WHERE id=?", (new_url, target, tid)
            )
            all_urls.discard(file_url)
            all_urls.add(new_url)
            renamed.append((name, cur_name, target))
            continue

        # فایل نیست → بازتولید از نقاط (فقط GPX)
        points = parse_json(points_json, [])
        wps = parse_json(wps_json, [])
        if ftype and ftype.lower() != "gpx":
            broken.append((name, file_url, f"فایل {ftype} موجود نیست و بازتولید فقط برای GPX است"))
            continue
        if not isinstance(points, list) or len(points) < 2:
            broken.append((name, file_url, "فایل موجود نیست و نقاط کافی برای بازتولید نیست"))
            continue
        if dry:
            regen.append((name, file_url + " (dry)"))
            continue
        os.makedirs(dir_path, exist_ok=True)
        with open(fs_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(build_gpx(name, points, wps if isinstance(wps, list) else []))
        regen.append((name, file_url))

    if not dry:
        db.commit()
    db.close()

    print(f"سالم (بدون تغییر): {len(ok)}")
    for n, f in ok:
        print(f"  OK    {n} → {f}")
    print(f"\nبازتولید‌شده از نقاط: {len(regen)}")
    for n, f in regen:
        print(f"  REGEN {n} → {f}")
    print(f"\nتغییرنام‌یافته به فینگلیش: {len(renamed)}")
    for n, old, new in renamed:
        print(f"  RENAME {n}: {old} → {new}")
    print(f"\nغیرقابل تعمیر: {len(broken)}")
    for n, f, why in broken:
        print(f"  BROKEN {n} → {f} — {why}")
    if dry:
        print("\n(حالت --dry: هیچ تغییری اعمال نشد)")


if __name__ == "__main__":
    main()
