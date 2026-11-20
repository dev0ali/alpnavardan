#!/usr/bin/env python3
"""
Phase 2 — ProgramCard JSX:
- image shade: old dark gradient (55% height, black/65→30) → reference image-top-shade (h-1/2)
- status badge: old colored pill → reference status-chip (glass pill + icon circle + ping)
- position: right-3 top-3 (12px, exactly like reference)
"""
import re

path = "/home/z/my-project/src/components/site/cards.tsx"
with open(path, encoding="utf-8") as f:
    src = f.read()

def sub_once(pattern, repl, s, flags=0, label=""):
    new, n = re.subn(pattern, repl, s, flags=flags)
    assert n == 1, f"not replaced exactly once ({n}): {label or pattern[:60]}"
    return new

# ── 1. image top shade — replace gradient span with reference class ──
old_shade = re.search(
    r'          \{/\* لایهٔ گرادیانت مشکی از بالا.*?\n(?:.*?\n)*?          />\n',
    src,
)
assert old_shade, "old image shade span not found"
new_shade = (
    "          {/* لایهٔ سایهٔ ملایم بالای عکس — پشت چیپ وضعیت؛ عین رفرنس\n"
    "              trail-degree-adventure-cards (۴۵٪→۱۵٪ روی نصف ارتفاع، کم‌سایه) */}\n"
    "          <span\n"
    "            aria-hidden=\"true\"\n"
    "            className=\"image-top-shade pointer-events-none absolute inset-x-0 top-0 h-1/2\"\n"
    "          />\n"
)
src = src[: old_shade.start()] + new_shade + src[old_shade.end():]

# ── 2. status badge → status-chip (reference) ──
# find the container div: <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
old_badge = re.search(
    r'        <div className="absolute top-2\.5 right-2\.5 flex items-center gap-1\.5">\n(?:.*?\n)*?        </div>\n',
    src,
)
assert old_badge, "old status badge block not found"
badge_text = old_badge.group(0)

# keep the pinned-pin part from the old block
pinned_part = re.search(
    r'          \{program\.pinned \? \(\n(?:.*?\n)*?          \) : null\}\n',
    badge_text,
)
assert pinned_part, "pinned block not found inside badge container"

new_block = (
    "        {/* چیپ وضعیت بالا-راست — الگوبرداری عیناً از رفرنس\n"
    "            trail-degree-adventure-cards: قرص شیشه‌ای تیره با دایرهٔ\n"
    "            آیکون رنگی (+ پینگ برای وضعیت‌های زنده)؛ پینِ برنامهٔ سنجاق‌شده\n"
    "            کنار چیپ می‌ماند */}\n"
    "        <div className=\"absolute right-3 top-3 flex items-center gap-1.5\">\n"
    + pinned_part.group(0) +
    "          <span className={cn(\"status-chip\", chip.tone)}>\n"
    "            <span className=\"status-icon\">\n"
    "              {chip.ping ? <span className=\"status-ping\" aria-hidden=\"true\" /> : null}\n"
    "              <chip.Icon className=\"relative size-3\" strokeWidth={2.75} aria-hidden=\"true\" />\n"
    "            </span>\n"
    "            {program.status}\n"
    "          </span>\n"
    "        </div>\n"
)
src = src[: old_badge.start()] + new_block + src[old_badge.end():]

with open(path, "w", encoding="utf-8") as f:
    f.write(src)
print("phase 2 done: image-top-shade + status-chip JSX")
