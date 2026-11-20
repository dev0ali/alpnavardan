#!/usr/bin/env python3
"""Insert reference-site status-chip + image-top-shade CSS into globals.css after .shadow-float rule."""

path = "/home/z/my-project/src/app/globals.css"
with open(path, encoding="utf-8") as f:
    css = f.read()

assert ".status-chip" not in css, "status-chip CSS already present"
assert ".image-top-shade" not in css, "image-top-shade CSS already present"

anchor = "box-shadow: 0 18px 40px -24px rgba(15, 23, 42, 0.35), 0 4px 12px -8px rgba(15, 23, 42, 0.12);\n  }"
idx = css.find(anchor)
assert idx != -1, "anchor .shadow-float not found"
insert_at = idx + len(anchor)

block = """
  /* ── چیپ وضعیت برنامه روی کارت — الگوبرداری عیناً از رفرنس
       trail-degree-adventure-cards.lovable.app:
       قرص شیشه‌ای تیره با بلور، دایرهٔ آیکون به رنگ وضعیت و پینگِ
       موج‌دار برای وضعیت‌های زنده (ثبت‌نام/اجرا). ── */
  .status-chip {
    --tone: oklch(55% 0.02 255);
    color: oklch(99% 0 0);
    -webkit-backdrop-filter: blur(10px) saturate(1.4);
    backdrop-filter: blur(10px) saturate(1.4);
    background: oklch(18% 0.02 255 / 0.42);
    border: 1px solid oklch(100% 0 0 / 0.22);
    border-radius: 9999px;
    align-items: center;
    gap: 0.4rem;
    height: 1.75rem;
    padding-inline: 0.3rem 0.7rem;
    font-size: 0.72rem;
    font-weight: 700;
    display: inline-flex;
    box-shadow: 0 4px 14px oklch(10% 0.02 255 / 0.25), inset 0 1px oklch(100% 0 0 / 0.18);
  }
  .status-icon {
    background: var(--tone);
    color: oklch(99% 0 0);
    width: 1.25rem;
    height: 1.25rem;
    box-shadow: 0 0 0 2px color-mix(in oklab, var(--tone) 35%, transparent);
    border-radius: 9999px;
    place-items: center;
    display: grid;
    position: relative;
  }
  .status-ping {
    background: var(--tone);
    border-radius: 9999px;
    animation: 1.8s cubic-bezier(0, 0, 0.2, 1) infinite status-ping;
    position: absolute;
    inset: 0;
  }
  @keyframes status-ping {
    75%,
    to {
      opacity: 0;
      transform: scale(1.9);
    }
  }
  /* رنگ دایرهٔ آیکون به ازای هر وضعیت (عین رفرنس) */
  .status-ok {
    --tone: oklch(64% 0.17 155);
  } /* در حال ثبت‌نام — سبز */
  .status-soon {
    --tone: oklch(62% 0.14 240);
  } /* به‌زودی — آبی */
  .status-bad {
    --tone: oklch(60% 0.21 27);
  } /* لغو شده — قرمز */
  .status-done {
    --tone: oklch(58% 0.03 255);
  } /* پایان یافته — خاکستری */
  .status-live {
    --tone: oklch(66% 0.17 55);
  } /* در حال اجرا — نارنجی */
  .status-full {
    --tone: oklch(55% 0.18 300);
  } /* تکمیل ظرفیت — بنفش */
  .status-bad,
  .status-done {
    color: oklch(96% 0 0 / 0.92);
  }
  /* سایهٔ ملایم بالای تصویر کارت برنامه — عین رفرنس؛ جایگزین گرادیانت
     پررنگ قبلی (۶۵٪→۳۰٪) با نسخهٔ کم‌سایهٔ نمونه (۴۵٪→۱۵٪، نصف ارتفاع) */
  .image-top-shade {
    background: linear-gradient(oklch(15% 0.02 255 / 0.45), oklch(15% 0.02 255 / 0.15) 55%, transparent);
  }"""

css = css[:insert_at] + block + css[insert_at:]
with open(path, "w", encoding="utf-8") as f:
    f.write(css)
print("inserted status-chip + image-top-shade CSS after .shadow-float")
