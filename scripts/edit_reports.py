# -*- coding: utf-8 -*-
"""حذف ۴ خانهٔ آمار از باکس زیر هیروی صفحه گزارش سفرها — هم‌الگو با صفحهٔ برنامه‌ها.

ویرایش‌ها (src/components/views/reports.tsx) بر اساس شمارهٔ خط:
  8-9   → کامنت توضیح: حذف اشاره به «چهار خانهٔ آمار»
  20    → حذف import lucide بی‌استفاده (BookOpen, Leaf, Mountain, Users)
  53-62 → حذف interface ReportStats
  67    → حذف فیلد stats از Payload
  85    → حذف متغیر stats
  160-168 → حذف prop stats از UnderHeroBox + هم‌ترازی lift با صفحهٔ برنامه‌ها
"""
import re

PATH = "src/components/views/reports.tsx"
with open(PATH, encoding="utf-8") as f:
    lines = f.read().split("\n")

def show(lo, hi):
    for i in range(lo - 1, min(hi, len(lines))):
        print(f"{i + 1:4d}| {lines[i]}")

# نقاط لنگر را با جست‌وجوی سبک پیدا می‌کنیم (مقاوم به تغییر شمارهٔ خط)
def find(pred, start=0):
    for i in range(start, len(lines)):
        if pred(lines[i]):
            return i
    raise SystemExit(f"anchor not found after line {start + 1}")

# ── کامنت: دو خطِ اشاره به چهار خانهٔ آمار ──
i2 = find(lambda l: "باکس یکپارچهٔ زیر هیرو (under-hero)" in l)
# خط بعدی شامل «دسته + نوار جست‌وجو و فیلتر» است → هر دو را با یک خط جایگزین می‌کنیم
assert "چهار خانهٔ آمار" in lines[i2] and "فیلتر" in lines[i2 + 1]
lines[i2:i2 + 2] = [
    " *  2) باکس یکپارچهٔ زیر هیرو (under-hero): ردیف تب‌های دسته + نوار جست‌وجو",
    " *     و فیلتر — بدون خانه‌های آمار، هم‌الگو با باکس زیر هیروی «برنامه‌ها»؛",
]

# ── import lucide ──
i_lucide = find(lambda l: "lucide-react" in l)
assert "BookOpen" in lines[i_lucide]
del lines[i_lucide]

# ── interface ReportStats (از سرآغاز تا بستن آکولاد) ──
i_stats = find(lambda l: "interface ReportStats" in l)
j = i_stats
while not lines[j].startswith("}"):
    j += 1
del lines[i_stats : j + 1]

# ── فیلد stats در Payload ──
i_payload = find(lambda l: l.strip() == "stats?: ReportStats;")
del lines[i_payload]

# ── متغیر stats ──
i_var = find(lambda l: l.strip() == 'const stats = data?.stats;')
del lines[i_var]

# ── prop stats در UnderHeroBox ──
i_box = find(lambda l: "<UnderHeroBox" in l)
assert "liftClassName" in lines[i_box + 1]
assert lines[i_box + 2].strip().startswith("stats={[")
k = i_box + 2
while not lines[k].strip().startswith("]}"):
    k += 1
# جایگزینی: lift هم‌تراز با صفحهٔ برنامه‌ها (-mt-10 md:-mt-12)
lines[i_box + 1] = '        liftClassName="-mt-10 md:-mt-12"'
# کامنت بالای باکس را هم به‌روز می‌کنیم
i_cmt = i_box - 1
if "باکس یکپارچهٔ زیر هیرو" in lines[i_cmt]:
    lines[i_cmt] = "      {/* ── باکس یکپارچهٔ زیر هیرو: تب دسته + جستجو و فیلتر (بدون آمار — الگوی صفحهٔ برنامه‌ها) ── */}"
del lines[i_box + 2 : k + 1]

with open(PATH, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))

print("\n── after edit ──")
with open(PATH, encoding="utf-8") as f:
    new = f.read().split("\n")
for pat in ("UnderHeroBox", "lucide-react", "ReportStats", "stats"):
    hits = [f"{n + 1}: {l.strip()[:80]}" for n, l in enumerate(new) if pat in l]
    print(f"{pat!r}: {hits if hits else '—'}")
