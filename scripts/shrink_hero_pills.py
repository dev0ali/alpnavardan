# -*- coding: utf-8 -*-
"""کوچک‌سازی قرص‌های متای هیروی صفحهٔ برنامه — پس از اصلاح بلاک‌یابی."""
import re

P2 = "src/components/views/program-detail.tsx"
with open(P2, encoding="utf-8") as f:
    l2 = f.read().split("\n")

# بلاک PageHero: از <PageHero تا خط بسته‌شوندهٔ /> در همان سطح
i_body = next(i for i, l in enumerate(l2) if "<PageHero" in l)
i_end = next(i for i in range(i_body + 1, len(l2)) if l2[i].strip() == "/>")
print(f"PageHero block: lines {i_body + 1}..{i_end + 1}")

changed = 0
for i in range(i_body, i_end + 1):
    before = l2[i]
    # آیکون‌های قرص متا و آیکون زیرعنوان: size-4 → size-3.5
    if "size-4" in l2[i]:
        l2[i] = l2[i].replace("size-4", "size-3.5")
        changed += 1
    # شمارش معکوس درون‌خطی — هم‌اندازهٔ قرص‌های شیشه‌ای
    if "px-3.5 py-2" in l2[i] and "text-sm" in l2[i]:
        l2[i] = l2[i].replace("px-3.5 py-2", "px-3 py-1.5").replace("text-sm", "text-[13px]")
        changed += 1

# ثابت HERO_META_PILL (خارج از بلاک، بعد از return)
i_pill = next(i for i, l in enumerate(l2) if "HERO_META_PILL =" in l)
if "px-3.5 py-2" in l2[i_pill]:
    l2[i_pill] = l2[i_pill].replace("px-3.5 py-2", "px-3 py-1.5")
    changed += 1

with open(P2, "w", encoding="utf-8") as f:
    f.write("\n".join(l2))

print(f"program-detail.tsx ✓ ({changed} تغییر)")
for n in range(i_body, i_end + 1):
    print(f"{n + 1:4d}| {l2[n].strip()[:96]}")
print(f"{i_pill + 1:4d}| {l2[i_pill].strip()[:96]}")
