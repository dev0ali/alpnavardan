#!/usr/bin/env python3
"""profile.tsx + achievement-watcher.tsx با حفظ CRLF — منبع شمارش علاقه‌مندی از
کوکی (useWishlist) به نشان‌های دیتابیس (useBookmarks) منتقل می‌شود."""
import io

# ── achievement-watcher.tsx ──
PATH = "src/components/site/achievement-watcher.tsx"
with open(PATH, encoding="utf-8", newline="") as f:
    c = f.read()
NL = "\r\n" if "\r\n" in c else "\n"

def must(c, old, new, desc):
    if c.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {c.count(old)}")
    return c.replace(old, new)

c = must(c, 'import { useWishlist } from "@/lib/wishlist";', 'import { useBookmarks } from "@/lib/bookmarks";', "import watcher")
c = must(c, "  const wishlistSlugs = useWishlist((s) => s.slugs);", "  const wishlistSlugs = useBookmarks((s) => s.slugs);", "selector watcher")
with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(c)
print("  ok: achievement-watcher.tsx")

# ── profile.tsx ──
PATH = "src/components/views/profile.tsx"
with open(PATH, encoding="utf-8", newline="") as f:
    c = f.read()
c = must(c, 'import { useWishlist } from "@/lib/wishlist";', 'import { useBookmarks } from "@/lib/bookmarks";', "import profile")
c = must(c, "  const wishlistCount = useWishlist((s) => s.slugs).length;", "  const wishlistCount = useBookmarks((s) => s.slugs).length;", "selector profile")
with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(c)
print("  ok: profile.tsx")
print("done")
