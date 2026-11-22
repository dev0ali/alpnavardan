#!/usr/bin/env python3
"""
مطالعهٔ فشرده‌سازی thumb=2 (کارت‌های سایت، WebP 580px) و thumb=1 (پنل، 220px).

خروجی: جدول اندازه/کیفیت (SSIM و PSNR نسبت به نسخهٔ اصلی رندرشده در همان ابعاد)
برای تنظیمات فعلی و گزینه‌های کاندید، روی چند تصویر واقعی کتابخانهٔ رسانه.
"""
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path("/home/z/my-project")
MEDIA = ROOT / "public/uploads/media"

# تصاویر نمونهٔ واقعی (تنوع: صخره‌ای، برفی، اردوگاه، نقشه، گروه، طلوع)
SAMPLES = [
    MEDIA / "2026-11/alamkuh-wall.jpg",
    MEDIA / "2026-11/alpine-camp-tents.jpg",
    MEDIA / "2026-11/azadkuh-pyramid.jpg",
    MEDIA / "2026-11/gps-trail-map.jpg",   # نقشه — حساس به کیفیت
    MEDIA / "2026-11/mountain-training-team.jpg",  # چهره/گروه
    MEDIA / "2026-11/damavand-sunrise.jpg",  # آسمان گرادیانی — مستعد banding
    MEDIA / "2026-10/hero-damavand.jpg",
    MEDIA / "2026-11/sabalan-crater.jpg",
]

# تنظیمات کاندید thumb=2 (580px WebP)
CANDIDATES_T2 = [
    ("now q90/ef4 (فعلی)", {"quality": 90, "effort": 4}),
    ("q82/ef5", {"quality": 82, "effort": 5}),
    ("q78/ef6", {"quality": 78, "effort": 6}),
    ("q75/ef6", {"quality": 75, "effort": 6}),
    ("q72/ef6", {"quality": 72, "effort": 6}),
]

# تنظیمات کاندید thumb=1 (220px)
CANDIDATES_T1 = [
    ("now q70/ef4 (فعلی)", {"quality": 70, "effort": 4}),
    ("q60/ef5", {"quality": 60, "effort": 5}),
    ("q55/ef5", {"quality": 55, "effort": 5}),
]

NODE_ENCODE = """
const sharp = require('/home/z/my-project/node_modules/sharp');
(async () => {
  const [inp, out, dim, optsJson] = process.argv.slice(2);
  const opts = JSON.parse(optsJson);
  await sharp(inp).rotate()
    .resize({ width: +dim, height: +dim, fit: 'inside', withoutEnlargement: true })
    .webp({ smartSubsample: true, ...opts }).toFile(out);
})().catch(e => { console.error(e); process.exit(1); });
"""


def encode(inp: Path, out: Path, dim: int, opts: dict):
    script = ROOT / "scripts/_encode_one.js"
    script.write_text(NODE_ENCODE)
    subprocess.run(
        ["node", str(script), str(inp), str(out), str(dim), json.dumps(opts)],
        check=True, capture_output=True,
    )


def metrics(ref_path: Path, test_path: Path):
    """SSIM و PSNR بین دو تصویر (کانال‌های خاکستری و رنگی)."""
    ref = cv2.imread(str(ref_path), cv2.IMREAD_COLOR)
    test = cv2.imread(str(test_path), cv2.IMREAD_COLOR)
    if ref is None or test is None:
        return None
    if ref.shape != test.shape:
        test = cv2.resize(test, (ref.shape[1], ref.shape[0]), interpolation=cv2.INTER_AREA)
    ref_f, test_f = ref.astype(np.float64), test.astype(np.float64)
    mse = np.mean((ref_f - test_f) ** 2)
    psnr = float("inf") if mse == 0 else 10 * np.log10(255.0 ** 2 / mse)
    # SSIM رنگی (میانگین ۳ کانال) — مثل تجربهٔ چشمی
    ssims = []
    for i in range(3):
        c1, c2 = ref[:, :, i], test[:, :, i]
        s, _ = cv2.quality.QualitySSIM_compute(c1, c2) if hasattr(cv2, "quality") else (None, None)
        if s is None:
            from skimage.metrics import structural_similarity
            s = structural_similarity(c1, c2)
        ssims.append(s)
    return psnr, float(np.mean(ssims))


def main():
    tmp = Path("/tmp/thumb-study")
    tmp.mkdir(parents=True, exist_ok=True)

    # مرجع بی‌افت: همان ابعاد 580 بدون فشرده‌سازی مضر (PNG)
    print("=" * 100)
    print("مطالعهٔ thumb=2 — کارت‌های عمومی سایت (580px WebP)")
    print("=" * 100)
    ref_paths = []
    for i, s in enumerate(SAMPLES):
        if not s.exists():
            print(f"!! نمونه غایب: {s}")
            continue
        ref = tmp / f"ref2_{i}.png"
        encode(s, ref, 580, {})  # png بدون quality → نیاز به پسوند؛ encode webp می‌سازد
        # encode بالا webp می‌سازد؛ برای مرجع واقعی از lossless استفاده می‌کنیم
        ref = tmp / f"ref2_{i}.webp"
        subprocess.run(
            ["node", str(ROOT / "scripts/_encode_one.js"), str(s), str(ref), "580",
             json.dumps({"lossless": True, "effort": 4})],
            check=True, capture_output=True,
        )
        ref_paths.append((s, ref))

    header = f"{'sample':<28}"
    for name, _ in CANDIDATES_T2:
        header += f" | {name:>18}"
    print(header)

    totals = {name: 0 for name, _ in CANDIDATES_T2}
    orig_total = 0
    worst = {name: (99.0, 99.0) for name, _ in CANDIDATES_T2}  # (psnr, ssim) بدترین حالت
    for s, ref in ref_paths:
        row = f"{s.name:<28}"
        orig_total += s.stat().st_size
        for name, opts in CANDIDATES_T2:
            out = tmp / f"t2_{s.stem}_{name.split()[0].replace('/', '_')}.webp"
            encode(s, out, 580, opts)
            kb = out.stat().st_size / 1024
            totals[name] += out.stat().st_size
            m = metrics(ref, out)
            if m:
                worst[name] = (min(worst[name][0], m[0]), min(worst[name][1], m[1]))
                row += f" | {kb:6.1f}KB {m[1]:.4f}"
            else:
                row += f" | {kb:6.1f}KB   err"
        print(row)

    print("-" * 100)
    print(f"{'مجموع (نسبت به فایل‌های اصلی)':<28}", end="")
    base = totals[CANDIDATES_T2[0][0]]
    for name, _ in CANDIDATES_T2:
        pct = 100 * (1 - totals[name] / base)
        print(f" | Σ{totals[name]/1024:6.0f}KB -{pct:4.1f}%", end="")
    print()
    print(f"{'بدترین PSNR / SSIM در کل نمونه‌ها':<28}", end="")
    for name, _ in CANDIDATES_T2:
        p, sv = worst[name]
        print(f" | {p:5.2f}dB / {sv:.4f}", end="")
    print()
    print(f"\nمجموع اصلی‌ها: {orig_total/1024:.0f}KB")

    # ---------- thumb=1 ----------
    print()
    print("=" * 100)
    print("مطالعهٔ thumb=1 — کتابخانهٔ رسانهٔ پنل ادمین (220px WebP)")
    print("=" * 100)
    print(f"{'sample':<28}")
    t1_totals = {name: 0 for name, _ in CANDIDATES_T1}
    t1_worst = {name: (99.0, 99.0) for name, _ in CANDIDATES_T1}
    for s, _ in ref_paths:
        ref1 = tmp / f"ref1_{s.stem}.webp"
        subprocess.run(
            ["node", str(ROOT / "scripts/_encode_one.js"), str(s), str(ref1), "220",
             json.dumps({"lossless": True, "effort": 4})],
            check=True, capture_output=True,
        )
        row = f"{s.name:<28}"
        for name, opts in CANDIDATES_T1:
            out = tmp / f"t1_{s.stem}_{name.split()[0].replace('/', '_')}.webp"
            encode(s, out, 220, opts)
            kb = out.stat().st_size / 1024
            t1_totals[name] += out.stat().st_size
            m = metrics(ref1, out)
            if m:
                t1_worst[name] = (min(t1_worst[name][0], m[0]), min(t1_worst[name][1], m[1]))
                row += f" | {name.split()[0]}:{kb:5.1f}KB SSIM {m[1]:.4f}"
        print(row)
    print("-" * 100)
    print(f"{'بدترین PSNR / SSIM':<28}", end="")
    for name, _ in CANDIDATES_T1:
        p, sv = t1_worst[name]
        print(f" | {name.split()[0]}: {p:5.2f}dB / {sv:.4f}", end="")
    print()
    base1 = t1_totals[CANDIDATES_T1[0][0]]
    print(f"{'مجموع':<28}", end="")
    for name, _ in CANDIDATES_T1:
        pct = 100 * (1 - t1_totals[name] / base1)
        print(f" | {name.split()[0]}: Σ{t1_totals[name]/1024:5.0f}KB -{pct:4.1f}%", end="")
    print()


if __name__ == "__main__":
    sys.exit(main())
