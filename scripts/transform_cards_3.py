#!/usr/bin/env python3
"""Cleanup: ProgramCard docstring (season removed, chip ref) + drop season helpers from fa.ts."""

# ── cards.tsx docstring ──
path = "/home/z/my-project/src/components/site/cards.tsx"
src = open(path, encoding="utf-8").read()

old_doc = (
    "/* ── Program card — عیناً مطابق رفرنس bookmark-program-cards.lovable.app.\n"
    "      تصویر ۱۶:۹ روی باکس خاکستری (placeholder تا لود)، برچسب فصل سفر بالا-چپ و\n"
    "      بج وضعیت بالا-راست، نشان بوکمارک روی لبهٔ پایین عکس (فقط عضو)،\n"
)
new_doc = (
    "/* ── Program card — مطابق رفرنس bookmark-program-cards.lovable.app.\n"
    "      تصویر ۱۶:۹ روی باکس خاکستری (placeholder تا لود)، چیپ وضعیت شیشه‌ای\n"
    "      بالا-راست (الگوی trail-degree-adventure-cards)، نشان بوکمارک روی لبهٔ پایین عکس (فقط عضو)،\n"
)
assert old_doc in src, "docstring anchor not found"
src = src.replace(old_doc, new_doc, 1)
open(path, "w", encoding="utf-8").write(src)
print("cards.tsx docstring updated")

# ── fa.ts: remove seasonOfJalaliMonth + FaSeasonTone ──
path2 = "/home/z/my-project/src/lib/fa.ts"
src2 = open(path2, encoding="utf-8").read()
block = re.search(
    r"/\*\* Season of a Jalali month.*?\n\}\n\n", src2, re.DOTALL
) if (re := __import__("re")) else None
assert block, "season helper block not found in fa.ts"
src2 = src2[: block.start()] + src2[block.end():]
open(path2, "w", encoding="utf-8").write(src2)
print("fa.ts season helpers removed")
