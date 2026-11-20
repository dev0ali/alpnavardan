#!/usr/bin/env python3
"""header.tsx با حفظ CRLF — قلب علاقه‌مندی → آیکون بوکمارک + شمارنده از دیتابیس.

خواستهٔ ۳: علامت علاقه‌مندی (قلب) در منوی سایت به علامت بوکمارک تغییر کند.
خواستهٔ ۴: منبع شمارنده دیتابیس است (useBookmarks) نه کوکی (useWishlist).
"""
PATH = "src/components/site/header.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"


def must(old, new, desc):
    global content
    if content.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {content.count(old)}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")


# ── ۱) import: Heart→Bookmark، useWishlist→useBookmarks ──
must(
    'import { Menu, ChevronDown, ChevronLeft, UserRound, LogOut, Mountain, LogIn, Heart, Search, SunMoon, ShieldCheck, Bell } from "lucide-react";',
    'import { Menu, ChevronDown, ChevronLeft, UserRound, LogOut, Mountain, LogIn, Bookmark, Search, SunMoon, ShieldCheck, Bell } from "lucide-react";',
    "import آیکون‌ها (Heart→Bookmark)",
)

must(
    'import { useWishlist } from "@/lib/wishlist";',
    'import { useBookmarks } from "@/lib/bookmarks";',
    "import استور نشان‌ها",
)

# ── ۲) شمارنده — از دیتابیس عضو ──
must(
    "  const wishCount = useWishlist((s) => s.slugs.length);",
    "  const wishCount = useBookmarks((s) => s.slugs.length);",
    "شمارندهٔ نشان‌ها از دیتابیس",
)

# ── ۳) دکمهٔ دسکتاپ — آیکون بوکمارک (پر + قرمز هنگام داشتن نشان) ──
must(
    NL.join([
        '                <Heart className={cn("size-4.5", wishCount > 0 && "fill-bad text-bad")} />',
        "                {wishCount > 0 && (",
        '                  <span className="absolute -top-1 -left-1 min-w-4.5 h-4.5 px-1 rounded-full bg-bad text-white text-[10px] font-bold grid place-items-center shadow-card">',
        "                    {toFa(wishCount)}",
        "                  </span>",
        "                )}",
    ]),
    NL.join([
        '                <Bookmark className={cn("size-4.5", wishCount > 0 && "fill-mark text-mark")} />',
        "                {wishCount > 0 && (",
        '                  <span className="absolute -top-1 -left-1 min-w-4.5 h-4.5 px-1 rounded-full bg-bad text-white text-[10px] font-bold grid place-items-center shadow-card">',
        "                    {toFa(wishCount)}",
        "                  </span>",
        "                )}",
    ]),
    "آیکون بوکمارک دسکتاپ",
)

# ── ۴) ردیف منوی موبایل — آیکون بوکمارک ──
must(
    '                    <Heart className="size-4 text-bad" />',
    '                    <Bookmark className="size-4 text-mark" />',
    "آیکون بوکمارک موبایل",
)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("done")
