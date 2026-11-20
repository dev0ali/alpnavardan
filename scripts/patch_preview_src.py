#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""وصلهٔ همهٔ <img src>های پنل ادمین به previewSrc() — سازگار با CRLF/LF.
هر جایگزینی باید دقیقاً به تعداد مورد انتظار رخ دهد؛ وگرنه کل اسکریپت abort می‌شود."""
import io, sys

ROOT = "/home/z/my-project/"
IMPORT = 'import { previewSrc } from "@/lib/media-preview";'

# (فایل, [(قدیم, جدید, تعداد انتظار), ...])
PATCHES = [
    ("src/components/views/admin/sections/media.tsx", [
        ("src={item.url}", "src={previewSrc(item.url)}", 2),
        ("src={m.url}", "src={previewSrc(m.url)}", 1),
        ("src={thumbs[0]}", "src={previewSrc(thumbs[0])}", 1),
        ('<img key={u} src={u} ', '<img key={u} src={previewSrc(u)} ', 2),
    ]),
    ("src/components/admin/media-picker.tsx", [
        ("src={it.url}", "src={previewSrc(it.url)}", 1),
    ]),
    ("src/components/admin/seo-tab.tsx", [
        ("src={image}", "src={previewSrc(image)}", 1),
        ("src={ogImage}", "src={previewSrc(ogImage)}", 1),
    ]),
    ("src/components/views/admin/sections/page-heroes.tsx", [
        ("src={image}", "src={previewSrc(image)}", 1),
    ]),
    ("src/components/views/admin/sections/notifications.tsx", [
        ("src={m.avatar}", "src={previewSrc(m.avatar)}", 2),
    ]),
    ("src/components/views/admin/sections/settings.tsx", [
        ("src={src}", "src={previewSrc(src)}", 1),
    ]),
    ("src/components/views/admin/sections/peaks.tsx", [
        ("src={f.image}", "src={previewSrc(f.image)}", 1),
        ("src={p.image}", "src={previewSrc(p.image)}", 1),
    ]),
    ("src/components/views/admin/sections/home.tsx", [
        ("src={hero.image}", "src={previewSrc(hero.image)}", 2),
        ("src={sel.avatar}", "src={previewSrc(sel.avatar)}", 1),
        ("src={t.avatar}", "src={previewSrc(t.avatar)}", 1),
        ("src={newsImage}", "src={previewSrc(newsImage)}", 1),
        ("src={m.url}", "src={previewSrc(m.url)}", 1),
    ]),
    ("src/components/views/admin/sections/testimonials.tsx", [
        ("src={f.avatar}", "src={previewSrc(f.avatar)}", 1),
        ("src={t.avatar}", "src={previewSrc(t.avatar)}", 1),
    ]),
    ("src/components/views/admin/sections/programs.tsx", [
        ("src={f.image}", "src={previewSrc(f.image)}", 1),
        ("src={sel.avatar}", "src={previewSrc(sel.avatar)}", 1),
    ]),
    ("src/components/views/admin/sections/users.tsx", [
        ("src={f.avatar}", "src={previewSrc(f.avatar)}", 1),
        ("src={b.programImage}", "src={previewSrc(b.programImage)}", 1),
        ("src={u.avatar}", "src={previewSrc(u.avatar)}", 1),
    ]),
    ("src/components/views/admin/sections/articles.tsx", [
        ("src={f.cover}", "src={previewSrc(f.cover)}", 1),
    ]),
    ("src/components/views/admin/sections/reports.tsx", [
        ("src={url}", "src={previewSrc(url)}", 1),
        ("src={sel.avatar}", "src={previewSrc(sel.avatar)}", 1),
        ("src={f.cover}", "src={previewSrc(f.cover)}", 1),
    ]),
    ("src/components/views/admin/index.tsx", [
        ("src={user.avatar}", "src={previewSrc(user.avatar)}", 1),
    ]),
]

def main():
    total = 0
    for rel, patches in PATCHES:
        p = ROOT + rel
        with io.open(p, encoding="utf-8", newline="") as f:
            s = f.read()
        for old, new, expect in patches:
            n = s.count(old)
            if n != expect:
                print(f"✗ {rel}: «{old}» {n} بار یافت شد (انتظار {expect}) — SKIP کل فایل")
                sys.exit(1)
        # درج import بعد از آخرین خط import
        lines = s.splitlines(keepends=True)
        last_import = max(i for i, ln in enumerate(lines) if ln.startswith("import "))
        eol = "\r\n" if lines[last_import].endswith("\r\n") else "\n"
        lines.insert(last_import + 1, IMPORT + eol)
        s = "".join(lines)
        for old, new, expect in patches:
            s = s.replace(old, new)
            total += expect
        with io.open(p, "w", encoding="utf-8", newline="") as f:
            f.write(s)
        print(f"✓ {rel} ({sum(x[2] for x in patches)} جایگزینی)")
    print(f"\nمجموع {total} جایگزینی در {len(PATCHES)} فایل")

main()
