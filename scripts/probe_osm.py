#!/usr/bin/env python3
"""پروب مستقیم OSM API برای بررسی گره‌های قله در نواحی خاص."""
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

UA = "TehranAlpineNord/1.0 (peak coordinate calibration)"


def probe(name: str, lat: float, lng: float, half: float) -> None:
    q = urllib.parse.urlencode({
        "bbox": f"{lng - half},{lat - half},{lng + half},{lat + half}",
    })
    url = f"https://api.openstreetmap.org/api/0.6/map?{q}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        root = ET.fromstring(r.read())
    print(f"\n=== {name} — bbox مرکز ({lat},{lng}) ±{half} ===")
    for node in root.findall("node"):
        tags = {t.get("k"): t.get("v") for t in node.findall("tag")}
        nat = tags.get("natural", "")
        if nat not in ("peak", "volcano", "ridge", "saddle"):
            continue
        nm = tags.get("name") or tags.get("name:fa") or "(بی‌نام)"
        print(f"  {node.get('lat')},{node.get('lon')}  {nm} | ele={tags.get('ele','')} | {nat}"
              + (f" | alt={tags['alt_name']}" if tags.get("alt_name") else ""))


# علم کوه — دو فرضیه: گره OSM نامیناتیم در سمت جنوب، یا دیوار اصلی در شمال
probe("علم کوه — اطراف گره OSM", 36.3752, 50.9610, 0.010)
probe("علم کوه — قله واقعی احتمالی", 36.4370, 50.9850, 0.035)
# کلونچین — قله اصلی زردکوه
probe("زردکوه/کلونچین — قله", 32.6500, 50.0850, 0.045)
# بلقیس — دو گره شمالی/جنوبی + شاید گره بدون شماره
probe("بلقیس", 36.6700, 47.2950, 0.045)
# پازنان
probe("پازنان", 28.6858, 51.4044, 0.150)
# زلیخا — اطراف گره «قولی زلیخا» و اطراف مختصات ما
probe("قولی زلیخا", 35.8192, 46.5366, 0.012)
probe("زلیخا — محدوده ما", 35.8558, 46.6336, 0.120)
# کندر — بررسی ele گره
probe("کندر — گره OSM", 35.8710, 51.1636, 0.010)
# سبلان — تفکیک دو گره
probe("سبلان", 38.2680, 47.8370, 0.010)
time.sleep(1)
