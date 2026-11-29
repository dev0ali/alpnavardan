#!/usr/bin/env python3
# استخراج کامل قله‌ها + نشانگرهای فرعی برای بازبینی مختصات
import sqlite3
import json

conn = sqlite3.connect('/home/z/my-project/db/custom.db')
conn.row_factory = sqlite3.Row
cur = conn.cursor()
cur.execute("SELECT id, name, height, lat, lng, simorgh, extraMarkers, province, `range` FROM Peak ORDER BY lat DESC, lng DESC")
rows = cur.fetchall()

lines = []
n = 0
for r in rows:
    n += 1
    sim = "سیمرغ" if r["simorgh"] else "—"
    lines.append(f'{n}|{r["name"]}|{r["lat"]:.6f}|{r["lng"]:.6f}|{r["height"]}|{sim}|اصلی')
    raw = r["extraMarkers"]
    if not raw:
        continue
    try:
        extra = json.loads(raw)
    except Exception:
        continue
    for m in extra:
        if not isinstance(m, dict):
            continue
        lat = m.get("lat")
        lng = m.get("lng")
        if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
            continue
        n += 1
        mname = m.get("name") or ""
        mh = m.get("height") or r["height"]
        msim = "سیمرغ" if m.get("simorgh") else "—"
        lines.append(f'{n}|{r["name"]} — {mname}|{lat:.6f}|{lng:.6f}|{mh}|{msim}|نشانگر فرعی')

with open('/home/z/my-project/scripts/peaks_list.txt', 'w', encoding='utf-8') as f:
    f.write("\n".join(lines))

print(f"TOTAL_ROWS={len(lines)}")
print("\n".join(lines))
