# -*- coding: utf-8 -*-
"""کوچک‌تر و یکدست‌کردن فونت‌های هیروی صفحات داخلی.

view-helpers.tsx (PageHero — کامپوننت مشترک هیرو همهٔ صفحات داخلی):
  - عنوان h1: text-5xl md:text-6xl (48/60px) → text-[28px] md:text-[40px]
  - زیرعنوان: text-lg (18px) → text-[15px] md:text-base ، mt-4 → mt-2.5
  - ردیف متا: text-sm → text-[13px] ، mt-5 → mt-4 ، gap-2.5 → gap-2
  - بج eyebrow: text-sm px-4 py-1.5 → text-xs px-3 py-1 ، آیکون size-4 → size-3.5
    (هم‌اندازه با بج دسته و وضعیت که از قبل text-xs اند)

program-detail.tsx (قرص‌های متای هیروی صفحهٔ برنامه):
  - HERO_META_PILL: px-3.5 py-2 → px-3 py-1.5
  - آیکون‌های قرص متا: size-4 → size-3.5
  - شمارش معکوس درون‌خطی: px-3.5 py-2 text-sm → px-3 py-1.5 text-[13px]
"""
import re

def load(p):
    with open(p, encoding="utf-8") as f:
        return f.read()

def save(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)

# ── view-helpers.tsx ──
P1 = "src/components/views/view-helpers.tsx"
s = load(P1)
lines = s.split("\n")

def find(pred, start=0):
    for i in range(start, len(lines)):
        if pred(lines[i]):
            return i
    raise SystemExit("anchor not found: view-helpers")

# 1) بج eyebrow — سه خط پیاپی: span کلاس، آیکون، متن
i_eyebrow = find(lambda l: "bg-white/15 px-4 py-1.5" in l)
assert "text-sm font-medium" in lines[i_eyebrow]
lines[i_eyebrow] = lines[i_eyebrow].replace(
    "px-4 py-1.5 text-sm font-medium", "px-3 py-1 text-xs font-medium"
)
assert "size-4" in lines[i_eyebrow + 1]
lines[i_eyebrow + 1] = lines[i_eyebrow + 1].replace("size-4", "size-3.5")

# 2) عنوان h1
i_h1 = find(lambda l: "text-5xl font-black" in l, i_eyebrow)
assert "md:text-6xl" in lines[i_h1]
lines[i_h1] = (
    lines[i_h1]
    .replace("text-5xl", "text-[28px]")
    .replace("md:text-6xl", "md:text-[40px]")
)

# 3) زیرعنوان + ردیف متا
i_sub = find(lambda l: "max-w-md text-lg leading-relaxed" in l, i_h1)
lines[i_sub] = (
    lines[i_sub]
    .replace("mt-4 max-w-md text-lg", "mt-2.5 max-w-md text-[15px]")
    .replace('text-white/90">', 'text-white/90 md:text-base">')
)
i_meta = find(lambda l: "mt-5 flex flex-wrap items-center gap-2.5 text-sm" in l, i_sub)
lines[i_meta] = lines[i_meta].replace(
    "mt-5 flex flex-wrap items-center gap-2.5 text-sm",
    "mt-4 flex flex-wrap items-center gap-2 text-[13px]",
)

save(P1, "\n".join(lines))
print("view-helpers.tsx ✓")
for n, l in enumerate(lines[i_eyebrow : i_meta + 1], start=i_eyebrow + 1):
    print(f"{n:4d}| {l.strip()[:100]}")

# ── program-detail.tsx ──
P2 = "src/components/views/program-detail.tsx"
s2 = load(P2)
l2 = s2.split("\n")

def find2(pred, start=0):
    for i in range(start, len(l2)):
        if pred(l2[i]):
            return i
    raise SystemExit(f"anchor not found: program-detail after {start}")

changed = 0
# HERO_META_PILL ثابت
i_pill = find2(lambda l: "HERO_META_PILL =" in l)
l2[i_pill] = l2[i_pill].replace("px-3.5 py-2", "px-3 py-1.5")
changed += 1

# آیکون‌های داخل قرص‌های متا (فقط در بلاک meta= با HERO_META_PILL)
i_ret = find2(lambda l: "return (" in l)
i_body = find2(lambda l: "<PageHero" in l, i_ret)
i_meta_end = find2(lambda l: "meta}" in l and "/>" in l, i_body)
for i in range(i_body, i_meta_end):
    if "HERO_META_PILL" in l2[i] and "size-4" in l2[i + 1]:
        l2[i + 1] = l2[i + 1].replace("size-4", "size-3.5")
        changed += 1

# شمارش معکوس درون‌خطی
for i in range(i_body, i_meta_end):
    if "variant=\"inline\"" in l2[i]:
        j = i
        while "className" not in l2[j]:
            j += 1
        l2[j] = (
            l2[j]
            .replace("px-3.5 py-2", "px-3 py-1.5")
            .replace("text-sm", "text-[13px]")
        )
        changed += 1
        break

save(P2, "\n".join(l2))
print(f"program-detail.tsx ✓ ({changed} تغییر)")
