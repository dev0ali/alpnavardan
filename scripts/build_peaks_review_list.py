#!/usr/bin/env python3
# ساخت فهرست کامل قله‌ها: xlsx (راست‌به‌چپ) + txt قابل‌کپی
import sys, os, sqlite3, json

XLSX_SKILL_DIR = "/home/z/my-project/skills/xlsx"
for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, "templates")]:
    if sub not in sys.path:
        sys.path.insert(0, sub)
from base import (PRIMARY, NEUTRAL_900, NEUTRAL_600, NEUTRAL_200, NEUTRAL_0, NEUTRAL_100,
                  Font, PatternFill, Alignment, Border, Side)

# فونت فارسی — Tahoma (پشتیبانی کامل فارسی در ویندوز/آفیس)
FA_FONT = "Tahoma"

# ─── ترتیب الفبای فارسی ───
FA_ORDER = "آاأإئبپتثجچحخدذرزژسشصضطظعغفقکكگلمنوؤهةیي"
FA_RANK = {ch: i + 1 for i, ch in enumerate(FA_ORDER)}

def fa_key(s: str):
    ranks = []
    for ch in s:
        if ch in ("\u200c", " ", "'", "‌"):
            ranks.append(0)
        elif ch in FA_RANK:
            ranks.append(FA_RANK[ch])
        elif ch.isdigit() or ch in "۰۱۲۳۴۵۶۷۸۹":
            ranks.append(100 + (int(ch) if ch.isdigit() else "۰۱۲۳۴۵۶۷۸۹".index(ch)))
        elif ch in "().–—-–…":
            ranks.append(200)
        else:
            ranks.append(300 + ord(ch))
    return ranks

# ─── خواندن داده‌ها ───
conn = sqlite3.connect("/home/z/my-project/db/custom.db")
conn.row_factory = sqlite3.Row
cur = conn.cursor()
cur.execute("SELECT id, name, height, lat, lng, simorgh, extraMarkers, province FROM Peak")
rows = [dict(r) for r in cur.fetchall()]

# هر قله + نشانگرهای فرعی‌اش
entries = []  # (name, lat, lng, height, simorgh, province, kind, parent)
for r in sorted(rows, key=lambda x: fa_key(x["name"])):
    entries.append(dict(name=r["name"], lat=r["lat"], lng=r["lng"], height=r["height"],
                        simorgh=bool(r["simorgh"]), province=r["province"], kind="اصلی", parent=""))
    raw = r["extraMarkers"]
    if not raw:
        continue
    try:
        extra = json.loads(raw)
    except Exception:
        continue
    for m in extra:
        if not isinstance(m, dict) or not isinstance(m.get("lat"), (int, float)) or not isinstance(m.get("lng"), (int, float)):
            continue
        entries.append(dict(name=(m.get("name") or "").strip() or f"نشانگر {r['name']}",
                            lat=m["lat"], lng=m["lng"],
                            height=m.get("height") if isinstance(m.get("height"), (int, float)) and m.get("height") else r["height"],
                            simorgh=bool(m.get("simorgh", r["simorgh"])), province=r["province"],
                            kind=f"فرعی ({r['name']})", parent=r["name"]))

n_main = sum(1 for e in entries if e["kind"] == "اصلی")
n_sub = len(entries) - n_main

# ─── فایل TXT قابل‌کپی ───
txt_path = "/home/z/my-project/download/فهرست-قله‌های-سایت.txt"
with open(txt_path, "w", encoding="utf-8") as f:
    f.write("ردیف | نام قله | عرض جغرافیایی (lat) | طول جغرافیایی (lng) | ارتفاع (متر) | استان | سیمرغ | نوع\n")
    f.write("-" * 96 + "\n")
    for i, e in enumerate(entries, 1):
        sim = "بله" if e["simorgh"] else "—"
        f.write(f"{i} | {e['name']} | {e['lat']:.6f} | {e['lng']:.6f} | {e['height']} | {e['province']} | {sim} | {e['kind']}\n")

# ─── فایل XLSX ───
from openpyxl import Workbook
from openpyxl.utils import get_column_letter

wb = Workbook()
ws = wb.active
ws.title = "قله‌ها"
ws.sheet_view.rightToLeft = True
ws.sheet_view.showGridLines = False

headers = ["ردیف", "نام قله", "عرض جغرافیایی (lat)", "طول جغرافیایی (lng)",
           "ارتفاع (متر)", "استان", "سیمرغ", "نوع"]
last_col = len(headers) + 1  # شروع از B

# عنوان
ws.merge_cells(start_row=2, start_column=2, end_row=2, end_column=last_col)
ws.cell(row=2, column=2, value="فهرست کامل قله‌های ثبت‌شده — آلپ‌نوردان تهران")
ws.cell(row=2, column=2).font = Font(name=FA_FONT, size=16, bold=True, color=PRIMARY)
ws.cell(row=2, column=2).alignment = Alignment(horizontal="right", vertical="center")
ws.row_dimensions[2].height = 32
ws.column_dimensions["A"].width = 3
ws.row_dimensions[1].height = 15
ws.row_dimensions[3].height = 8

# سرستون‌ها
for col, h in enumerate(headers, 2):
    c = ws.cell(row=4, column=col, value=h)
    c.fill = PatternFill("solid", fgColor=PRIMARY)
    c.font = Font(name=FA_FONT, size=11, bold=True, color="FFFFFF")
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    c.border = Border(bottom=Side(style="thin", color=NEUTRAL_200))
ws.row_dimensions[4].height = 30

# داده‌ها
for i, e in enumerate(entries):
    rn = 5 + i
    vals = [i + 1, e["name"], round(e["lat"], 6), round(e["lng"], 6), e["height"],
            e["province"], "بله" if e["simorgh"] else "—", e["kind"]]
    fill = PatternFill("solid", fgColor=(NEUTRAL_0 if i % 2 == 0 else NEUTRAL_100))
    for col, v in enumerate(vals, 2):
        c = ws.cell(row=rn, column=col, value=v)
        c.fill = fill
        c.font = Font(name=FA_FONT, size=11, color=NEUTRAL_900)
        if col in (4, 5):  # مختصات
            c.number_format = "0.000000"
            c.alignment = Alignment(horizontal="center", vertical="center")
        elif col in (2, 6):  # ردیف و ارتفاع
            c.alignment = Alignment(horizontal="center", vertical="center")
        elif col == 8:  # سیمرغ
            c.alignment = Alignment(horizontal="center", vertical="center")
        else:
            c.alignment = Alignment(horizontal="right", vertical="center")
    ws.row_dimensions[rn].height = 20

last_data_row = 4 + len(entries)

# یادداشت پایانی
note_row = last_data_row + 2
ws.cell(row=note_row, column=2, value=f"مجموع: {n_main} قله اصلی + {n_sub} نشانگر فرعی (قله‌های چندقله‌ای) = {len(entries)} ردیف")
ws.cell(row=note_row, column=2).font = Font(name=FA_FONT, size=9, color=NEUTRAL_600)
ws.cell(row=note_row + 1, column=2, value="مختصات اعشاری (decimal degrees) بر پایه WGS84 — از صفحات Wikiloc استخراج شده‌اند. «فرعی» یعنی نشانگر روی نقشه که صفحهٔ قلهٔ اصلی را باز می‌کند.")
ws.cell(row=note_row + 1, column=2).font = Font(name=FA_FONT, size=9, color=NEUTRAL_600)

# عرض ستون‌ها
widths = {2: 7, 3: 24, 4: 14, 5: 14, 6: 12, 7: 20, 8: 8, 9: 20}
for col, w in widths.items():
    ws.column_dimensions[get_column_letter(col)].width = w

# فیلتر و فریز
ws.auto_filter.ref = f"B4:{get_column_letter(last_col)}{last_data_row}"
ws.freeze_panes = "D5"

wb.properties.creator = "Z.ai"
xlsx_path = "/home/z/my-project/download/فهرست-قله‌های-سایت.xlsx"
wb.save(xlsx_path)

print(f"OK: {len(entries)} rows ({n_main} main + {n_sub} sub) → {xlsx_path}")
print(f"OK: {txt_path}")
