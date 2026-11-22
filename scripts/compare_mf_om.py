#!/usr/bin/env python3
"""پارس جدول mountain-forecast علم‌کوه — ساختار فعلی (div-based rows)."""
import re

raw = open("/tmp/mf_alamkuh.html", encoding="utf-8").read()

# کدام ارتفاع رندر شده؟ (لینک فعال انتخابگر ارتفاع)
m = re.search(r'forecast-table__location-caption[^>]*>(.*?)<', raw)
print("caption:", m.group(1).strip() if m else "?")
for m in re.finditer(r'<a[^>]*class="[^"]*forecast-table__ elevation[^"]*"[^>]*>', raw):
    print("sel:", m.group(0)[:150])

# عنوان قله و ارتفاع
m = re.search(r'<h1[^>]*>(.*?)</h1>', raw, re.S)
print("h1:", re.sub(r"<[^>]+>", "", m.group(1)).strip() if m else "?")
m = re.search(r'(__location-elevation|location__elevation)[^>]*>(.*?)<', raw)
print("elev:", m.group(2) if m else "?")

def clean(s):
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", s).strip()

# سطرهای داده بر اساس data-row
for rowm in re.finditer(r'<tr class="forecast-table__row" data-row="([^"]+)">(.*?)</tr>', raw, re.S):
    name, body = rowm.group(1), rowm.group(2)
    th = re.search(r'<th[^>]*>(.*?)</th>', body, re.S)
    label = clean(th.group(1)) if th else ""
    cells = re.findall(r'<td class="forecast-table__cell"[^>]*>(.*?)</td>', body, re.S)
    vals = [clean(c) for c in cells]
    print(f"[{name}] {label:<12} {vals[:10]}")

# سطر روزها (headers)
m = re.search(r'<tr class="forecast-table__row" data-row="time">(.*?)</tr>', raw, re.S)
if m:
    ths = re.findall(r'<th[^>]*>(.*?)</th>', m.group(1), re.S)
    print("time-row ths:", [clean(t) for t in ths])

# METAR (شرایط فعلی ایستگاه‌های نزدیک)
for m in re.finditer(r'<tr class="metar__row">(.*?)</tr>', raw, re.S):
    print("metar:", clean(m.group(1))[:160])
