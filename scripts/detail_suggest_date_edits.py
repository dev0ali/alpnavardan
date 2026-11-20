#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Edits for the user's latest feedback batch (2026-11-18):
 1. Smart Jalali date range under the program-detail title (faRangeLabel in lib/fa.ts)
 2. Program card date cell → always «روز ماه سال» of the START date (from startISO)
 3. Program card image → link to details + thin black top gradient
 4. Program card difficulty label → shared DifficultyPill (same as trip-report hero)
 5. Detail page «برنامه‌های مشابه» → «برنامه‌های پیشنهادی» + status filter (API)
 6. Suggested items on detail page → shared ProgramRowCard (image + vertical bar)
 7. report-detail hero difficulty badge → the same shared DifficultyPill component

Anchor-based, CRLF/LF aware (files in this repo are mixed). Each anchor must
match exactly once. Idempotency is NOT attempted — run once.
"""
import sys

FILES = []


def apply(path, old, new):
    with open(path, "rb") as f:
        raw = f.read().decode("utf-8")
    old_lf = old.replace("\r\n", "\n")
    new_lf = new.replace("\r\n", "\n")
    hit = None
    for eol in ("\r\n", "\n"):
        ov = old_lf.replace("\n", eol)
        c = raw.count(ov)
        if c == 1:
            nv = new_lf.replace("\n", eol)
            raw = raw.replace(ov, nv, 1)
            hit = eol
            break
        if c > 1:
            sys.exit(f"FAIL {path}: anchor matches {c} times (eol={eol!r}) — not unique")
    if hit is None:
        sys.exit(f"FAIL {path}: anchor NOT FOUND")
    with open(path, "wb") as f:
        f.write(raw.encode("utf-8"))
    print(f"OK   {path}  (eol={'CRLF' if hit == chr(13)+chr(10) else 'LF'})")


# ─────────────────────────────────────────────────────────────────
# 1) src/lib/fa.ts — faRangeLabel helper
# ─────────────────────────────────────────────────────────────────
FA_OLD = """/** Jalali (jy, jm) grid metadata: weekday index of day 1 (Sat=0) + days count. */
export function jalaliGridMeta(jy: number, jm: number): { firstWeekday: number; days: number } {"""

FA_NEW = """/**
 * بازهٔ تاریخ شمسی خلاصه‌شده — قرص تاریخ زیر عنوان جزئیات برنامه.
 * مبنا تاریخ‌های ISO است (ستون‌های لیبلِ قدیمی دیتابیس ناهم‌فرمت‌اند:
 * بعضی «۱۸ دی» بدون سالند و بعضی «۲۲ آذر ۱۴۰۵»).
 *  - یک‌روزه (تاریخ رفت = برگشت): «۱۸ دی ۱۴۰۵»
 *  - هم‌ماه: «۱۸ تا ۱۹ دی ۱۴۰۵»
 *  - ماهِ متفاوت: «۲۹ دی تا ۱ بهمن ۱۴۰۵»
 *  - سالِ متفاوت: «۲۹ دی ۱۴۰۵ تا ۲ بهمن ۱۴۰۶»
 * تاریخ برگشت نامعتبر/خالی → فقط تاریخ رفت.
 */
export function faRangeLabel(startISO?: string, endISO?: string): string {
  const s = isoToJalali((startISO ?? "").trim());
  if (!s) return "";
  const sMon = FA_MONTHS[s.jm - 1];
  const sFull = `${toFa(s.jd)} ${sMon} ${toFa(s.jy)}`;
  const e = isoToJalali((endISO ?? "").trim());
  if (!e) return sFull;
  if (s.jd === e.jd && s.jm === e.jm && s.jy === e.jy) return sFull;
  if (s.jm === e.jm && s.jy === e.jy) return `${toFa(s.jd)} تا ${toFa(e.jd)} ${sMon} ${toFa(s.jy)}`;
  if (s.jy === e.jy) return `${toFa(s.jd)} ${sMon} تا ${toFa(e.jd)} ${FA_MONTHS[e.jm - 1]} ${toFa(e.jy)}`;
  return `${sFull} تا ${toFa(e.jd)} ${FA_MONTHS[e.jm - 1]} ${toFa(e.jy)}`;
}

/** Jalali (jy, jm) grid metadata: weekday index of day 1 (Sat=0) + days count. */
export function jalaliGridMeta(jy: number, jm: number): { firstWeekday: number; days: number } {"""

FILES.append(("src/lib/fa.ts", FA_OLD, FA_NEW))

# ─────────────────────────────────────────────────────────────────
# 2) src/components/site/ui-bits.tsx — Gauge import + DifficultyPill
# ─────────────────────────────────────────────────────────────────
UI_IMPORT_OLD = 'import { ChevronLeft, ChevronRight, Star, SearchX } from "lucide-react";'
UI_IMPORT_NEW = 'import { ChevronLeft, ChevronRight, Gauge, Star, SearchX } from "lucide-react";'
FILES.append(("src/components/site/ui-bits.tsx", UI_IMPORT_OLD, UI_IMPORT_NEW))

UI_PILL_OLD = """/* ── Difficulty badge: آسان green · متوسط amber · دشوار warning · فنی danger ── */
export function DifficultyBadge({ difficulty, className }: { difficulty: string; className?: string }) {
  const c = difficultyColor(difficulty);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold h-6",
        c.bg,
        c.text,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", c.dot)} />
      {difficulty}
    </span>
  );
}"""

UI_PILL_NEW = """/* ── Difficulty badge: آسان green · متوسط amber · دشوار warning · فنی danger ── */
export function DifficultyBadge({ difficulty, className }: { difficulty: string; className?: string }) {
  const c = difficultyColor(difficulty);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold h-6",
        c.bg,
        c.text,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", c.dot)} />
      {difficulty}
    </span>
  );
}

/* ── Difficulty pill — همان بج «درجه سختی» هیروی گزارش سفر (کهربایی + گیج):
      کارت برنامه‌ها و هیروی گزارش هر دو از همین یک کامپوننت استفاده می‌کنند
      تا شکل درجه سختی همه‌جا یکی باشد (خواستهٔ کاربر). ── */
export function DifficultyPill({ difficulty, className }: { difficulty: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun",
        className
      )}
    >
      <Gauge className="size-3.5" aria-hidden="true" />
      {difficulty}
    </span>
  );
}"""
FILES.append(("src/components/site/ui-bits.tsx", UI_PILL_OLD, UI_PILL_NEW))

# ─────────────────────────────────────────────────────────────────
# 3) src/components/site/cards.tsx — ProgramCard (import, date, image link + gradient, pill)
# ─────────────────────────────────────────────────────────────────
CARDS_IMPORT_OLD = 'import { DifficultyBadge, StatusBadge, Stars } from "./ui-bits";'
CARDS_IMPORT_NEW = 'import { DifficultyBadge, DifficultyPill, StatusBadge, Stars } from "./ui-bits";'
FILES.append(("src/components/site/cards.tsx", CARDS_IMPORT_OLD, CARDS_IMPORT_NEW))

CARDS_DATE_OLD = """  /* تاریخ سطر مشخصات — «به‌زودی» و «لغو شد» مثل نمونهٔ رفرنس */
  const dateCell =
    program.status === "به‌زودی"
      ? "به‌زودی"
      : program.status === "لغو شده"
        ? "لغو شد"
        : program.startDateLabel;"""

CARDS_DATE_NEW = """  /* تاریخ سطر مشخصات — همیشه «روز ماه سال» تاریخ شروع برنامه (مثل «۲۲ آذر ۱۴۰۵»).
     ستون لیبلِ قدیمی دیتابیس ناهم‌فرمت است (بعضی ردیف‌ها «۱۸ دی» بدون سالند)؛
     مبنا تاریخ ISO است: faDateParts(startISO).yearLabel.
     «به‌زودی» و «لغو شد» مثل نمونهٔ رفرنس می‌مانند. */
  const dateCell =
    program.status === "به‌زودی"
      ? "به‌زودی"
      : program.status === "لغو شده"
        ? "لغو شد"
        : (faDateParts(program.startISO)?.yearLabel ?? program.startDateLabel);"""
FILES.append(("src/components/site/cards.tsx", CARDS_DATE_OLD, CARDS_DATE_NEW))

CARDS_IMG_OLD = """      <div className="relative shrink-0">
        {/* باکس خاکستری هم‌اندازهٔ عکس — تا لحظهٔ لود تصویر دیده می‌شود (عین رفرنس) */}
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted">
          <Image
            src={program.image || programFallbackImage(program.slug)}
            alt={program.title}
            fill
            sizes="(max-width:768px) 100vw, 380px"
            className={cn(
              "object-cover transition-transform duration-500 group-hover:scale-[1.06]",
              faded && "grayscale-[60%] opacity-90"
            )}
          />
        </div>
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 items-start">
          <DifficultyBadge difficulty={program.difficulty} className="shadow-sm" />
        </div>"""

CARDS_IMG_NEW = """      <div className="relative shrink-0">
        {/* عکس → لینک صفحهٔ جزئیات برنامه (خواستهٔ کاربر). باکس خاکستری
            هم‌اندازهٔ عکس تا لحظهٔ لود تصویر دیده می‌شود (عین رفرنس) */}
        <Link
          href={`/programs/${program.slug}`}
          aria-label={`مشاهده جزئیات برنامه ${program.title}`}
          className="img-sweep relative block aspect-[16/9] w-full overflow-hidden bg-muted"
        >
          <Image
            src={program.image || programFallbackImage(program.slug)}
            alt={program.title}
            fill
            sizes="(max-width:768px) 100vw, 380px"
            className={cn(
              "object-cover transition-transform duration-500 group-hover:scale-[1.06]",
              faded && "grayscale-[60%] opacity-90"
            )}
          />
          {/* لایهٔ نازک گرادیانت مشکی از بالا — پشت لیبل‌های بالای عکس
              (درجه سختی و وضعیت) تا همیشه خوانا بمانند */}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[45%] bg-gradient-to-b from-black/55 via-black/20 to-transparent"
          />
        </Link>
        {/* درجه سختی — همان بج کهرباییِ گزارش سفر (کامپوننت مشترک) */}
        <div className="absolute top-2.5 left-2.5">
          <DifficultyPill difficulty={program.difficulty} className="shadow-sm" />
        </div>"""
FILES.append(("src/components/site/cards.tsx", CARDS_IMG_OLD, CARDS_IMG_NEW))

# ─────────────────────────────────────────────────────────────────
# 4) src/app/api/programs/[slug]/route.ts — similar → suggested (status filter)
# ─────────────────────────────────────────────────────────────────
API_CONST_OLD = """/** GET /api/programs/[slug] — single program + similar programs. */"""

API_CONST_NEW = """/** وضعیت‌های مجاز «برنامه‌های پیشنهادی» صفحهٔ جزئیات — فقط برنامه‌های
 *  قابل پیگیری؛ پایان‌یافته، لغوشده و در حال اجرا پیشنهاد نمی‌شوند (خواستهٔ کاربر). */
const SUGGEST_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "به‌زودی"];

/** GET /api/programs/[slug] — single program + similar programs. */"""
FILES.append(("src/app/api/programs/[slug]/route.ts", API_CONST_OLD, API_CONST_NEW))

API_QUERY_OLD = """  const similarRows = await db.program.findMany({
    where: { slug: { not: slug }, published: true, OR: [{ province: program.province }, { difficulty: program.difficulty }] },
    take: 2,
    orderBy: { createdAt: "desc" },
  });
  const [programHydrated, ...similar] = await applyPeakAltitudes(
    await applyGuideLabels([hydrate(program), ...similarRows.map(hydrate)])
  );"""

API_QUERY_NEW = """  // کاندیدها بدون سقف خوانده می‌شوند؛ وضعیتِ مؤثر (تاریخ‌گذشته = «پایان یافته»)
  // داخل hydrate اعمال می‌شود و فیلترِ پیشنهادی بعد از آن، قبل از برشِ ۲تایی
  const similarRows = await db.program.findMany({
    where: { slug: { not: slug }, published: true, OR: [{ province: program.province }, { difficulty: program.difficulty }] },
    orderBy: { createdAt: "desc" },
  });
  const [programHydrated, ...similarAll] = await applyPeakAltitudes(
    await applyGuideLabels([hydrate(program), ...similarRows.map(hydrate)])
  );
  const similar = similarAll.filter((s) => SUGGEST_STATUSES.includes(s.status)).slice(0, 2);"""
FILES.append(("src/app/api/programs/[slug]/route.ts", API_QUERY_OLD, API_QUERY_NEW))

# ─────────────────────────────────────────────────────────────────
# 5) src/components/views/program-detail.tsx — imports, hero pill, modal label, sidebar box
# ─────────────────────────────────────────────────────────────────
PD_IMPORT_OLD = 'import { programFallbackImage, ProgramCard, ProgramMiniCard } from "@/components/site/cards";'
PD_IMPORT_NEW = 'import { programFallbackImage, ProgramCard, ProgramRowCard } from "@/components/site/cards";'
FILES.append(("src/components/views/program-detail.tsx", PD_IMPORT_OLD, PD_IMPORT_NEW))

PD_FA_OLD = 'import { faNumber, faPrice, toFa, isValidPhone, isValidEmail, normalizeDigits, faDateParts, faWeekdayDate } from "@/lib/fa";'
PD_FA_NEW = 'import { faNumber, faPrice, toFa, isValidPhone, isValidEmail, normalizeDigits, faDateParts, faWeekdayDate, faRangeLabel } from "@/lib/fa";'
FILES.append(("src/components/views/program-detail.tsx", PD_FA_OLD, PD_FA_NEW))

PD_STATUS_OLD = 'import { hasDeparturePassed, isProgramEnded, DEPARTURE_TIME_TBD } from "@/lib/status";'
PD_STATUS_NEW = 'import { hasDeparturePassed, isProgramEnded, DEPARTURE_TIME_TBD, tripEndDayISO } from "@/lib/status";'
FILES.append(("src/components/views/program-detail.tsx", PD_STATUS_OLD, PD_STATUS_NEW))

PD_RANGE_OLD = """  const showSchedule = p.status !== "به‌زودی" && p.status !== "لغو شده";
  const showCountdown ="""

PD_RANGE_NEW = """  const showSchedule = p.status !== "به‌زودی" && p.status !== "لغو شده";
  /** قرص تاریخ زیر عنوان — بازهٔ خلاصهٔ شمسی از روی تاریخ‌های ISO (ستون‌های
   *  لیبلِ قدیمی ناهم‌فرمت‌اند). تاریخ برگشت خالی → از مدت سفر ساخته می‌شود؛
   *  یک‌روزه/هم‌ماه/ماهِ متفاوت هرکدام فرمت خودشان را دارند (خواستهٔ کاربر). */
  const dateRange = faRangeLabel(
    p.startISO,
    tripEndDayISO(p.startISO, p.endISO, p.durationDays) ?? p.endISO
  );
  const showCountdown ="""
FILES.append(("src/components/views/program-detail.tsx", PD_RANGE_OLD, PD_RANGE_NEW))

PD_PILL_OLD = """            {showSchedule && p.startDateLabel ? (
              <span className={`${HERO_META_PILL} max-sm:hidden`}>
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {p.startDateLabel} تا {p.endDateLabel}
              </span>
            ) : null}"""

PD_PILL_NEW = """            {showSchedule && (dateRange || p.startDateLabel) ? (
              <span className={`${HERO_META_PILL} max-sm:hidden`}>
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {dateRange || `${p.startDateLabel} تا ${p.endDateLabel}`}
              </span>
            ) : null}"""
FILES.append(("src/components/views/program-detail.tsx", PD_PILL_OLD, PD_PILL_NEW))

PD_MODAL_OLD = """              <DialogDescription className="text-sm leading-7">
                {p.title} — {p.startDateLabel}
              </DialogDescription>"""

PD_MODAL_NEW = """              <DialogDescription className="text-sm leading-7">
                {p.title} — {faDateParts(p.startISO)?.yearLabel ?? p.startDateLabel}
              </DialogDescription>"""
FILES.append(("src/components/views/program-detail.tsx", PD_MODAL_OLD, PD_MODAL_NEW))

PD_BOX_OLD = """      {/* برنامه‌های مشابه */}
      {similar.length > 0 ? (
        <SideCard>
          <h3 className="mb-4 text-base font-extrabold text-forest-ink">برنامه‌های مشابه</h3>
          <div className="space-y-3">
            {similar.map((s) => (
              <ProgramMiniCard key={s.id} program={s} />
            ))}
          </div>
        </SideCard>
      ) : null}"""

PD_BOX_NEW = """      {/* برنامه‌های پیشنهادی — عنوان و فیلتر جدید (خواستهٔ کاربر): فقط
          «در حال ثبت‌نام / تکمیل ظرفیت / به‌زودی» از سمت API می‌آیند.
          آیتم‌ها همان کارت افقی مشترک با پیشنهادهای علاقه‌مندی‌ها و «اعزام‌های
          ماه» هستند (عکس + نوار عمودی سختی کنار باکس). */}
      {similar.length > 0 ? (
        <SideCard>
          <h3 className="mb-4 text-base font-extrabold text-forest-ink">برنامه‌های پیشنهادی</h3>
          <div className="space-y-3">
            {similar.map((s) => (
              <ProgramRowCard key={s.id} program={s} />
            ))}
          </div>
        </SideCard>
      ) : null}"""
FILES.append(("src/components/views/program-detail.tsx", PD_BOX_OLD, PD_BOX_NEW))

# ─────────────────────────────────────────────────────────────────
# 6) src/components/views/report-detail.tsx — hero difficulty → shared pill
# ─────────────────────────────────────────────────────────────────
RD_IMPORT_OLD = 'import { Breadcrumb, InitialsAvatar } from "@/components/site/ui-bits";'
RD_IMPORT_NEW = 'import { Breadcrumb, DifficultyPill, InitialsAvatar } from "@/components/site/ui-bits";'
FILES.append(("src/components/views/report-detail.tsx", RD_IMPORT_OLD, RD_IMPORT_NEW))

RD_PILL_OLD = """            <span className="inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun">
              <Gauge className="size-3.5" aria-hidden="true" />
              {report.difficulty}
            </span>"""

RD_PILL_NEW = """            {/* درجه سختی — همان کامپوننت مشترک با کارت برنامه‌ها (DifficultyPill) */}
            <DifficultyPill difficulty={report.difficulty} />"""
FILES.append(("src/components/views/report-detail.tsx", RD_PILL_OLD, RD_PILL_NEW))

# ─────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    for path, old, new in FILES:
        apply(path, old, new)
    print(f"\nAll {len(FILES)} edits applied.")
