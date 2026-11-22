#!/usr/bin/env python3
"""برگ مقایسهٔ بصری کیفیت thumb=2: قدیم (q90/ef4) در برابر جدید (q80/ef6).

نسخهٔ قدیم از خروجی مطالعه (t2_*_now.webp) و نسخهٔ جدید را با همان
تنظیمات پیاده‌سازی‌شده (sharp q80/effort6/smartSubsample) می‌سازد.
برش‌های ۲x زوم‌شده از پرجزئیات‌ترین نواحی کنار هم می‌نشینند.
"""
import json
import os
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

STUDY = Path("/tmp/thumb-study")
OUT = Path("/home/z/my-project/download/thumb2-quality-comparison.png")
MEDIA = Path("/home/z/my-project/public/uploads/media")

CASES = [
    ("2026-11/alpine-camp-tents.jpg", (150, 40)),
    ("2026-11/mountain-training-team.jpg", (120, 90)),
    ("2026-11/damavand-sunrise.jpg", (140, 30)),
]

CROP_W, CROP_H = 200, 125
ZOOM = 2
LABEL_H = 36
GAP = 8
font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 18)

ENC = """
const sharp = require('/home/z/my-project/node_modules/sharp');
(async () => {
  const [inp, out, optsJson] = process.argv.slice(2);
  await sharp(inp).rotate().resize({width:580,height:580,fit:'inside',withoutEnlargement:true}).webp(JSON.parse(optsJson)).toFile(out);
})().catch(e => { console.error(e); process.exit(1); });
"""


def encode_new(src: Path, out: Path):
    script = Path("/tmp/thumb-study/_enc_new.js")
    script.write_text(ENC)
    subprocess.run(["node", str(script), str(src), str(out),
                    json.dumps({"quality": 80, "effort": 6, "smartSubsample": True})],
                   check=True, capture_output=True)


rows = []
for rel, (cx, cy) in CASES:
    stem = Path(rel).stem
    old_p = STUDY / f"t2_{stem}_now.webp"          # q90/ef4 قدیم
    new_p = STUDY / f"t2_{stem}_NEW.webp"          # q80/ef6 جدید
    if not old_p.exists():
        print("missing old:", old_p)
        continue
    encode_new(MEDIA / rel, new_p)
    old = Image.open(old_p).convert("RGB")
    new = Image.open(new_p).convert("RGB")
    box = (cx, cy, min(cx + CROP_W, old.width), min(cy + CROP_H, old.height))
    size = ((box[2] - box[0]) * ZOOM, (box[3] - box[1]) * ZOOM)
    old_c = old.crop(box).resize(size, Image.LANCZOS)
    new_c = new.crop(box).resize(size, Image.LANCZOS)
    rows.append((stem, old_c, new_c,
                 old_p.stat().st_size / 1024, new_p.stat().st_size / 1024))

W = max(r[1].width for r in rows) * 2 + GAP * 3
H = sum(LABEL_H + r[1].height + GAP for r in rows) + GAP
sheet = Image.new("RGB", (W, H), (244, 246, 249))
draw = ImageDraw.Draw(sheet)
y = GAP
for stem, old_c, new_c, kb_old, kb_new in rows:
    draw.text((GAP + 2, y + 9), f"BEFORE  q90  {kb_old:.1f} KB", font=font, fill=(160, 45, 45))
    draw.text((GAP + old_c.width + GAP + 2, y + 9),
              f"AFTER  q80  {kb_new:.1f} KB  (-{100 - 100 * kb_new / kb_old:.0f}%)",
              font=font, fill=(18, 110, 45))
    y += LABEL_H
    sheet.paste(old_c, (GAP, y))
    sheet.paste(new_c, (GAP + old_c.width + GAP, y))
    draw.rectangle([GAP, y, GAP + old_c.width - 1, y + old_c.height - 1], outline=(200, 60, 60), width=2)
    draw.rectangle([GAP * 2 + old_c.width, y, GAP * 2 + old_c.width + new_c.width - 1, y + new_c.height - 1], outline=(45, 145, 45), width=2)
    y += old_c.height + GAP

sheet.save(OUT, optimize=True)
print("saved:", OUT, sheet.size, "rows:", len(rows))
