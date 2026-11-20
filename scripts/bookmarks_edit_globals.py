#!/usr/bin/env python3
"""globals.css با حفظ CRLF — توکن‌های پالت رفرنس کارت بوکمارک + کلاس icon-halo.

رنگ‌ها عیناً از رفرنس bookmark-program-cards.lovable.app تبدیل OKLCH→hex شده‌اند:
  mid/mid-tint (کهربایی «تکمیل ظرفیت»)، info/info-tint (آبی «در حال اجرا»)،
  mark (قرمز بوکمارک فعال — همان warn رفرنس).
"""
PATH = "src/app/globals.css"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"


def must(old, new, desc):
    global content
    if content.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {content.count(old)}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")


# ── ۱) بلوک روشن :root — بعد از bad-tint روشن ──
must(
    NL.join([
        "  --bad: #c0392b;",
        "  --bad-tint: #fbeae8;",
    ]),
    NL.join([
        "  --bad: #c0392b;",
        "  --bad-tint: #fbeae8;",
        "  /* کارت‌های برنامهٔ نسل بوکمارک — پالت رفرنس bookmark-program-cards (عیناً همان رنگ‌ها) */",
        "  --mid: #dd881b;",
        "  --mid-tint: #fff2d8;",
        "  --info: #0079ba;",
        "  --info-tint: #ddf2ff;",
        "  --mark: #dd5230;",
    ]),
    "توکن‌های روشن mid/info/mark",
)

# ── ۲) بلوک تیرهٔ .dark — بعد از bad-tint تیره (بدون دست‌زدن به .dark .cg-admin) ──
must(
    NL.join([
        "  --bad: #c0392b;",
        "  --bad-tint: #33201d;",
    ]),
    NL.join([
        "  --bad: #c0392b;",
        "  --bad-tint: #33201d;",
        "  --mid: #e69a35;",
        "  --mid-tint: #2d2412;",
        "  --info: #4aa8dd;",
        "  --info-tint: #0e2537;",
        "  --mark: #e8663f;",
    ]),
    "توکن‌های تیره mid/info/mark",
)

# ── ۳) نگاشت @theme inline ──
must(
    NL.join([
        "  --color-bad: var(--bad);",
        "  --color-bad-tint: var(--bad-tint);",
    ]),
    NL.join([
        "  --color-bad: var(--bad);",
        "  --color-bad-tint: var(--bad-tint);",
        "  --color-mid: var(--mid);",
        "  --color-mid-tint: var(--mid-tint);",
        "  --color-info: var(--info);",
        "  --color-info-tint: var(--info-tint);",
        "  --color-mark: var(--mark);",
    ]),
    "نگاشت @theme mid/info/mark",
)

# ── ۴) کلاس icon-halo — افکت هالهٔ آیکون بوکمارک (عین رفرنس) ──
must(
    "@theme inline {",
    NL.join([
        "/* هالهٔ آیکون نشان (بوکمارک) روی لبهٔ عکس کارت — همان افکت رفرنس bookmark-program-cards */",
        ".icon-halo {",
        "  filter: drop-shadow(0 2px 4px oklch(25% .03 255 / .5));",
        "}",
        "",
        "@theme inline {",
    ]),
    "کلاس icon-halo",
)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("done")
