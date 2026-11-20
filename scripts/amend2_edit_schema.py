#!/usr/bin/env python3
"""ویرایش prisma/schema.prisma با حفظ CRLF — اصلاحیهٔ سند تغییرات (بندهای ۲ و ۵).

بند ۲: بازیابی مدل Rating (فقط report/article — شاخهٔ program حذف است).
بند ۵: ProgramNotifyRequest → کلید یکتای دوستونی (programSlug, memberId)
       + ستون seenByAdmin.
"""
import sys

PATH = "prisma/schema.prisma"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"


def must(old, new, desc):
    global content
    if content.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {content.count(old)}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")


# ── بند ۲: بازیابی مدل Rating (جای اصلی‌اش: بعد از Peak، قبل از Article) ──
must(
    NL.join([
        "  simorgh       Boolean @default(false)",
        "}",
        "",
        "model Article {",
    ]),
    NL.join([
        "  simorgh       Boolean @default(false)",
        "}",
        "",
        "/**",
        ' * امتیاز کاربران لاگین‌شده به گزارش‌ها و مقالات.',
        ' * شاخهٔ program حذف شده است (سند تغییرات ۱۴۰۵/۰۸/۲۶) — امتیاز برنامه از',
        ' * سایت برداشته شد؛ این جدول فقط برای kind="report" و "article" است.',
        " */",
        "model Rating {",
        '  id        String   @id @default(cuid())',
        "  kind      String",
        "  slug      String",
        "  userName  String",
        "  value     Int",
        "  createdAt DateTime @default(now())",
        "",
        "  @@unique([kind, slug, userName])",
        "}",
        "",
        "model Article {",
    ]),
    "بند ۲: بازیابی مدل Rating",
)

# ── بند ۵: کلید یکتا دوستونی + seenByAdmin ──
must(
    NL.join([
        "  /** توضیح اختیاری کاربر */",
        '  note        String    @default("")',
        "  createdAt   DateTime  @default(now())",
    ]),
    NL.join([
        "  /** توضیح اختیاری کاربر */",
        '  note        String    @default("")',
        "  /** ادمین درخواست را دیده است (پرچم پنل) */",
        "  seenByAdmin Boolean   @default(false)",
        "  createdAt   DateTime  @default(now())",
    ]),
    "بند ۵: افزودن seenByAdmin",
)

must(
    "  @@unique([programSlug, memberId, kind])",
    "  @@unique([programSlug, memberId])",
    "بند ۵: کلید یکتا دوستونی",
)

# توضیح مدل هم به الگوی upsert دوستونی به‌روز شود
must(
    NL.join([
        " * یک کاربر برای هر برنامه از هر kind حداکثر یک ردیف دارد (کلید سه‌ستونی). */",
    ]),
    NL.join([
        " * هر کاربر برای هر برنامه فقط یک ردیف دارد (کلید یکتای دوستونی) — درخواست",
        " * تازه، ردیف قبلی را با upsert بازنویسی می‌کند (notifiedAt=null, createdAt=now). */",
    ]),
    "بند ۵: به‌روزرسانی کامنت مدل",
)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("DONE: schema.prisma")
