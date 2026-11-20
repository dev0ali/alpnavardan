#!/usr/bin/env python3
"""ویرایش prisma/schema.prisma با حفظ CRLF — کارت‌های برنامهٔ نسل بوکمارک.

افزودن مدل MemberBookmark (نشان برنامه برای هر عضو، ذخیره در دیتابیس) —
جایگزین علاقه‌مندی کوکی‌محور قدیمی (hk-wishlist) که کامل حذف می‌شود.
"""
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


# ── MemberBookmark — بعد از ProgramNotifyRequest ──
must(
    NL.join([
        "  @@unique([programSlug, memberId])",
        "  @@index([programSlug, kind, notifiedAt])",
        "  @@index([memberId])",
        "}",
        "",
    ]),
    NL.join([
        "  @@unique([programSlug, memberId])",
        "  @@index([programSlug, kind, notifiedAt])",
        "  @@index([memberId])",
        "}",
        "",
        "/** نشان (بوکمارک) برنامه برای هر عضو — جایگزین علاقه‌مندی کوکی‌محور قدیمی؛",
        "    فقط اعضای واردشده می‌توانند برنامه را نشان کنند و فهرست در دیتابیس می‌ماند. */",
        "model MemberBookmark {",
        "  id          String   @id @default(cuid())",
        "  memberId    String",
        "  programSlug String",
        "  createdAt   DateTime @default(now())",
        "",
        "  @@unique([memberId, programSlug])",
        "  @@index([memberId])",
        "}",
        "",
    ]),
    "MemberBookmark model",
)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("done")
