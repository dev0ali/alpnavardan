#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
پالایش بوکمارک/علاقه‌مندی‌ها — چهار خواستهٔ کاربر (جلسهٔ ۲۰۲۶-۱۱-۱۸):

 ۱) آیکون بوکمارک روی کارت‌ها برای مهمان‌ها هم نمایش داده شود؛ کلیک مهمان
    به /favorites هدایت می‌شود (آن‌جا دعوت به ورود هست).
 ۲) نشان عددی شمارندهٔ بوکمارک بالای آیکون منو حذف شود (دسکتاپ + کشو).
 ۳) آیکون بوکمارک منو با نشان‌کردن قرمز نشود؛ قرمز (آیکون + دایره) فقط
    در حالت فعال یعنی روی صفحهٔ favorites بماند.
 ۴) بخش پیشنهادی علاقه‌مندی‌ها: عنوان «برنامه‌های پیشنهادی»، فقط وضعیت‌های
    «در حال ثبت‌نام» / «تکمیل ظرفیت» / «به‌زودی» (بدون پایان‌یافته، لغوشده،
    در حال اجرا)، شکل آیتم = کارت افقی «اعزام‌های ماه» زیر تقویم از طریق
    کامپوننت مشترک جدید ProgramRowCard، دو آیتم در هر ردیف.

هر جایگزینی باید دقیقاً یک بار یافت شود؛ در غیر این صورت هیچ فایلی
نوشته نمی‌شود و اسکریپت با کد غیرصفر خارج می‌شود.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def apply(path: str, edits=None, regex_edits=None) -> None:
    p = ROOT / path
    raw = p.read_bytes()
    text = raw.decode("utf-8")
    crlf = "\r\n" in text
    if crlf:
        text = text.replace("\r\n", "\n")

    ok = True
    for old, new in edits or []:
        c = text.count(old)
        if c != 1:
            print(f"FAIL [{path}] x{c}: {old.strip().splitlines()[0][:70]}")
            ok = False
            continue
        text = text.replace(old, new)
        print(f"OK   [{path}]: {old.strip().splitlines()[0][:70]}")

    for pat, repl, cnt in regex_edits or []:
        found = re.findall(pat, text, flags=re.DOTALL)
        if len(found) != cnt:
            print(f"FAIL [{path}] regex x{len(found)} (want {cnt}): {pat[:70]}")
            ok = False
            continue
        text = re.sub(pat, repl, text, flags=re.DOTALL)
        print(f"OK   [{path}] regex: {pat[:70]}")

    if not ok:
        print(f"SKIP  {path} — NOT written")
        sys.exit(1)
    if crlf:
        text = text.replace("\n", "\r\n")
    p.write_bytes(text.encode("utf-8"))
    print(f"SAVED {path} ({'CRLF' if crlf else 'LF'})\n")


# ─────────────────────────── ۱. cards.tsx ───────────────────────────

CARDS_IMPORT_LUCIDE_OLD = '''import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Bookmark, Flower2, Sun, Wind, Snowflake, Pin, Leaf, Star, Route, Map, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";'''
CARDS_IMPORT_LUCIDE_NEW = '''import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Bookmark, Flower2, Sun, Wind, Snowflake, Pin, Leaf, Star, Route, Map, CheckCircle2, Clock, type LucideIcon } from "lucide-react";
import { navigate } from "@/hooks/use-hash-route";
import { isProgramEnded } from "@/lib/status";
import { cn } from "@/lib/utils";'''

CARDS_IMPORT_FA_OLD = 'import { faNumber, faPrice, toFa, isoToJalali, seasonOfJalaliMonth, type FaSeasonTone } from "@/lib/fa";'
CARDS_IMPORT_FA_NEW = 'import { faNumber, faPrice, toFa, isoToJalali, seasonOfJalaliMonth, difficultyColor, faDateParts, faWeekdayDate, type FaSeasonTone } from "@/lib/fa";'

BOOKMARK_BTN_OLD = '''/* ── دکمهٔ نشان (بوکمارک) روی لبهٔ پایین عکس کارت — عیناً از رفرنس
      bookmark-program-cards: نصف دایره روی عکس، نصف روی بدنهٔ کارت؛ دو لایه
      آیکون (خط ضخیم به رنگ کارت + آیکون پر با رنگ جاری) و هالهٔ icon-halo.
      فقط برای اعضای واردشده (خواستهٔ کاربر) — ذخیره در دیتابیس per-member.
      وقتی «آیکون علاقه‌مندی‌ها» از پنل خاموش شود، نشان روی کارت‌ها هم مخفی
      می‌شود — کلید تنظیم: menuSideButtons.favorites */
export function BookmarkButton({ slug, className }: { slug: string; className?: string }) {
  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست
  const settings = useSettings();
  const slugs = useBookmarks((s) => s.slugs);
  const pending = useBookmarks((s) => s.pending);
  const toggle = useBookmarks((s) => s.toggle);
  const user = useUi((s) => s.user);
  if (!user) return null; // فقط اعضای واردشده نشان می‌بینند
  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;
  const active = slugs.includes(slug);
  const busy = pending.includes(slug);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void toggle(slug);
      }}
      aria-label={active ? "برداشتن نشان برنامه" : "نشان کردن برنامه"}
      aria-pressed={active}
      disabled={busy}'''

BOOKMARK_BTN_NEW = '''/* ── دکمهٔ نشان (بوکمارک) روی لبهٔ پایین عکس کارت — عیناً از رفرنس
      bookmark-program-cards: نصف دایره روی عکس، نصف روی بدنهٔ کارت؛ دو لایه
      آیکون (خط ضخیم به رنگ کارت + آیکون پر با رنگ جاری) و هالهٔ icon-halo.
      اعضای واردشده: روشن/خاموش‌کردن نشان با ذخیره در دیتابیس per-member.
      مهمان‌ها هم آیکون را می‌بینند (خواستهٔ کاربر) اما کلیکشان به صفحهٔ
      علاقه‌مندی‌ها می‌رود؛ همان‌جا دعوت به ورود نمایش داده می‌شود.
      وقتی «آیکون علاقه‌مندی‌ها» از پنل خاموش شود، نشان روی کارت‌ها هم مخفی
      می‌شود — کلید تنظیم: menuSideButtons.favorites */
export function BookmarkButton({ slug, className }: { slug: string; className?: string }) {
  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست
  const settings = useSettings();
  const slugs = useBookmarks((s) => s.slugs);
  const pending = useBookmarks((s) => s.pending);
  const toggle = useBookmarks((s) => s.toggle);
  const user = useUi((s) => s.user);
  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;
  const active = !!user && slugs.includes(slug);
  const busy = pending.includes(slug);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        // مهمان — به صفحهٔ علاقه‌مندی‌ها هدایت می‌شود (آن‌جا نیاز به ورود دارد)
        if (!user) {
          navigate("/favorites");
          return;
        }
        void toggle(slug);
      }}
      aria-label={user ? (active ? "برداشتن نشان برنامه" : "نشان کردن برنامه") : "نشان کردن برنامه (نیاز به ورود)"}
      aria-pressed={active}
      title={user ? undefined : "برای نشان کردن برنامه وارد شوید"}
      disabled={busy}'''

ROW_CARD_ANCHOR_OLD = '''/* ── Small horizontal program card for sidebars ── */
export function ProgramMiniCard({ program }: { program: Program }) {'''

ROW_CARD_ANCHOR_NEW = '''/* ── کارت افقی برنامه (کامپوننت مشترک) — همان آیتمِ «اعزام‌های ماه» زیر تقویم:
      نوار رنگی سختی در ابتدای کارت، عکس کنار (باریک در موبایل)، بج تاریخ شمسی
      + چیپ وضعیت با نقطهٔ رنگی (یا نشان «اتمام»)، تیتر دوسطری و ردیف مشخصات
      (دشواری، استان، روزها) با قیمت فقط برای ثبت‌نام/تکمیل ظرفیت.
      تقویم سفرها و «برنامه‌های پیشنهادی» علاقه‌مندی‌ها هر دو از همین استفاده
      می‌کنند تا شکل آیتم‌ها یکسان بماند (خواستهٔ کاربر). ── */

/** وضعیت برنامه → رنگ نقطهٔ چیپ وضعیت (متن چیپ خنثی می‌ماند تا کنتراست کافی باشد). */
const ROW_STATUS_DOT: Record<string, string> = {
  "در حال ثبت‌نام": "bg-ok",
  "تکمیل ظرفیت": "bg-bad",
  "در حال اجرا": "bg-lake",
  "پایان یافته": "bg-smoke",
  "لغو شده": "bg-bad",
};

export function ProgramRowCard({ program: p }: { program: Program }) {
  const past = faDateParts(p.startISO)?.past ?? false;
  const ended = past || isProgramEnded(p) || p.status === "پایان یافته";
  const color = difficultyColor(p.difficulty);
  // برنامه‌های «به‌زودی» ممکن است هنوز تاریخ نداشته باشند — بج تاریخ خالی نماند
  const weekday = faWeekdayDate(p.startISO) || "تاریخ اعلام نشده";
  return (
    <Link
      href={`/programs/${p.slug}`}
      className={cn(
        "group relative flex overflow-hidden rounded-xl border border-line bg-card transition-all duration-200 hover:border-forest/35 hover:shadow-card",
        past && "opacity-70",
      )}
    >
      {/* نوار رنگی سختی در ابتدای کارت */}
      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 z-10 w-[3px]", color.dot)} />

      <div className="relative w-[76px] shrink-0 self-stretch overflow-hidden sm:w-32">
        <Image
          src={p.image || programFallbackImage(p.slug)}
          alt={p.title}
          fill
          className={cn(
            "object-cover transition-transform duration-500 group-hover:scale-105",
            ended && "grayscale",
          )}
          sizes="(min-width: 640px) 128px, 76px"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-l from-transparent to-black/15" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3 sm:p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-forest-tint px-1.5 py-0.5 text-[10.5px] font-bold text-forest-ink">
            <CalendarDays className="size-3 shrink-0" aria-hidden="true" />
            {weekday}
          </span>
          {ended ? (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-ink/[0.06] px-1.5 py-0.5 text-[9.5px] font-bold text-smoke">
              <CheckCircle2 className="size-2.5 shrink-0" aria-hidden="true" />
              اتمام
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1.5 py-0.5 text-[9.5px] font-bold text-ink/70">
              <span className={cn("size-1.5 rounded-full", ROW_STATUS_DOT[p.status] ?? "bg-smoke")} />
              {p.status}
            </span>
          )}
        </div>

        <h3 className="line-clamp-2 text-[13.5px] font-bold leading-snug transition-colors group-hover:text-forest-ink sm:text-[14.5px]">
          {p.title}
        </h3>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <DifficultyBadge difficulty={p.difficulty} className="h-5 px-2 text-[10px]" />
          <span className="inline-flex items-center gap-1 text-[10.5px] text-smoke">
            <MapPin className="size-3 shrink-0" aria-hidden="true" />
            {p.province}
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] text-smoke">
            <Clock className="size-3 shrink-0" aria-hidden="true" />
            {toFa(p.durationDays)} روز
          </span>
          {(p.status === "در حال ثبت‌نام" || p.status === "تکمیل ظرفیت") ? (
            <span className="ms-auto whitespace-nowrap text-[13px] font-extrabold tabular-fa text-forest-ink">
              {p.isFree ? "رایگان" : faPrice(p.price)}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

/* ── Small horizontal program card for sidebars ── */
export function ProgramMiniCard({ program }: { program: Program }) {'''

# ─────────────────────────── ۲. header.tsx ───────────────────────────

HEADER_IMPORT_OLD = '''import { useBookmarks } from "@/lib/bookmarks";
import { toFa } from "@/lib/fa";'''
HEADER_IMPORT_NEW = '''import { toFa } from "@/lib/fa";'''

HEADER_WISHCOUNT_OLD = '''  const panelUser = isPanelRole(session?.role) ? session : null;
  const wishCount = useBookmarks((s) => s.slugs.length);
  const settings = useSettings();'''
HEADER_WISHCOUNT_NEW = '''  const panelUser = isPanelRole(session?.role) ? session : null;
  const settings = useSettings();'''

HEADER_DESKTOP_OLD = '''              {sideBtns.favorites && (
              <Link
                href="/favorites"
                aria-label={`علاقه‌مندی‌ها (${toFa(wishCount)})`}
                className={cn(
                  "relative size-10 grid place-items-center rounded-full border transition-colors",
                  currentPath === "favorites"
                    ? "bg-bad-tint border-mark/40 text-mark"
                    : onHero
                      ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
                      : "border-line bg-card text-ink/70 hover:text-mark hover:border-mark/40"
                )}
              >
                <Bookmark className={cn("size-4.5", wishCount > 0 && "fill-mark text-mark")} />
                {wishCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-4.5 h-4.5 px-1 rounded-full bg-bad text-white text-[10px] font-bold grid place-items-center shadow-card">
                    {toFa(wishCount)}
                  </span>
                )}
              </Link>
              )}'''
HEADER_DESKTOP_NEW = '''              {sideBtns.favorites && (
              <Link
                href="/favorites"
                aria-label="علاقه‌مندی‌ها"
                className={cn(
                  "size-10 grid place-items-center rounded-full border transition-colors",
                  currentPath === "favorites"
                    ? "bg-bad-tint border-mark/40 text-mark"
                    : onHero
                      ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
                      : "border-line bg-card text-ink/70 hover:text-mark hover:border-mark/40"
                )}
              >
                <Bookmark className="size-4.5" />
              </Link>
              )}'''

HEADER_DRAWER_OLD = '''                  {sideBtns.favorites && (
                  <Link
                    href="/favorites"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-between rounded-lg px-4 py-2.5 text-[15px] font-medium text-ink hover:bg-sand transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      علاقه‌مندی‌های من
                      {wishCount > 0 && (
                        <span className="rounded-full bg-bad text-white text-[10px] font-bold px-1.5 py-0.5">{toFa(wishCount)}</span>
                      )}
                    </span>
                    <Bookmark className="size-4 text-mark" />
                  </Link>
                  )}'''
HEADER_DRAWER_NEW = '''                  {sideBtns.favorites && (
                  <Link
                    href="/favorites"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-between rounded-lg px-4 py-2.5 text-[15px] font-medium text-ink hover:bg-sand transition-colors"
                  >
                    علاقه‌مندی‌های من
                    <Bookmark className={cn("size-4", currentPath === "favorites" ? "text-mark" : "text-smoke")} />
                  </Link>
                  )}'''

# ─────────────────────────── ۳. calendar.tsx ───────────────────────────

CAL_IMPORT_LUCIDE_OLD = '''import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Users,
  Mountain,
  MapPin,
  Tent,
  Flag,
  Undo2,
  CheckCircle2,
  X,
  Hand,
  CalendarClock,
  Clock,
} from "lucide-react";'''
CAL_IMPORT_LUCIDE_NEW = '''import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Users,
  Mountain,
  Tent,
  Flag,
  Undo2,
  CheckCircle2,
  X,
  Hand,
  CalendarClock,
} from "lucide-react";'''

CAL_IMPORT_CARDS_OLD = 'import { programFallbackImage } from "@/components/site/cards";'
CAL_IMPORT_CARDS_NEW = 'import { programFallbackImage, ProgramRowCard } from "@/components/site/cards";'

# فهرست ماه — جایگزینی بدنهٔ map با کامپوننت مشترک (رابطه‌ای، چون بلوک طولانی است)
CAL_MONTH_LIST_PATTERN = r"\{monthPrograms\.map\(\(p\) => \{.*?\n              \}\)\}"
CAL_MONTH_LIST_REPL = '''{monthPrograms.map((p) => (
                <ProgramRowCard key={p.slug} program={p} />
              ))}'''

# ─────────────────────────── ۴. favorites.tsx ───────────────────────────

FAV_IMPORT_OLD = 'import { ProgramCard, ProgramMiniCard } from "@/components/site/cards";'
FAV_IMPORT_NEW = 'import { ProgramCard, ProgramRowCard } from "@/components/site/cards";'

FAV_CONST_OLD = '''/** پاسخ GET /api/bookmarks — فهرست نشان‌شده‌ها (همان شکل آیتم‌های api/programs) */
interface BookmarksResponse {
  ok?: boolean;
  slugs?: string[];
  items?: Program[];
  total?: number;
}'''
FAV_CONST_NEW = '''/** پاسخ GET /api/bookmarks — فهرست نشان‌شده‌ها (همان شکل آیتم‌های api/programs) */
interface BookmarksResponse {
  ok?: boolean;
  slugs?: string[];
  items?: Program[];
  total?: number;
}

/** وضعیت‌های مجاز در «برنامه‌های پیشنهادی» — فقط برنامه‌های قابل پیگیری؛
 *  پایان‌یافته، لغوشده و در حال اجرا پیشنهاد نمی‌شوند (خواستهٔ کاربر). */
const SUGGEST_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "به‌زودی"];'''

FAV_QUERY_OLD = '''  // پیشنهادها — برنامه‌های بدون نشان (همان الگوی قبلی صفحه)
  const { data: allData } = useQuery({
    queryKey: ["programs", "all-for-favorites"],
    queryFn: () => fetch("/api/programs?pageSize=24").then((r) => r.json() as Promise<ProgramListResponse>),
    enabled: !!user,
  });

  const items = data?.items ?? [];'''
FAV_QUERY_NEW = '''  // پیشنهادها — فقط برنامه‌های پیش‌رو از سرور (لغوشده/پایان‌یافته حذف می‌شوند)؛
  // «در حال اجرا» هم در فیلتر suggestions کنار گذاشته می‌شود
  const { data: allData } = useQuery({
    queryKey: ["programs", "suggest-for-favorites"],
    queryFn: () => fetch("/api/programs?scope=upcoming&pageSize=24").then((r) => r.json() as Promise<ProgramListResponse>),
    enabled: !!user,
  });

  const items = data?.items ?? [];

  // برنامه‌های پیشنهادی — وضعیت‌های مجاز + بدون نشان‌های فعلی کاربر؛ دو آیتم
  const suggestions = (allData?.items ?? [])
    .filter((p) => SUGGEST_STATUSES.includes(p.status) && !slugs.includes(p.slug))
    .slice(0, 2);'''

FAV_SECTION_OLD = '''            {/* Suggestions */}
            {slugs.length < (allData?.total ?? 0) && (
              <div className="mt-10">
                <h2 className="text-xl text-forest-ink mb-4">شاید این‌ها را هم پسندید</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(allData?.items ?? [])
                    .filter((p) => !slugs.includes(p.slug))
                    .slice(0, 3)
                    .map((p) => (
                      <ProgramMiniCard key={p.id} program={p} />
                    ))}
                </div>
              </div>
            )}'''
FAV_SECTION_NEW = '''            {/* برنامه‌های پیشنهادی — همان کارت افقی «اعزام‌های ماه» زیر تقویم
                (کامپوننت مشترک ProgramRowCard)؛ دو آیتم در هر ردیف */}
            {suggestions.length > 0 && (
              <div className="mt-10">
                <h2 className="text-xl text-forest-ink mb-4">برنامه‌های پیشنهادی</h2>
                <div className="grid gap-3 lg:grid-cols-2">
                  {suggestions.map((p) => (
                    <ProgramRowCard key={p.id} program={p} />
                  ))}
                </div>
              </div>
            )}'''

# ─────────────────────────── ۵. bookmarks.ts (به‌روزرسانی مستندات) ───────────────────────────

BM_DOC_OLD = " *  - مهمان هیچ نشان‌ای ندارد و دکمهٔ نشان اصلاً رندر نمی‌شود."
BM_DOC_NEW = ''' *  - مهمان دکمهٔ نشان را روی کارت‌ها می‌بیند اما کلیکش به /favorites می‌رود؛
 *    فهرست نشان‌های او خالی است و چیزی در دیتابیس ذخیره نمی‌شود.'''

BM_GUARD_OLD = "      // دکمه اصلاً برای مهمان رندر نمی‌شود؛ این محافظ دفاعی است"
BM_GUARD_NEW = "      // کلیک مهمان پیش از این نقطه به /favorites هدایت می‌شود؛ این محافظ دفاعی است"

# ─────────────────────────── اجرا ───────────────────────────

apply(
    "src/components/site/cards.tsx",
    edits=[
        (CARDS_IMPORT_LUCIDE_OLD, CARDS_IMPORT_LUCIDE_NEW),
        (CARDS_IMPORT_FA_OLD, CARDS_IMPORT_FA_NEW),
        (BOOKMARK_BTN_OLD, BOOKMARK_BTN_NEW),
        (ROW_CARD_ANCHOR_OLD, ROW_CARD_ANCHOR_NEW),
    ],
)

apply(
    "src/components/site/header.tsx",
    edits=[
        (HEADER_IMPORT_OLD, HEADER_IMPORT_NEW),
        (HEADER_WISHCOUNT_OLD, HEADER_WISHCOUNT_NEW),
        (HEADER_DESKTOP_OLD, HEADER_DESKTOP_NEW),
        (HEADER_DRAWER_OLD, HEADER_DRAWER_NEW),
    ],
)

apply(
    "src/components/views/calendar.tsx",
    edits=[
        (CAL_IMPORT_LUCIDE_OLD, CAL_IMPORT_LUCIDE_NEW),
        (CAL_IMPORT_CARDS_OLD, CAL_IMPORT_CARDS_NEW),
    ],
    regex_edits=[
        (CAL_MONTH_LIST_PATTERN, CAL_MONTH_LIST_REPL, 1),
    ],
)

apply(
    "src/components/views/favorites.tsx",
    edits=[
        (FAV_IMPORT_OLD, FAV_IMPORT_NEW),
        (FAV_CONST_OLD, FAV_CONST_NEW),
        (FAV_QUERY_OLD, FAV_QUERY_NEW),
        (FAV_SECTION_OLD, FAV_SECTION_NEW),
    ],
)

apply(
    "src/lib/bookmarks.ts",
    edits=[
        (BM_DOC_OLD, BM_DOC_NEW),
        (BM_GUARD_OLD, BM_GUARD_NEW),
    ],
)

print("همهٔ ویرایش‌ها با موفقیت اعمال شد.")
