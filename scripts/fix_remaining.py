#!/usr/bin/env python3
"""به‌روزرسانی فایل‌های باقی‌مانده:
1. prisma/seed.ts — priceMember/priceGuest → price (مقدار مهمان) + حذف rating/reviewsCount
2. scripts/test-cancel-flow.ts — priceMember/priceGuest → price/isFree
3. src/app/api/peaks/[slug]/route.ts — applyTrackAltitudes → applyPeakAltitudes
"""
import re
import sys

# ── ۱) seed.ts ──
P = "prisma/seed.ts"
with open(P, encoding="utf-8", newline="") as f:
    c = f.read()
NL = "\r\n" if "\r\n" in c else "\n"

# هر جفت priceMember/priceGuest → price (مقدار مهمان، طبق سند)
pairs = re.findall(r"( *)priceMember: (\d+),\n\s*priceGuest: (\d+),", c)
print(f"seed: {len(pairs)} price pairs found")
for indent, pm, pg in pairs:
    old = f"{indent}priceMember: {pm},{NL if False else chr(10)}{indent[:-4] if False else indent}priceGuest: {pg},"
    # ساده‌تر: جایگزینی regex با گروه‌ها
c = re.sub(
    r"(\s*)priceMember: (\d+),\r?\n\s*priceGuest: (\d+),",
    lambda m: f"{m.group(1)}price: {m.group(3)},{m.group(0).endswith(chr(13)+chr(10)) and '' or ''}",
    c,
)
# بازبینی: جایگزینی بالا خط priceMember را با price حفظ می‌کند ولی خط priceGuest را حذف نمی‌کند — اصلاح دستی:
c = re.sub(r"(\s*)priceMember: (\d+),\r?\n\s*priceGuest: (\d+),", r"\1price: \3, // قیمت واحد (مهمان)", c)
# حذف rating/reviewsCount از seed
c = re.sub(r"\s*rating: [\d.]+,\r?\n\s*reviewsCount: \d+,", "", c)
with open(P, "w", encoding="utf-8", newline="") as f:
    f.write(c)
print("seed.ts updated")

# بررسی
with open(P, encoding="utf-8") as f:
    c2 = f.read()
for bad in ["priceMember", "priceGuest", "rating:", "reviewsCount:"]:
    n = c2.count(bad)
    if n:
        print(f"  WARNING seed: {bad!r} still x{n}")

# ── ۲) test-cancel-flow.ts ──
P2 = "scripts/test-cancel-flow.ts"
with open(P2, encoding="utf-8", newline="") as f:
    c = f.read()
n1 = c.count("priceMember: 0, priceGuest: 0")
c = c.replace("priceMember: 0, priceGuest: 0", "price: 0, isFree: false")
with open(P2, "w", encoding="utf-8", newline="") as f:
    f.write(c)
print(f"test-cancel-flow.ts updated ({n1} spots)")

# ── ۳) peaks/[slug]/route.ts ──
P3 = "src/app/api/peaks/[slug]/route.ts"
with open(P3, encoding="utf-8", newline="") as f:
    c = f.read()
old_import = 'import { applyTrackAltitudes } from "@/lib/track-altitude";'
new_import = 'import { applyPeakAltitudes } from "@/lib/peak-altitude";'
assert c.count(old_import) == 1, "import anchor"
c = c.replace(old_import, new_import)
old_use = "programs: await applyTrackAltitudes(programs.map(hydrateProgram)),"
new_use = "programs: await applyPeakAltitudes(programs.map(hydrateProgram)),"
assert c.count(old_use) == 1, "use anchor"
c = c.replace(old_use, new_use)
with open(P3, "w", encoding="utf-8", newline="") as f:
    f.write(c)
print("peaks/[slug]/route.ts updated")
