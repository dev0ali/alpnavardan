#!/usr/bin/env python3
"""حذف کامل مکانیزم framed از weather-panel.tsx (با حفظ CRLF).

تغییرات:
1) حذف «framed = false,» از destructuring
2) حذف prop «framed?: boolean;» + کامنت بالای آن
3) <div className={cn("p-5", framed && "p-3 sm:p-4")}> → <div className="p-5">
4) به‌روزرسانی کامنت «محتوای هواشناسی» (حالت کارت‌دار دیگر وجود ندارد)
5) بلوک شرطی framed → کارت واحد (همان نسخه صفحه قله)
"""
import sys

PATH = "src/components/site/weather-panel.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

nl = "\r\n" if "\r\n" in content else "\n"

# 1) destructuring
old1 = nl.join(["  hideOnPrint = false,", "  framed = false,", "}: {"])
new1 = nl.join(["  hideOnPrint = false,", "}: {"])
assert content.count(old1) == 1, f"edit1 anchor not unique/found: {content.count(old1)}"
content = content.replace(old1, new1)

# 2) prop type + doc comment (حذف با ایندکس خط برای اجتناب از متن فارسی)
lines = content.split(nl)
i = next(k for k, l in enumerate(lines) if l.strip() == "framed?: boolean;")
assert lines[i - 1].lstrip().startswith("/**"), "edit2: comment line expected above framed?: boolean;"
assert lines[i - 1].rstrip().endswith("*/"), "edit2: comment line should end with */"
del lines[i - 1 : i + 1]
content = nl.join(lines)

# 3) padding
old3 = '<div className={cn("p-5", framed && "p-3 sm:p-4")}>'
new3 = '<div className="p-5">'
assert content.count(old3) == 1, "edit3 anchor not unique/found"
content = content.replace(old3, new3)

# 4) کامنت «محتوای هواشناسی» — حالت کارت‌دار حذف شده
lines = content.split(nl)
idxs = [k for k, l in enumerate(lines) if "مشترک بین حالت" in l]
assert len(idxs) == 1, f"edit4: expected exactly 1 comment line, got {len(idxs)}"
lines[idxs[0]] = "  /** محتوای هواشناسی */"
content = nl.join(lines)

# 5) بلوک شرطی framed → کارت واحد
lines = content.split(nl)
i = next(k for k, l in enumerate(lines) if l.strip() == "{framed ? (")
j = next(k for k in range(i + 1, len(lines)) if lines[k].rstrip() == "      )}")
replacement = [
    '      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">',
    "        {weatherBody}",
    "      </div>",
]
lines[i : j + 1] = replacement
content = nl.join(lines)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)

# راستی‌آزمایی: دیگر نباید framed در فایل باشد
assert "framed" not in content, "leftover 'framed' found!"
print("OK — all 5 edits applied, no 'framed' left in weather-panel.tsx")
print("line-ending:", "CRLF" if nl == "\r\n" else "LF")
