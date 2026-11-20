#!/usr/bin/env python3
"""
Transform ProgramCard in cards.tsx (idempotent):
- CARD_STATUS: drop badge field; add STATUS_CHIP map (reference site tones)
- ProgramCard: remove season label, replace status badge with status-chip,
  replace dark image gradient with image-top-shade (h-1/2)
"""
import re

path = "/home/z/my-project/src/components/site/cards.tsx"
with open(path, encoding="utf-8") as f:
    src = f.read()

def sub_once(pattern, repl, s, flags=0, label=""):
    new, n = re.subn(pattern, repl, s, flags=flags)
    assert n == 1, f"pattern not replaced exactly once ({n}): {label or pattern[:60]}"
    return new

# ── imports (idempotent: only if old form present) ──
if "PenLine, Hourglass" not in src:
    src = sub_once(
        r'import \{ CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Bookmark, Gauge, Pin, Leaf, Star, Route, Map, CheckCircle2, Clock, type LucideIcon \} from "lucide-react";',
        'import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Bookmark, Gauge, Pin, Leaf, Star, Route, Map, CheckCircle2, Clock, PenLine, Hourglass, Users, Radio, X, Check, type LucideIcon } from "lucide-react";',
        src, label="lucide import",
    )
OLD_FA_IMPORT = 'import { faNumber, faPrice, toFa, isoToJalali, seasonOfJalaliMonth, difficultyColor, isHardDifficulty, faDateParts, faWeekdayDate } from "@/lib/fa";'
if OLD_FA_IMPORT in src:
    src = src.replace(
        OLD_FA_IMPORT,
        'import { faNumber, faPrice, toFa, difficultyColor, isHardDifficulty, faDateParts, faWeekdayDate } from "@/lib/fa";',
        1,
    )

# ── 2. CARD_STATUS: remove badge field (type + entries + fallback) ──
if "    badge: string;" in src:
    src = sub_once(r"\n    badge: string;", "", src, label="badge type field")
badge_entries = re.findall(r'\n    badge: "[^"]*",', src)
if badge_entries:
    assert len(badge_entries) == 6, f"expected 6 badge entries, got {len(badge_entries)}"
    src = re.sub(r'\n    badge: "[^"]*",', "", src)
if '\n  badge: "bg-sand/50 text-smoke",' in src:
    src = sub_once(r'\n  badge: "bg-sand/50 text-smoke",', "", src, label="fallback badge")
# comment line: drop the badge description segment
src = re.sub(
    r"badge: بج وضعیت روی عکس با پس‌زمینهٔ ۵۰٪ شفاف \(خواستهٔ کاربر\) · caption",
    "caption", src, count=1,
)

# ── 2b. insert STATUS_CHIP map right after CARD_STATUS_FALLBACK block ──
if "STATUS_CHIP" not in src:
    fallback_block = re.search(
        r"const CARD_STATUS_FALLBACK = \{(?:[^{}]|\{[^{}]*\})*\};", src
    )
    assert fallback_block, "CARD_STATUS_FALLBACK not found"
    status_chip = """

/* ── چیپ وضعیت روی عکس (بالا-راست) — الگوبرداری عیناً از رفرنس
      trail-degree-adventure-cards: قرص شیشه‌ای تیره + دایرهٔ آیکون رنگی؛
      پینگ موج‌دار فقط برای وضعیت‌های زنده (ثبت‌نام/اجرا).
      tone = کلاس رنگ، Icon = آیکون داخل دایره، ping = انیمیشن موج */
const STATUS_CHIP: Record<string, { tone: string; Icon: LucideIcon; ping?: boolean }> = {
  "در حال ثبت‌نام": { tone: "status-ok", Icon: PenLine, ping: true },
  "به‌زودی": { tone: "status-soon", Icon: Hourglass },
  "تکمیل ظرفیت": { tone: "status-full", Icon: Users },
  "در حال اجرا": { tone: "status-live", Icon: Radio, ping: true },
  "لغو شده": { tone: "status-bad", Icon: X },
  "پایان یافته": { tone: "status-done", Icon: Check },
};
const STATUS_CHIP_FALLBACK = { tone: "status-soon", Icon: Hourglass };"""
    insert_at = fallback_block.end()
    src = src[:insert_at] + status_chip + src[insert_at:]

# ── 3a. remove jm/season vars, add chip lookup after cfg ──
if "const jm = isoToJalali" in src:
    src = sub_once(
        r"  const jm = isoToJalali\(program\.startISO\)\?\.jm;\n  const season = jm \? seasonOfJalaliMonth\(jm\) : null;\n",
        "", src, label="season vars",
    )
if "const chip = STATUS_CHIP" not in src:
    src = sub_once(
        r"(  const cfg = CARD_STATUS\[program\.status\] \?\? CARD_STATUS_FALLBACK;\n)",
        r"\1  /* چیپ وضعیت رفرنس — رنگ دایرهٔ آیکون + آیکون + پینگ به ازای هر وضعیت */\n"
        r"  const chip = STATUS_CHIP[program.status] ?? STATUS_CHIP_FALLBACK;\n",
        src, label="cfg lookup",
    )

# ── 3b. remove season label span block ──
if "{season ? (" in src:
    season_span = re.search(
        r"        \{/\* فصل سفر.*?\n(?:.*?\n)*?        \{season \? \(\n(?:.*?\n)*?        \) : null\}\n",
        src,
    )
    assert season_span, "season label block not found"
    src = src[: season_span.start()] + src[season_span.end():]

with open(path, "w", encoding="utf-8") as f:
    f.write(src)
print("phase 1 done (idempotent)")
print("checks:")
print("  badge left:", src.count("badge:"))
print("  season left:", src.count("season"))
print("  STATUS_CHIP:", "STATUS_CHIP" in src)
print("  chip const:", "const chip = STATUS_CHIP" in src)
