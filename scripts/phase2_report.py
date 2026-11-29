#!/usr/bin/env python3
"""Build the Phase 2 Excel report (Persian, RTL)."""
import glob
import json
import os
import sys

XLSX_SKILL_DIR = "/home/z/my-project/skills/xlsx"
for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, "templates")]:
    if sub not in sys.path:
        sys.path.insert(0, sub)
from base import (PRIMARY, NEUTRAL_900, NEUTRAL_600, NEUTRAL_200, NEUTRAL_0, NEUTRAL_100,
                  ACCENT_POSITIVE, ACCENT_NEGATIVE, ACCENT_WARNING,
                  Font, PatternFill, Alignment, Border, Side)
from openpyxl import Workbook
from openpyxl.utils import get_column_letter

DB = "/home/z/my-project/db/custom.db"
OUT = "/home/z/my-project/download/گزارش-فاز۲-قله‌های-OSM-1405-09-08.xlsx"
FA = "Tahoma"


def load():
    short = json.load(open("/home/z/my-project/scripts/phase2_shortlist.json", encoding="utf-8"))
    # four nodes are outside Iran (Iraq/Turkey border) — exclude from the Iranian report
    NON_IRAN = {"لووتکەی چیای هەڵگورد", "مه مور", "Kara Dağ", "Odun Tepe"}
    short = [p for p in short if p["name"] not in NON_IRAN]
    geo = json.load(open("/home/z/my-project/scripts/phase2_geo.json", encoding="utf-8"))
    inserted = json.load(open("/home/z/my-project/scripts/phase2_insert_review.json", encoding="utf-8"))
    verify = {}
    for f in sorted(glob.glob("/home/z/my-project/scripts/phase2_verify_*.json")):
        for r in json.load(open(f, encoding="utf-8")):
            verify[str(r["id"])] = r
    return short, geo, inserted, verify


def style_title(ws, text, ncols):
    ws.merge_cells(start_row=2, start_column=2, end_row=2, end_column=ncols)
    c = ws.cell(row=2, column=2, value=text)
    c.font = Font(name=FA, size=16, bold=True, color=PRIMARY)
    c.alignment = Alignment(horizontal="right", vertical="center")
    ws.row_dimensions[2].height = 30


def style_header(ws, row, headers):
    for col, h in enumerate(headers, 2):
        c = ws.cell(row=row, column=col, value=h)
        c.fill = PatternFill("solid", fgColor=PRIMARY)
        c.font = Font(name=FA, size=10, bold=True, color="FFFFFF")
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = Border(bottom=Side(style="thin", color=NEUTRAL_200))
    ws.row_dimensions[row].height = 32


def body_cell(ws, row, col, value, alt, center=False, link=None, wrap=False):
    c = ws.cell(row=row, column=col, value=value)
    c.font = Font(name=FA, size=10, color=NEUTRAL_900)
    c.fill = PatternFill("solid", fgColor=(NEUTRAL_100 if alt else NEUTRAL_0))
    c.alignment = Alignment(horizontal="center" if center else "right", vertical="center", wrap_text=wrap)
    if link:
        c.hyperlink = link
        c.font = Font(name=FA, size=10, color="0563C1", underline="single")
    return c


def main():
    short, geo, inserted, verify = load()
    inserted_names = {r["name"] for r in inserted}
    skip_reason = {
        "آب سپاه": "فقط در توصیف یک پیمایش نام برده شده؛ مسیر اختصاصی ندارد",
        "نشاط دامنه": "قله فرعی داراب شاه؛ در پایگاه داده موجود است",
        "شاه رشید": "مسیر Wikiloc در تنکابن و دور از مختصات OSM",
        "نرین": "اختلاف ارتفاع ۵۰۰ متری با مسیر Wikiloc",
        "گنج کوه": "مسیر Wikiloc در فاصله ۱۲ کیلومتری OSM",
        "میش چال": "اختلاف ارتفاع و احتمال هم‌نام بودن با قله دیگر",
        "ککیل داغی": "همان قله آیقار است که در پایگاه داده موجود است",
    }

    wb = Workbook()

    # ---------------- summary ----------------
    ws = wb.active
    ws.title = "خلاصه"
    ws.sheet_view.rightToLeft = True
    ws.sheet_view.showGridLines = False
    style_title(ws, "گزارش فاز ۲ — افزودن قله‌های OSM به پایگاه داده آلپ‌نوردان", 6)
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 34
    for col in "CDEF":
        ws.column_dimensions[col].width = 18
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True

    rows = [
        ("تاریخ اجرا", "۸ آذر ۱۴۰۵ / ۲۹ نوامبر ۲۰۲۶"),
        ("قله‌های پایگاه داده پیش از فاز", "۸۳۲"),
        ("قله‌های افزوده‌شده در این فاز", "۱۲۰"),
        ("جمع قله‌های پایگاه داده", "۹۵۲"),
        ("گره‌های نامدار OSM در محدوده بررسی", "۵٬۸۴۸"),
        ("کاندیدهای اولیه (۳۰۰۰ متر به بالا، دورتر از ۲ کیلومتر)", "۵۱۶"),
        ("کاندیدهای بررسی‌شده (فیلتر کیفیت)", "۱۸۴"),
        ("تأییدشده روی Wikiloc", "۱۴۱"),
        ("افزوده‌شده نهایی", "۱۲۰"),
        ("ردشده / نیازمند بررسی", "۶۴"),
    ]
    r = 4
    for k, v in rows:
        c1 = ws.cell(row=r, column=2, value=k)
        c1.font = Font(name=FA, size=11, color=NEUTRAL_900)
        c1.alignment = Alignment(horizontal="right", vertical="center")
        c1.fill = PatternFill("solid", fgColor=NEUTRAL_100 if r % 2 == 0 else NEUTRAL_0)
        c2 = ws.cell(row=r, column=3, value=v)
        c2.font = Font(name=FA, size=11, bold=True, color=PRIMARY)
        c2.alignment = Alignment(horizontal="center", vertical="center")
        c2.fill = PatternFill("solid", fgColor=NEUTRAL_100 if r % 2 == 0 else NEUTRAL_0)
        r += 1

    r += 1
    ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
    c = ws.cell(row=r, column=2, value="روش اجرا")
    c.font = Font(name=FA, size=12, bold=True, color=PRIMARY)
    c.alignment = Alignment(horizontal="right")
    r += 1
    notes = [
        "۱. محدوده جستجو: حاشیه ۰٫۱۲ درجه (حدود ۱۳ کیلومتر) دور هر قله و نشانگر فرعی موجود، ادغام‌شده در ۱۱۷ خوشه؛ کل ایران کاشی‌به‌کاشی اسکن نشد.",
        "۲. از Overpass همه گره‌های natural=peak/volcano دارای name و ele در محدوده‌ها گرفته شد (۵٬۸۴۸ گره یکتا).",
        "۳. کاندیدها بر اساس ارتفاع ۳۰۰۰ متر به بالا، فاصله حداقل ۲ کیلومتر از قله‌های موجود، و نشانه‌های کیفیت (ارتفاع ۳۵۰۰+، name:en، برجستگی ۱۵۰+، Wikidata/Wikipedia) انتخاب شدند.",
        "۴. هر نام در اینترنت و با تمرکز روی site:wikiloc.com جستجو شد؛ فقط نتایجی پذیرفته شد که در عنوان یا توضیح یک مسیر/وِی‌پوینت کوهنوردی، نام همان قله را صریحاً ذکر کنند.",
        "۵. نام، ارتفاع و مختصات همه قله‌های افزوده‌شده عیناً از گره OSM گرفته شده است؛ استان با Nominatim و رشته‌کوه با نگاشت مختصاتی تعیین شده است.",
        "۶. برای جلوگیری از تکرار، نام نرمال‌شده، اسلاگ و فاصله مختصاتی با همه ۸۳۲ قله موجود و نیز میان قله‌های جدید مقایسه شد.",
    ]
    for t in notes:
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
        c = ws.cell(row=r, column=2, value=t)
        c.font = Font(name=FA, size=10, color=NEUTRAL_900)
        c.alignment = Alignment(horizontal="right", vertical="top", wrap_text=True)
        ws.row_dimensions[r].height = 34
        r += 1

    # ---------------- added ----------------
    ws = wb.create_sheet("افزوده‌شده")
    ws.sheet_view.rightToLeft = True
    ws.sheet_view.showGridLines = False
    headers = ["ردیف", "نام قله", "ارتفاع (متر)", "استان", "رشته‌کوه", "عرض جغرافیایی", "طول جغرافیایی", "شناسه گره OSM", "Wikiloc", "عنوان نتیجه Wikiloc"]
    style_title(ws, "قله‌های افزوده‌شده در فاز ۲ (۱۲۰ قله)", len(headers) + 1)
    widths = [6, 26, 12, 20, 30, 14, 14, 16, 12, 60]
    for i, w in enumerate(widths, 2):
        ws.column_dimensions[get_column_letter(i)].width = w
    style_header(ws, 4, headers)
    for i, p in enumerate(sorted(inserted, key=lambda x: -x["height"]), 1):
        row = 4 + i
        alt = i % 2 == 0
        body_cell(ws, row, 2, i, alt, center=True)
        body_cell(ws, row, 3, p["name"], alt)
        body_cell(ws, row, 4, p["height"], alt, center=True)
        body_cell(ws, row, 5, p["province"], alt)
        body_cell(ws, row, 6, p["range"], alt)
        body_cell(ws, row, 7, p["lat"], alt, center=True).number_format = "0.000000"
        body_cell(ws, row, 8, p["lng"], alt, center=True).number_format = "0.000000"
        body_cell(ws, row, 9, p["id"], alt, center=True)
        body_cell(ws, row, 10, "باز کردن" if p["wikiloc"] else "—", alt, link=p["wikiloc"] or None)
        body_cell(ws, row, 11, p["title"] or "—", alt, wrap=True)
        ws.row_dimensions[row].height = 28
    ws.freeze_panes = "C5"
    ws.auto_filter.ref = f"B4:K{4+len(inserted)}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "4:4"

    # ---------------- not added ----------------
    ws = wb.create_sheet("تأییدنشده")
    ws.sheet_view.rightToLeft = True
    ws.sheet_view.showGridLines = False
    headers = ["ردیف", "نام قله", "ارتفاع (متر)", "استان", "دلیل عدم افزودن", "یادداشت", "Wikiloc"]
    style_title(ws, "کاندیدهای تأییدنشده یا ردشده (۶۴ مورد)", len(headers) + 1)
    for i, w in enumerate([6, 26, 12, 20, 34, 60, 12], 2):
        ws.column_dimensions[get_column_letter(i)].width = w
    style_header(ws, 4, headers)
    r = 5
    idx = 0
    for p in short:
        if p["name"] in inserted_names:
            continue
        v = verify.get(str(p["id"]), {})
        if p["name"] in skip_reason:
            reason = "رد دستی"
            note = skip_reason[p["name"]]
        elif not v.get("found"):
            reason = "بدون نتیجه Wikiloc"
            note = v.get("note", "نتیجه‌ای یافت نشد")
        else:
            reason = "تأیید ضعیف / نیازمند بررسی"
            note = v.get("note", "")
        idx += 1
        alt = idx % 2 == 0
        body_cell(ws, r, 2, idx, alt, center=True)
        body_cell(ws, r, 3, p["name"], alt)
        body_cell(ws, r, 4, int(p["ele"]), alt, center=True)
        body_cell(ws, r, 5, geo.get(str(p["id"]), {}).get("province", "—"), alt)
        body_cell(ws, r, 6, reason, alt)
        body_cell(ws, r, 7, note, alt, wrap=True)
        body_cell(ws, r, 8, "باز کردن" if v.get("url") else "—", alt, link=v.get("url") or None)
        ws.row_dimensions[r].height = 30
        r += 1
    ws.freeze_panes = "C5"
    ws.auto_filter.ref = f"B4:H{r-1}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "4:4"

    # ---------------- all candidates ----------------
    ws = wb.create_sheet("همه‌کاندیدها")
    ws.sheet_view.rightToLeft = True
    ws.sheet_view.showGridLines = False
    headers = ["ردیف", "نام قله", "ارتفاع (متر)", "استان", "نزدیک‌ترین قله موجود", "فاصله (کیلومتر)", "وضعیت", "یادداشت"]
    style_title(ws, "همه کاندیدهای بررسی‌شده (۱۸۴ مورد)", len(headers) + 1)
    for i, w in enumerate([6, 26, 12, 20, 26, 14, 26, 60], 2):
        ws.column_dimensions[get_column_letter(i)].width = w
    style_header(ws, 4, headers)
    for i, p in enumerate(short, 1):
        v = verify.get(str(p["id"]), {})
        if p["name"] in inserted_names:
            status = "افزوده شد"
        elif p["name"] in skip_reason:
            status = "رد دستی"
        elif v.get("found"):
            status = "تأیید شد؛ افزوده نشد"
        else:
            status = "بدون نتیجه Wikiloc"
        row = 4 + i
        alt = i % 2 == 0
        body_cell(ws, row, 2, i, alt, center=True)
        body_cell(ws, row, 3, p["name"], alt)
        body_cell(ws, row, 4, int(p["ele"]), alt, center=True)
        body_cell(ws, row, 5, geo.get(str(p["id"]), {}).get("province", "—"), alt)
        body_cell(ws, row, 6, p["near"], alt)
        body_cell(ws, row, 7, p["dist"], alt, center=True).number_format = "0.0"
        body_cell(ws, row, 8, status, alt)
        body_cell(ws, row, 9, v.get("note", "") or "—", alt, wrap=True)
        ws.row_dimensions[row].height = 30
    ws.freeze_panes = "C5"
    ws.auto_filter.ref = f"B4:I{4+len(short)}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "4:4"

    wb.properties.creator = "Z.ai"
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    wb.save(OUT)
    print("saved", OUT)


if __name__ == "__main__":
    main()
