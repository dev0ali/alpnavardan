"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { useMemo, useSyncExternalStore, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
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
} from "lucide-react";
import { DifficultyBadge } from "@/components/site/ui-bits";
import { CategoryIcon, NearestDepartureCard, UnderHeroFrame } from "@/components/site/under-hero";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { programFallbackImage } from "@/components/site/cards";
import {
  FA_MONTHS,
  FA_WEEKDAYS,
  FA_WEEKDAYS_SHORT,
  difficultyColor,
  faDateParts,
  faPrice,
  faWeekdayDate,
  isoToJalali,
  jalaliGridMeta,
  jalaliToGregorian,
  toFa,
  todayJalali,
} from "@/lib/fa";
import { departureMs, isProgramCancelled, isProgramEnded } from "@/lib/status";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import type { Program } from "@/lib/types";

/* ساعت «اکنون» به‌عنوان سیستم خارجی (useSyncExternalStore) — هر ۳۰ ثانیه تیک می‌زند؛
   روی سرور null می‌ماند تا هایدریشن نپرد. به‌جای setState داخل افکت. */
let clockListeners: (() => void)[] = [];
let clockNow = 0;
let clockTimer: ReturnType<typeof setInterval> | null = null;
function subscribeClock(onChange: () => void) {
  clockListeners.push(onChange);
  if (!clockTimer) {
    clockNow = Date.now();
    clockTimer = setInterval(() => {
      clockNow = Date.now();
      for (const l of clockListeners) l();
    }, 30_000);
  }
  return () => {
    clockListeners = clockListeners.filter((l) => l !== onChange);
    if (clockListeners.length === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}
function getClockNow() {
  return clockNow;
}

/**
 * #/calendar — تقویم برنامه سفر: Jalali month grid of program departures.
 * Saturday-first Iranian week, Friday tinted, today marked, program chips
 * colored by difficulty; nearest upcoming departure gets a live countdown.
 *
 * موبایل: جدول بدون اسکرول افقی — هر خانه فقط شمارهٔ روز + نقطه‌های رنگی
 * برنامه‌ها را نشان می‌دهد و با لمس روز، جزئیات همان روز در یک کشوی پایین‌کش
 * باز می‌شود (نام برنامه، روزشمار، قیمت و لینک ثبت‌نام).
 */

interface Ym {
  jy: number;
  jm: number;
}

const shiftMonth = ({ jy, jm }: Ym, delta: number): Ym => {
  const t = jm - 1 + delta;
  return { jy: jy + Math.floor(t / 12), jm: (((t % 12) + 12) % 12) + 1 };
};

/** ISO «YYYY-MM-DD» + n days → ISO (calendar arithmetic, UTC-safe). */
const addDaysISO = (iso: string, n: number): string => {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  const p = (v: number) => String(v).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
};

/** روز شمسی → ISO «YYYY-MM-DD» (برای عنوان و لینک کشوی روز). */
const isoOfJalali = (jy: number, jm: number, jd: number): string => {
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  const p = (v: number) => String(v).padStart(2, "0");
  return `${gy}-${p(gm)}-${p(gd)}`;
};

/**
 * پایان بازهٔ رنگی سفر: اگر endISO معتبر (YYYY-MM-DD) و بعد از روز اعزام باشد
 * همان مبنای پایان است؛ وگرنه از مدت سفر (حداقل ۱ روز) محاسبه می‌شود.
 */
const tripEndISO = (p: Program): string => {
  const start = p.startISO.slice(0, 10);
  const end = (p.endISO ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end > start) return end;
  return addDaysISO(start, Math.max(1, p.durationDays || 1) - 1);
};

/** برنامهٔ اجراشده: تاریخ اعزامش گذشته یا وضعیتش «پایان یافته» است → نشان «اتمام برنامه». */
const isEndedProgram = (p: Program): boolean =>
  isProgramEnded(p) || p.status === "پایان یافته";

/** وضعیت برنامه → رنگ نقطه (متنِ چیپ خنثی می‌ماند تا کنتراست کافی داشته باشد). */
const STATUS_DOT: Record<string, string> = {
  "در حال ثبت‌نام": "bg-ok",
  "تکمیل ظرفیت": "bg-bad",
  "در حال اجرا": "bg-lake",
  "پایان یافته": "bg-smoke",
  "لغو شده": "bg-bad",
};

/** اطلاعات روزِ بازشده در کشوی موبایل. */
interface OpenDay {
  key: number;
  iso: string;
  jy: number;
  jm: number;
  jd: number;
}

/** یک ردیف داخل کشوی روز — اعزام، یک روز از سفر، یا بازگشت. */
interface SheetItem {
  p: Program;
  kind: "departure" | "day" | "return";
  dayNo: number;
  dayTitle: string;
  /** همان روز، روز بازگشت برنامه هم هست */
  isReturn: boolean;
}

export function CalendarView() {
  const { data, isLoading } = useQuery({
    queryKey: ["programs", "calendar"],
    queryFn: () => fetch("/api/programs?limit=200").then((r) => r.json() as Promise<{ items: Program[] }>),
  });
  // فقط برنامه‌های تاریخ‌دار وارد تقویم می‌شوند:
  // - لغوشده هرگز (اولویت لغو بر تاریخ، حتی اگر تاریخ اعزام فرا رسیده یا گذشته باشد)
  // - «به‌زودی» هرگز (تاریخش قطعی نیست)
  // - پایان‌یافته (دستی یا خودکار بعد از ساعت بازگشت) می‌ماند تا تاریخچهٔ ماه‌های قبل دیده شود
  const programs = useMemo(
    () =>
      (data?.items ?? []).filter(
        (p) =>
          !isProgramCancelled(p) &&
          p.status !== "به‌زودی" &&
          /^\d{4}-\d{2}-\d{2}/.test((p.startISO ?? "").slice(0, 10)),
      ),
    [data],
  );

  // Map: startISO → programs starting that day (کلید فقط تاریخ است — ساعت اعزام جزو کلید نیست)
  const byDate = useMemo(() => {
    const m = new Map<string, Program[]>();
    for (const p of programs) {
      if (!p.startISO) continue;
      const key = p.startISO.slice(0, 10);
      const list = m.get(key) ?? [];
      list.push(p);
      m.set(key, list);
    }
    return m;
  }, [programs]);

  // 8-d — نشان‌های اعزام/بازگشت: کلید روز شمسی → برنامه‌هایی که آن روز حرکت/بازگشت دارند
  const tripMarks = useMemo(() => {
    const start = new Map<number, Program[]>();
    const end = new Map<number, Program[]>();
    const push = (map: Map<number, Program[]>, key: number, p: Program) => {
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    };
    for (const p of programs) {
      const s = isoToJalali(p.startISO.slice(0, 10));
      if (s) push(start, s.jy * 10000 + s.jm * 100 + s.jd, p);
      const e = isoToJalali(tripEndISO(p));
      if (e) push(end, e.jy * 10000 + e.jm * 100 + e.jd, p);
    }
    return { start, end };
  }, [programs]);

  interface DayEntry {
    p: Program;
    /** ISO آن روز سفر — برای محوکردن روزهای گذشته */
    iso: string;
    /** شمارهٔ روز سفر (روز اعزام = ۱) */
    dayNo: number;
    isDeparture: boolean;
    /** تیتر همان روز از روزشمار برنامه (خالی = ندارد) */
    dayTitle: string;
  }

  // لیبل روزهای تقویم از روزشمار برنامه:
  // - روز اعزام: عنوان برنامه + تیتر روز اول (در همان کادر)
  // - روزهای بعد: تیتر همان روز («روز ۲: …») روی تاریخ متناظر
  const dayEntries = useMemo(() => {
    const m = new Map<number, DayEntry[]>();
    for (const p of programs) {
      const start = p.startISO.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
      const byDay = new Map<number, string>();
      for (const d of Array.isArray(p.itinerary) ? p.itinerary : []) {
        const n = Number(d?.day);
        const t = String(d?.title ?? "").trim();
        if (n >= 1 && t && !byDay.has(n)) byDay.set(n, t);
      }
      const pushDay = (iso: string, e: DayEntry) => {
        const jp = isoToJalali(iso);
        if (!jp) return;
        const key = jp.jy * 10000 + jp.jm * 100 + jp.jd;
        const list = m.get(key) ?? [];
        list.push(e);
        m.set(key, list);
      };
      pushDay(start, { p, iso: start, dayNo: 1, isDeparture: true, dayTitle: byDay.get(1) ?? "" });
      for (const [n, t] of byDay) {
        if (n === 1) continue;
        const iso = addDaysISO(start, n - 1);
        pushDay(iso, { p, iso, dayNo: n, isDeparture: false, dayTitle: t });
      }
    }
    // اعزام‌ها اول، بعد روزهای بعدی سفر
    for (const list of m.values()) {
      list.sort((a, b) => Number(b.isDeparture) - Number(a.isDeparture) || a.dayNo - b.dayNo);
    }
    return m;
  }, [programs]);

  // ساعت «اکنون» — هر ۳۰ ثانیه به‌روز می‌شود تا نزدیک‌ترین اعزامِ گذشته
  // (حتی همان‌روزِ بعد از ساعت اعزام) خودکار به برنامهٔ بعدی برود؛
  // بدون نیاز به «اتمام برنامه» دستی. روی سرور null می‌ماند تا هایدریشن نپرد.
  const nowMs = useSyncExternalStore(subscribeClock, getClockNow, () => null);

  // Nearest upcoming departure (drives hero strip + initial month) —
  // ساعت‌محور (همان مبنای Countdown): اعزامِ امروزِ بعد از ساعت حرکت گذشته است.
  const next = useMemo(() => {
    const withDeparture = programs
      .map((p) => ({ p, t: departureMs(p.startISO), d: faDateParts(p.startISO) }))
      .filter((x) => x.d && x.t !== null);
    if (nowMs !== null) {
      const upcoming = withDeparture
        .filter((x) => x.t! > nowMs && x.p.status !== "پایان یافته")
        .sort((a, b) => a.t! - b.t!);
      if (upcoming.length > 0) return { p: upcoming[0].p, d: upcoming[0].d };
      return null;
    }
    const upcoming = withDeparture
      .filter((x) => !x.d!.past && x.p.status !== "پایان یافته")
      .sort((a, b) => a.t! - b.t!);
    return upcoming.length > 0 ? { p: upcoming[0].p, d: upcoming[0].d } : null;
  }, [programs, nowMs]);

  const reduceMotion = useReducedMotion();
  const today = todayJalali();
  // Displayed month — پیش‌فرض روی ماه «نزدیک‌ترین اعزام» باز می‌شود؛ تا وقتی
  // کاربر خودش ماه را عوض نکرده (manualYm === null) این مقدار مشتق است و با
  // رسیدن داده‌ها یا عوض‌شدن نزدیک‌ترین اعزام خودکار به‌روز می‌شود. اگر اعزامی
  // در پیش نباشد، یا داده هنوز نرسیده باشد، ماه جاری نمایش داده می‌شود.
  const [manualYm, setManualYm] = useState<Ym | null>(null);
  const nextYm: Ym | null = next?.d ? { jy: next.d.jy, jm: next.d.jm } : null;
  const ym: Ym = manualYm ?? nextYm ?? { jy: today.jy, jm: today.jm };
  const isCurrentMonth = ym.jy === today.jy && ym.jm === today.jm;

  // شاسی عین رفرنس: هفته‌های کامل — روزهای ماه قبل/بعد هم رندر می‌شوند (کم‌رنگ)، نه خانه خالی
  interface CalCell { jy: number; jm: number; jd: number; outside: boolean }
  const grid = useMemo(() => {
    const { firstWeekday, days } = jalaliGridMeta(ym.jy, ym.jm);
    const prev = shiftMonth(ym, -1);
    const prevDays = jalaliGridMeta(prev.jy, prev.jm).days;
    const next = shiftMonth(ym, 1);
    const cells: CalCell[] = [];
    for (let d = firstWeekday; d > 0; d--) cells.push({ jy: prev.jy, jm: prev.jm, jd: prevDays - d + 1, outside: true });
    for (let d = 1; d <= days; d++) cells.push({ jy: ym.jy, jm: ym.jm, jd: d, outside: false });
    let nd = 1;
    while (cells.length % 7 !== 0) cells.push({ jy: next.jy, jm: next.jm, jd: nd++, outside: true });
    return cells;
  }, [ym]);

  const monthPrograms = useMemo(() => {
    const rows: { day: number; list: Program[] }[] = [];
    for (const [iso, list] of byDate) {
      const p = isoToJalali(iso);
      if (p && p.jy === ym.jy && p.jm === ym.jm) rows.push({ day: p.jd, list });
    }
    return rows.sort((a, b) => a.day - b.day).flatMap((r) => r.list);
  }, [byDate, ym]);

  const monthTitle = `${FA_MONTHS[ym.jm - 1]} ${toFa(ym.jy)}`;

  // ── کشوی روز (موبایل) ──
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const sheetItems = useMemo<SheetItem[]>(() => {
    if (!openDay) return [];
    const entries = dayEntries.get(openDay.key) ?? [];
    const endSlugs = new Set((tripMarks.end.get(openDay.key) ?? []).map((p) => p.slug));
    const items: SheetItem[] = entries.map((e) => ({
      p: e.p,
      kind: e.isDeparture ? "departure" : "day",
      dayNo: e.dayNo,
      dayTitle: e.dayTitle,
      isReturn: endSlugs.has(e.p.slug),
    }));
    const seen = new Set(entries.map((e) => e.p.slug));
    for (const p of tripMarks.end.get(openDay.key) ?? []) {
      if (seen.has(p.slug)) continue;
      items.push({ p, kind: "return", dayNo: Math.max(1, p.durationDays || 1), dayTitle: "", isReturn: true });
    }
    return items;
  }, [openDay, dayEntries, tripMarks]);
  const sheetDateLabel = openDay ? `${faWeekdayDate(openDay.iso)} ${toFa(openDay.jy)}` : "";

  const openDaySheet = (cell: CalCell, key: number) => {
    if (cell.outside) return;
    setOpenDay({ key, iso: isoOfJalali(cell.jy, cell.jm, cell.jd), jy: cell.jy, jm: cell.jm, jd: cell.jd });
  };
  const goToMonthList = () => {
    setOpenDay(null);
    window.setTimeout(() => {
      document.getElementById("month-list")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 160);
  };

  return (
    <div>
      {/* hero — one consistent structure (icon + title + subtitle + rule), editable from the admin */}
      <PageHero pageKey="calendar" breadcrumbItems={[HOME_CRUMB, { label: "تقویم سفرها" }]} />

      {/* محتوا روی لبهٔ هیرو بالا می‌آید (همان قاب مشترک «زیر هیرو» بقیهٔ صفحات):
          بخشی از کارتِ نزدیک‌ترین اعزام داخل هیرو می‌نشیند و بقیهٔ محتوا — تقویم و
          فهرست اعزام‌ها — هم با همان مقدار به بالا منتقل می‌شود. */}
      <UnderHeroFrame
        className="pb-8 md:pb-10"
        stackClassName="space-y-8 md:space-y-10"
        liftClassName="-mt-12 md:-mt-16"
      >
        {/* ── نزدیک‌ترین اعزام + شمارش معکوس — قاب حتی بدون اعزام می‌ماند ── */}
        <NearestDepartureCard program={next?.p ?? null} loading={isLoading} />

        {/* ── تقویم ماه ── */}
        <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          {/* toolbar — آیکون‌باکس ماه + تیتر، دکمه امروز + فلش‌ها */}
          <header className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:px-6 md:py-5">
            <div className="flex items-center gap-3">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-forest to-lake text-white shadow-card md:size-12"
                aria-hidden="true"
              >
                <CalendarDays className="size-5 md:size-6" />
              </span>
              <div className="min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.h2
                    key={monthTitle}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="font-display text-xl font-extrabold leading-snug text-forest-ink md:text-[22px]"
                  >
                    {monthTitle}
                  </motion.h2>
                </AnimatePresence>
                <p className="mt-0.5 text-[11px] leading-5 text-smoke md:text-xs">
                  {monthPrograms.length > 0 ? (
                    <>{toFa(monthPrograms.length)} اعزام در این ماه</>
                  ) : (
                    "در این ماه اعزامی ثبت نشده است"
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {next && (ym.jy !== next.d!.jy || ym.jm !== next.d!.jm) && (
                <button
                  type="button"
                  onClick={() => setManualYm(null)}
                  title="برو به ماه نزدیک‌ترین اعزام"
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 text-[11px] font-bold text-forest-ink shadow-sm transition-colors hover:bg-forest-tint"
                >
                  <CalendarClock className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">نزدیک‌ترین اعزام</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setManualYm({ jy: today.jy, jm: today.jm })}
                disabled={isCurrentMonth}
                className="h-9 flex-1 cursor-pointer rounded-lg border border-line bg-card px-4 text-[11px] font-bold text-ink/70 shadow-sm transition-colors hover:bg-forest-tint hover:text-forest-ink disabled:cursor-default disabled:opacity-45 disabled:hover:bg-card disabled:hover:text-ink/70 md:flex-none"
              >
                امروز
              </button>
              <div className="flex items-center overflow-hidden rounded-lg border border-line bg-card shadow-sm">
                <button
                  type="button"
                  onClick={() => setManualYm((m) => shiftMonth(m ?? ym, -1))}
                  aria-label="ماه قبل"
                  className="grid size-9 cursor-pointer place-items-center border-l border-line text-ink/70 transition-colors hover:bg-forest-tint hover:text-forest-ink md:size-10"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setManualYm((m) => shiftMonth(m ?? ym, +1))}
                  aria-label="ماه بعد"
                  className="grid size-9 cursor-pointer place-items-center text-ink/70 transition-colors hover:bg-forest-tint hover:text-forest-ink md:size-10"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* راهنمای لمس — فقط موبایل */}
          <div className="flex items-center gap-2 border-t border-line bg-forest-tint/40 px-4 py-2 text-[11px] font-medium text-forest-ink md:hidden">
            <Hand className="size-3.5 shrink-0" aria-hidden="true" />
            برای دیدن برنامه‌های هر روز، روی آن بزنید.
          </div>

          {/* grid — بدون اسکرول افقی: دسکتاپ چیپ‌های کامل، موبایل نقطه‌های رنگی + کشوی روز */}
          {isLoading ? (
            <div className="border-t border-line md:border-t-0" aria-hidden="true">
              <div className="grid grid-cols-7">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={`h${i}`} className="border-b border-line bg-cream/60 py-3 dark:bg-ink/20" />
                ))}
                {Array.from({ length: 42 }).map((_, i) => (
                  <div
                    key={i}
                    className="min-h-[56px] border-l border-b border-line p-1.5 [&:nth-child(7n)]:border-l-0 md:min-h-[118px] md:p-2.5"
                  >
                    <div className="skeleton-fa size-5 rounded-full opacity-70 md:size-6" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${ym.jy}-${ym.jm}`}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 14 }}
                transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
                className="border-t border-line md:border-t-0"
              >
                <div className="grid grid-cols-7" role="grid" aria-label={`تقویم ${monthTitle}`}>
                  {/* weekday header */}
                  {FA_WEEKDAYS.map((w, i) => (
                    <div
                      key={w}
                      role="columnheader"
                      className={cn(
                        "border-b border-line bg-cream/60 py-2.5 text-center text-[10.5px] font-semibold text-smoke dark:bg-ink/20 md:py-3 md:text-[11px]",
                        i === 6 && "text-warn",
                      )}
                    >
                      <span className="md:hidden" aria-hidden="true">
                        {FA_WEEKDAYS_SHORT[i]}
                      </span>
                      <span className="hidden md:inline">{w}</span>
                    </div>
                  ))}

                  {grid.map((cell, idx) => {
                    const { jy, jm, jd } = cell;
                    const isFriday = idx % 7 === 6;
                    const isToday = !cell.outside && isCurrentMonth && jd === today.jd;
                    const isLastRow = idx >= grid.length - 7;
                    const dayKey = jy * 10000 + jm * 100 + jd;
                    // 8-d — این روز شروع/پایان سفر است؟ (یک روز می‌تواند هم اعزام و هم بازگشت باشد)
                    const startsTrip = cell.outside ? undefined : tripMarks.start.get(dayKey);
                    const endsTrip = cell.outside ? undefined : tripMarks.end.get(dayKey);
                    const cellEntries = cell.outside ? [] : (dayEntries.get(dayKey) ?? []);
                    interface CellChip { key: string; entry: DayEntry; isDeparture: boolean; dayNo: number; title: string; dayText: string }
                    const cellChips: CellChip[] = [];
                    for (const e of cellEntries) {
                      if (e.isDeparture) {
                        cellChips.push({ key: `${e.p.slug}-title`, entry: e, isDeparture: true, dayNo: 1, title: e.p.title, dayText: e.dayTitle });
                      } else {
                        cellChips.push({ key: `${e.p.slug}-d${e.dayNo}`, entry: e, isDeparture: false, dayNo: e.dayNo, title: "", dayText: e.dayTitle });
                      }
                    }
                    const hasContent = cellChips.length > 0 || !!startsTrip || !!endsTrip;

                    const renderChip = (c: CellChip) => {
                      const ended = isEndedProgram(c.entry.p);
                      const past = faDateParts(c.entry.iso)?.past ?? false;
                      const color = difficultyColor(c.entry.p.difficulty);
                      // نوار لهجه‌ای ابتدای چیپ + ستون متن
                      const edge = color.dot.replace("bg-", "border-");
                      return (
                        <a
                          key={c.key}
                          href={`/programs/${c.entry.p.slug}`}
                          title={
                            c.isDeparture
                              ? `${c.title}${c.dayText ? ` — روز ${toFa(1)}: ${c.dayText}` : ""} — ${ended ? "اتمام برنامه" : c.entry.p.status}`
                              : `${c.entry.p.title} — روز ${toFa(c.dayNo)}: ${c.dayText} — ${ended ? "اتمام برنامه" : c.entry.p.status}`
                          }
                          className={cn(
                            "relative z-10 flex flex-col gap-0.5 rounded-md border-s-[3px] px-1.5 py-1 transition-all duration-200",
                            ended
                              ? "border-line bg-ink/[0.06] text-smoke"
                              : cn(color.bg, edge, "text-ink/85"),
                            past && !ended && "opacity-45",
                            "hover:shadow-sm hover:brightness-[0.97] focus-visible:outline-2 focus-visible:outline-offset-1",
                          )}
                        >
                          {c.isDeparture && (
                            <span className="flex items-center gap-1 text-[10px] font-bold leading-snug lg:text-[11px]">
                              {ended ? (
                                <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />
                              ) : (
                                <CategoryIcon category={c.entry.p.category} className="size-3 shrink-0 opacity-80" aria-hidden="true" />
                              )}
                              <strong className="line-clamp-2 font-bold">{c.title}</strong>
                            </span>
                          )}
                          {c.dayText && (
                            <span
                              className={cn(
                                "line-clamp-2 text-[9px] leading-[1.9] lg:text-[10px]",
                                ended ? "opacity-85" : "text-ink/60",
                              )}
                            >
                              {c.isDeparture ? `روز ${toFa(1)}: ${c.dayText}` : `روز ${toFa(c.dayNo)}: ${c.dayText}`}
                            </span>
                          )}
                          {ended && <span className="text-[8px] font-bold">اتمام برنامه</span>}
                        </a>
                      );
                    };

                    return (
                      <div
                        key={`${jy}-${jm}-${jd}`}
                        role="gridcell"
                        aria-label={`${toFa(jd)} ${FA_MONTHS[jm - 1]} ${toFa(jy)}`}
                        className={cn(
                          "group/cell relative flex min-h-[56px] flex-col border-l border-line p-1 transition-colors md:min-h-[118px] md:p-2.5",
                          "[&:nth-child(7n)]:border-l-0",
                          !isLastRow && "border-b",
                          cell.outside ? "bg-sand/50 dark:bg-ink/10" : "bg-card",
                          isToday && "ring-1 ring-inset ring-sun/80",
                        )}
                      >
                        {/* لایه‌های رنگی — ثابت تا کلاس‌های bg با هم تداخل نکنند */}
                        {isFriday && !cell.outside && !isToday && (
                          <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-warn-tint/20 dark:bg-warn/5" />
                        )}
                        {isToday && <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-sun/10" />}
                        {!cell.outside && hasContent && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-forest-tint/0 transition-colors duration-200 group-hover/cell:bg-forest-tint/40"
                          />
                        )}

                        {/* day-top — شماره روز + برچسب امروز */}
                        <div className="relative z-10 mb-1 flex items-center justify-between gap-1 md:mb-2">
                          <span
                            className={cn(
                              "grid size-6 place-items-center text-[12px] font-semibold tabular-fa md:text-[13px]",
                              isToday
                                ? "rounded-full bg-sun font-extrabold text-ink-on-sun shadow-sm"
                                : isFriday
                                  ? "text-warn"
                                  : "text-ink/70",
                              cell.outside && !isToday && "opacity-40",
                            )}
                          >
                            {toFa(jd)}
                          </span>
                          {isToday && <span className="hidden text-[8px] font-bold text-sun-deep md:inline">امروز</span>}
                        </div>

                        {/* 8-d — نشان اعزام/بازگشت (گوشهٔ پایانِ خانه؛ در موبایل فقط آیکن) */}
                        {(startsTrip || endsTrip) && (
                          <div className="absolute top-1 left-1 z-20 flex items-center gap-0.5 md:top-1.5 md:left-1.5 md:flex-col md:items-start md:gap-1">
                            {startsTrip && (
                              <span
                                title="اعزام"
                                className="inline-flex items-center gap-0.5 rounded-full border border-sun/50 bg-white/90 px-1 text-[9.5px] font-bold leading-[15px] text-sun-deep shadow-sm dark:bg-ink/70"
                              >
                                <Flag aria-hidden="true" className="size-2.5 shrink-0 md:size-3" />
                                <span className="hidden md:inline">اعزام</span>
                              </span>
                            )}
                            {startsTrip && startsTrip.some((p) => p.status === "تکمیل ظرفیت") && (
                              <span
                                title="تکمیل ظرفیت"
                                className="hidden items-center gap-0.5 rounded-full border border-bad/40 bg-white/90 px-1 text-[9.5px] font-bold leading-[15px] text-bad shadow-sm dark:bg-ink/70 md:inline-flex"
                              >
                                <Users aria-hidden="true" className="size-2.5 shrink-0 md:size-3" />
                                تکمیل ظرفیت
                              </span>
                            )}
                            {endsTrip && (
                              <span
                                title="بازگشت"
                                className="inline-flex items-center gap-0.5 rounded-full border border-forest/30 bg-white/90 px-1 text-[9.5px] font-bold leading-[15px] text-forest-ink shadow-sm dark:bg-ink/70"
                              >
                                <Undo2 aria-hidden="true" className="size-2.5 shrink-0 md:size-3" />
                                <span className="hidden md:inline">بازگشت</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* موبایل — نقطه‌های رنگی برنامه‌ها + شمارندهٔ بیشتر */}
                        {cellChips.length > 0 && (
                          <div className="relative z-10 mt-auto flex items-center justify-center gap-1 md:hidden">
                            {cellChips.slice(0, 3).map((c) => {
                              const ended = isEndedProgram(c.entry.p);
                              const past = faDateParts(c.entry.iso)?.past ?? false;
                              return (
                                <span
                                  key={c.key}
                                  className={cn(
                                    "size-1.5 rounded-full",
                                    ended ? "bg-smoke/50" : difficultyColor(c.entry.p.difficulty).dot,
                                    past && !ended && "opacity-45",
                                  )}
                                />
                              );
                            })}
                            {cellChips.length > 3 && (
                              <span className="text-[8px] font-bold leading-none text-smoke">+{toFa(cellChips.length - 3)}</span>
                            )}
                          </div>
                        )}

                        {/* دسکتاپ — چیپ‌های کامل */}
                        {cellChips.length > 0 && (
                          <div className="relative z-10 mt-auto hidden flex-col gap-1 md:flex">
                            {cellChips.slice(0, 3).map((c) => renderChip(c))}
                            {cellChips.length > 3 && (
                              <button
                                type="button"
                                onClick={() => openDaySheet(cell, dayKey)}
                                aria-haspopup="dialog"
                                className="cursor-pointer px-1 text-right text-[10px] font-medium text-smoke transition-colors hover:text-forest-ink"
                              >
                                +{toFa(cellChips.length - 3)} مورد دیگر
                              </button>
                            )}
                          </div>
                        )}

                        {/* لمس کل خانه در موبایل — کشوی روز */}
                        {hasContent && (
                          <button
                            type="button"
                            onClick={() => openDaySheet(cell, dayKey)}
                            aria-label={`نمایش برنامه‌های ${toFa(jd)} ${FA_MONTHS[jm - 1]}`}
                            aria-haspopup="dialog"
                            className="absolute inset-0 z-30 cursor-pointer rounded-none focus-visible:outline-2 focus-visible:-outline-offset-2 md:hidden"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>
          )}

          {/* legend — نوار راهنمای پایین جدول */}
          <footer className="flex flex-col gap-2.5 border-t border-line px-4 py-3 text-[11px] text-smoke md:flex-row md:items-center md:justify-between md:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {[
                { label: "آسان", dot: "bg-ok" },
                { label: "متوسط", dot: "bg-sun" },
                { label: "دشوار", dot: "bg-warn" },
                { label: "فنی", dot: "bg-bad" },
              ].map((l) => (
                <span key={l.label} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-1.5 rounded-full", l.dot)} />
                  {l.label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full border-2 border-sun bg-sun/15" />
                امروز
              </span>
              <span aria-hidden="true" className="hidden h-3 w-px bg-line md:inline-block" />
              <span className="inline-flex items-center gap-1 text-sun-deep">
                <Flag className="size-3" aria-hidden="true" />
                اعزام
              </span>
              <span className="inline-flex items-center gap-1 text-forest-ink">
                <Undo2 className="size-3" aria-hidden="true" />
                بازگشت
              </span>
            </div>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1">
                <Mountain className="size-3.5" aria-hidden="true" />
                کوهنوردی
              </span>
              <span className="inline-flex items-center gap-1">
                <Tent className="size-3.5" aria-hidden="true" />
                طبیعت‌گردی
              </span>
            </div>
          </footer>
        </section>

        {/* ── فهرست اعزام‌های این ماه ── */}
        <section id="month-list" className="scroll-mt-28">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <span className="inline-flex select-none items-center gap-2 text-[12px] font-bold text-lake">
                <span aria-hidden="true" className="h-[2px] w-6 rounded-full bg-lake/80" />
                برنامه‌ریزی ماه
              </span>
              <h2 className="mt-2 text-[24px] leading-snug text-forest-ink md:text-[28px]">
                اعزام‌های {monthTitle}
              </h2>
              <p className="mt-1 text-[13px] text-smoke md:text-[15px]">
                {monthPrograms.length > 0
                  ? "برای مشاهدهٔ جزئیات و ثبت‌نام، روی برنامه بزنید."
                  : "چشم‌انداز ماه‌های بعد را از فلش‌های بالای تقویم ببینید."}
              </p>
            </div>
            {monthPrograms.length > 0 && (
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-[11px] font-bold text-forest-ink shadow-sm sm:inline-flex">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {toFa(monthPrograms.length)} برنامه
              </span>
            )}
          </div>

          {monthPrograms.length === 0 ? (
            <div className="relative overflow-hidden rounded-2xl border border-dashed border-line bg-card px-6 py-10 text-center">
              <div
                aria-hidden="true"
                className="absolute -top-10 left-1/2 size-40 -translate-x-1/2 rounded-full bg-sun/10 blur-2xl"
              />
              <div className="relative mx-auto grid size-14 place-items-center rounded-full bg-forest-tint text-forest-ink">
                <CalendarDays className="size-6" aria-hidden="true" />
              </div>
              <p className="relative mt-3 font-bold text-forest-ink">در {monthTitle} اعزامی نداریم</p>
              <p className="relative mt-1 text-[13px] text-smoke">ماه بعد را ببینید یا به نزدیک‌ترین اعزام برگردید.</p>
              <div className="relative mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualYm(shiftMonth(ym, 1))}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-4 text-[12px] font-bold text-ink/75 transition-colors hover:bg-forest-tint hover:text-forest-ink"
                >
                  ماه بعد
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                </button>
                {next && (
                  <button
                    type="button"
                    onClick={() => setManualYm(null)}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-forest px-4 text-[12px] font-bold text-white transition-colors hover:bg-forest-deep"
                  >
                    <CalendarClock className="size-3.5" aria-hidden="true" />
                    نزدیک‌ترین اعزام
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {monthPrograms.map((p) => {
                const d = faDateParts(p.startISO);
                const past = d?.past ?? false;
                const ended = past || isEndedProgram(p);
                const color = difficultyColor(p.difficulty);
                return (
                  <Link
                    key={p.slug}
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
                          {faWeekdayDate(p.startISO)}
                        </span>
                        {ended ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-ink/[0.06] px-1.5 py-0.5 text-[9.5px] font-bold text-smoke">
                            <CheckCircle2 className="size-2.5 shrink-0" aria-hidden="true" />
                            اتمام
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1.5 py-0.5 text-[9.5px] font-bold text-ink/70">
                            <span className={cn("size-1.5 rounded-full", STATUS_DOT[p.status] ?? "bg-smoke")} />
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
                        <span className="ms-auto whitespace-nowrap text-[13px] font-extrabold tabular-fa text-forest-ink">
                          {faPrice(p.priceMember)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </UnderHeroFrame>

      {/* ── کشوی پایین‌کش: برنامه‌های یک روز (موبایل و «بیشتر» دسکتاپ) ── */}
      <Drawer open={!!openDay} onOpenChange={(open) => !open && setOpenDay(null)}>
        <DrawerContent className="border-line bg-card data-[vaul-drawer-direction=bottom]:rounded-t-3xl data-[vaul-drawer-direction=bottom]:border-t">
          <div className="mx-auto w-full max-w-lg px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-1">
            <div className="flex items-start justify-between gap-3 pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-lake">{monthTitle}</p>
                <DrawerTitle className="mt-0.5 font-display text-[18px] font-extrabold leading-snug text-forest-ink">
                  {sheetDateLabel}
                </DrawerTitle>
                <DrawerDescription className="mt-1 text-[11.5px] text-smoke">
                  {toFa(sheetItems.length)} برنامه در این روز — برای جزئیات و ثبت‌نام انتخاب کنید.
                </DrawerDescription>
              </div>
              <DrawerClose asChild>
                <button
                  type="button"
                  aria-label="بستن"
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-line text-smoke transition-colors hover:bg-sand hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </DrawerClose>
            </div>

            <div className="scrollbar-slim max-h-[58vh] space-y-2 overflow-y-auto pe-1">
              {sheetItems.map((item) => {
                const ended = isEndedProgram(item.p);
                const label =
                  item.kind === "departure" ? "اعزام" : item.kind === "return" ? "بازگشت" : `روز ${toFa(item.dayNo)}`;
                const labelClass =
                  item.kind === "departure"
                    ? "bg-sun text-ink-on-sun"
                    : item.kind === "return"
                      ? "bg-lake-tint text-lake"
                      : "bg-forest-tint text-forest-ink";
                return (
                  <Link
                    key={`${item.p.slug}-${item.kind}-${item.dayNo}`}
                    href={`/programs/${item.p.slug}`}
                    onClick={() => setOpenDay(null)}
                    className="group flex items-center gap-3 rounded-xl border border-line bg-card p-2.5 transition-colors hover:border-forest/35 hover:bg-forest-tint/20"
                  >
                    <div className="relative size-14 shrink-0 overflow-hidden rounded-lg">
                      <Image
                        src={item.p.image || programFallbackImage(item.p.slug)}
                        alt=""
                        fill
                        className={cn("object-cover", ended && "grayscale")}
                        sizes="56px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[9px] font-bold", labelClass)}>{label}</span>
                        {item.kind === "day" && item.isReturn && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-lake-tint px-1.5 py-0.5 text-[9px] font-bold text-lake">
                            <Undo2 className="size-2.5 shrink-0" aria-hidden="true" />
                            بازگشت
                          </span>
                        )}
                        {ended && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-ink/[0.06] px-1.5 py-0.5 text-[9px] font-bold text-smoke">
                            <CheckCircle2 className="size-2.5 shrink-0" aria-hidden="true" />
                            اتمام
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 line-clamp-2 text-[12.5px] font-bold leading-snug transition-colors group-hover:text-forest-ink">
                        {item.p.title}
                      </h3>
                      {item.dayTitle && (
                        <p className="mt-0.5 line-clamp-1 text-[10.5px] text-smoke">{item.dayTitle}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <DifficultyBadge difficulty={item.p.difficulty} className="h-4 px-1.5 text-[9px]" />
                        <span className="text-[11px] font-extrabold tabular-fa text-forest-ink">{faPrice(item.p.priceMember)}</span>
                        {!ended && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1.5 py-0.5 text-[9px] font-bold text-ink/70">
                            <span className={cn("size-1.5 rounded-full", STATUS_DOT[item.p.status] ?? "bg-smoke")} />
                            {item.p.status}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronLeft className="size-4 shrink-0 text-smoke transition-colors group-hover:text-forest-ink" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <DrawerClose asChild>
                <button
                  type="button"
                  className="h-10 flex-1 cursor-pointer rounded-lg border border-line text-[12px] font-bold text-ink/70 transition-colors hover:bg-sand"
                >
                  بستن
                </button>
              </DrawerClose>
              <button
                type="button"
                onClick={goToMonthList}
                className="inline-flex h-10 flex-[1.7] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-forest text-[12px] font-bold text-white transition-colors hover:bg-forest-deep"
              >
                همه برنامه‌های ماه
                <ChevronLeft className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
