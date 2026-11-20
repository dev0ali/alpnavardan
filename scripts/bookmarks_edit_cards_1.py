#!/usr/bin/env python3
"""cards.tsx با حفظ CRLF — بازنویسی کامل ProgramCard + BookmarkButton عیناً مطابق
رفرنس bookmark-program-cards.lovable.app:

  ۱) تیتر یک‌سطری text-[15px] با line-clamp-1
  ۲) باکس خاکستری bg-muted پشت عکس قبل از لود (همان نمونهٔ رفرنس)
  ۳) حذف کامل قلب علاقه‌مندی روی عکس
  ۴) دکمهٔ بوکمارک روی لبهٔ پایین عکس (نصف روی عکس/نصف روی بدنه) — فقط برای
     اعضای واردشده، ذخیره در دیتابیس (memberBookmark)، بدون کوکی
  ۵) دکمهٔ CTA متن و استایل وضعیتی (توپر آبی / خط‌دار ثانویه)
  ۶) قیمت فقط برای «در حال ثبت‌نام» و «تکمیل ظرفیت»؛ سایر وضعیت‌ها متن وضعیت
  ۷) کارت یک‌دست: خلاصه حداکثر ۲ سطر با مینیمم‌ارتفاع ۲ سطر (سطر خالی جای خودش را نگه می‌دارد)
  ۸) هاور/کلیک بوکمارک قرمز (mark) با هالهٔ icon-halo — عین نمونه

همچنین: تصویر لغوشده/پایان‌یافته grayscale-[60%] opacity-90 مثل رفرنس؛
WishlistButton و useWishlist حذف کامل می‌شوند (کوکی hk-wistory دیگر استفاده نمی‌شود).
"""
PATH = "src/components/site/cards.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"


def must(old, new, desc):
    global content
    if content.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {content.count(old)}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")


# ── ۱) importها: حذف Heart/useWishlist، افزودن Bookmark/useBookmarks ──
must(
    'import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Heart, Flower2, Sun, Wind, Snowflake, Pin, Leaf, Star, Route, Map, type LucideIcon } from "lucide-react";',
    'import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Bookmark, Flower2, Sun, Wind, Snowflake, Pin, Leaf, Star, Route, Map, type LucideIcon } from "lucide-react";',
    "import آیکون‌ها (Heart→Bookmark)",
)

must(
    'import { useWishlist } from "@/lib/wishlist";',
    'import { useBookmarks } from "@/lib/bookmarks";',
    "import استور نشان‌ها",
)

# ── ۲) حذف WishlistButton قدیمی (قلب روی عکس) + جایگزینی با BookmarkButton جدید ──
old_wishlist = NL.join([
    "/* ── Wishlist heart toggle (over the image, bottom-left) ──",
    "      وقتی «آیکون علاقه‌مندی‌ها» از پنل خاموش شود، نشان قلب روی همهٔ کارت‌های سایت",
    "      هم مخفی می‌شود (خواستهٔ کاربر) — کلید تنظیم: menuSideButtons.favorites */",
    "export function WishlistButton({ slug, className }: { slug: string; className?: string }) {",
    "  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست",
    "  const settings = useSettings();",
    "  const { slugs, toggle } = useWishlist();",
    "  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;",
    "  const active = slugs.includes(slug);",
    "  return (",
    "    <button",
    "      onClick={(e) => {",
    "        e.preventDefault();",
    "        e.stopPropagation();",
    "        toggle(slug);",
    "      }}",
    '      aria-label={active ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}',
    "      aria-pressed={active}",
    "      className={cn(",
    '        "absolute bottom-2.5 left-2.5 z-10 size-9 rounded-full grid place-items-center backdrop-blur transition-all",',
    "        active",
    '          ? "bg-bad text-white shadow-card-hover"',
    '          : "bg-white/85 text-[#1a1a1a]/70 hover:bg-white hover:text-bad shadow-card", // fixed ink — plate stays white in dark mode',
    "        className",
    "      )}",
    "    >",
    '      <Heart className={cn("size-4.5", active && "fill-white")} />',
    "    </button>",
    "  );",
    "}",
    "",
])
new_bookmark_btn = NL.join([
    "/* ── دکمهٔ نشان (بوکمارک) روی لبهٔ پایین عکس کارت — عیناً از رفرنس",
    "      bookmark-program-cards: نصف دایره روی عکس، نصف روی بدنهٔ کارت؛ دو لایه",
    "      آیکون (خط ضخیم به رنگ کارت + آیکون پر با رنگ جاری) و هالهٔ icon-halo.",
    "      فقط برای اعضای واردشده (خواستهٔ کاربر) — ذخیره در دیتابیس per-member.",
    "      وقتی «آیکون علاقه‌مندی‌ها» از پنل خاموش شود، نشان روی کارت‌ها هم مخفی",
    "      می‌شود — کلید تنظیم: menuSideButtons.favorites */",
    "export function BookmarkButton({ slug, className }: { slug: string; className?: string }) {",
    "  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست",
    "  const settings = useSettings();",
    "  const slugs = useBookmarks((s) => s.slugs);",
    "  const pending = useBookmarks((s) => s.pending);",
    "  const toggle = useBookmarks((s) => s.toggle);",
    "  const user = useUi((s) => s.user);",
    "  if (!user) return null; // فقط اعضای واردشده نشان می‌بینند",
    "  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;",
    "  const active = slugs.includes(slug);",
    "  const busy = pending.includes(slug);",
    "  return (",
    "    <button",
    "      type=\"button\"",
    "      onClick={(e) => {",
    "        e.preventDefault();",
    "        e.stopPropagation();",
    "        void toggle(slug);",
    "      }}",
    '      aria-label={active ? "برداشتن نشان برنامه" : "نشان کردن برنامه"}',
    "      aria-pressed={active}",
    "      disabled={busy}",
    "      className={cn(",
    '        "absolute bottom-0 left-2 z-10 grid size-11 translate-y-1/2 place-items-center rounded-full transition-transform duration-200 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 icon-halo",',
    "        active ? \"text-mark\" : \"text-smoke opacity-50 hover:opacity-90\",",
    "        busy && \"cursor-wait\",",
    "        className",
    "      )}",
    "    >",
    '      <span className="relative inline-grid size-8 place-items-center">',
    "        {/* لایهٔ پشت — خط ضخیم به رنگ پس‌زمینهٔ کارت: هالهٔ سفید دور آیکون */}",
    '        <Bookmark className="absolute inset-0 size-full text-card" strokeWidth={4} fill="none" aria-hidden="true" />',
    "        {/* لایهٔ روی — آیکون پر با رنگ جاری (قرمز mark در حالت فعال) */}",
    '        <Bookmark className="relative size-full" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />',
    "      </span>",
    "    </button>",
    "  );",
    "}",
    "",
])
must(old_wishlist, new_bookmark_btn, "BookmarkButton جایگزین WishlistButton")

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("PHASE 1 done")
