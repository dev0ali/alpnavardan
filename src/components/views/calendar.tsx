"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { useMemo, useSyncExternalStore, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, Users, Mountain, ArrowLeft, MapPin, Tent, Flag, Undo2, CheckCircle2 } from "lucide-react";
import { Countdown } from "@/components/site/countdown";
import { DifficultyBadge } from "@/components/site/ui-bits";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { programFallbackImage } from "@/components/site/cards";
import {
  FA_MONTHS,
  FA_WEEKDAYS,
  difficultyColor,
  faDateParts,
  faPrice,
  faWeekdayDate,
  isoToJalali,
  jalaliGridMeta,
  toFa,
  todayJalali,
} from "@/lib/fa";
import { departureMs, isProgramCancelled, isProgramEnded } from "@/lib/status";
import { IMAGES } from "@/lib/images";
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

/** Category → calendar icon (C2): کوهنوردی = Mountain, طبیعت‌گردی = Tent. */
const CategoryIcon = ({ category, className }: { category: string; className?: string }) =>
  category.includes("طبیعت") ? <Tent className={className} /> : <Mountain className={className} />;

/** برنامهٔ اجراشده: تاریخ اعزامش گذشته یا وضعیتش «پایان یافته» است → نشان «اتمام برنامه». */
const isEndedProgram = (p: Program): boolean =>
  isProgramEnded(p) || p.status === "پایان یافته";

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

  const today = todayJalali();
  // Displayed month — user choice wins; before any navigation it follows the
  // nearest upcoming departure once data arrives (derived, no sync effect).
  const [manualYm, setManualYm] = useState<Ym | null>(null);
  const ym: Ym = manualYm ?? (next ? { jy: next.d!.jy, jm: next.d!.jm } : { jy: today.jy, jm: today.jm });
  const isCurrentMonth = ym.jy === today.jy && ym.jm === today.jm;

  // شاسی عین رفرنس: هفته‌های کامل — روزهای ماه قبل/بعد هم رندر می‌شوند (کمرنگ)، نه خانه خالی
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

  const minPrice = monthPrograms.length ? Math.min(...monthPrograms.map((p) => p.priceMember)) : null;
  const monthTitle = `${FA_MONTHS[ym.jm - 1]} ${toFa(ym.jy)}`;

  return (
    <div>
      <PageBreadcrumb items={[HOME_CRUMB, { label: "تقویم سفرها" }]} />
      {/* ── هیرو — عین رفرنس: عکس مرجع + آیکون تقویم بالای تیتر + خط طلایی زیر متن ── */}
      <section className="relative h-[264px] overflow-hidden">
        <Image
          src={IMAGES.calendarHero}
          alt="قله دماوند در سپیده‌دم"
          fill
          priority
          className="object-cover object-[center_30%]"
          sizes="100vw"
        />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10 mx-auto flex h-full max-w-[1200px] flex-col items-center justify-center px-4 text-center md:px-6">
          <CalendarDays className="mb-3 size-7 text-sun" aria-hidden="true" />
          <h1 className="font-display text-[29px] md:text-[37px] font-extrabold leading-[1.5] text-white drop-shadow-md">
            تقویم برنامه سفر
          </h1>
          <p className="mt-3 max-w-md text-[11px] md:text-[13px] leading-7 text-white/85">
            نگاهی ماهانه به اعزام‌های گروه — برنامه‌ریزی کنید و جای خود را رزرو کنید
          </p>
          <span className="mt-6 h-[3px] w-10 rounded-full bg-sun" aria-hidden="true" />
        </div>
      </section>

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-10 space-y-10">
        {/* ── نزدیک‌ترین اعزام + شمارش معکوس ── */}
        {next && (
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-forest to-forest-deep text-white p-6 md:p-8 shadow-card"
          >
            <div aria-hidden="true" className="absolute -left-16 -top-20 size-64 rounded-full bg-sun/10 blur-3xl" />
            <div className="relative flex flex-wrap items-center gap-6 lg:flex-nowrap lg:gap-10">
              <div className="flex-1 min-w-[240px]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sun text-ink-on-sun text-xs font-bold px-3 py-1">
                  <CalendarDays className="size-3.5" />
                  نزدیک‌ترین اعزام
                </span>
                <h2 className="font-display text-2xl md:text-3xl leading-snug mt-3">{next.p.title}</h2>
                <p className="text-white/80 text-sm mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Mountain className="size-4" />
                    {next.p.cityRegion || next.p.peakName} · {next.p.province}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-4" />
                    {faWeekdayDate(next.p.startISO)} — {next.d!.yearLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-4" />
                    {toFa(Math.max(0, next.p.capacity - next.p.booked))} جای مانده
                  </span>
                </p>
              </div>
              <div className="flex flex-col items-start lg:items-center gap-4">
                <Countdown iso={next.p.startISO} />
                <Link
                  href={`/programs/${next.p.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sun hover:bg-sun-deep text-ink-on-sun font-bold h-11 leading-[2.75rem] px-6 transition-colors shadow-card"
                >
                  ثبت‌نام در این برنامه
                  <ArrowLeft className="size-4" />
                </Link>
              </div>
            </div>
          </motion.section>
        )}

        {/* ── تقویم ماه — شاسی عین رفرنس: تولبار + جدول بدون فاصله با بوردر مشترک + نوار راهنما ── */}
        <section className="bg-card rounded-2xl border border-line shadow-card overflow-hidden">
          {/* toolbar — آیکون‌باکس ماه + تیتر، دکمه امروز + فلش‌ها */}
          <header className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6 md:py-5">
            <div className="flex items-center gap-3">
              <span className="grid place-items-center size-9 md:size-11 rounded-lg bg-forest-tint text-forest-ink shrink-0" aria-hidden="true">
                <CalendarDays className="size-4 md:size-5" />
              </span>
              <div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.h2
                    key={monthTitle}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="font-display text-xl md:text-[22px] font-extrabold text-forest-ink leading-snug"
                  >
                    {monthTitle}
                  </motion.h2>
                </AnimatePresence>
                <p className="text-[10px] md:text-xs text-smoke mt-0.5">
                  {monthPrograms.length > 0 ? (
                    <>
                      {toFa(monthPrograms.length)} اعزام در این ماه
                      {minPrice !== null && <> · ارزان‌ترین از {faPrice(minPrice)}</>}
                    </>
                  ) : (
                    "در این ماه اعزامی ثبت نشده است"
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 md:gap-3">
              <button
                onClick={() => setManualYm({ jy: today.jy, jm: today.jm })}
                className="h-9 rounded-md border border-line bg-card px-4 text-[11px] font-bold text-ink/70 shadow-sm hover:bg-forest-tint hover:text-forest-ink transition-colors"
              >
                امروز
              </button>
              <div className="flex items-center rounded-md border border-line overflow-hidden">
                <button
                  onClick={() => setManualYm((m) => shiftMonth(m ?? today, -1))}
                  aria-label="ماه قبل"
                  className="size-9 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors border-l border-line"
                >
                  <ChevronRight className="size-4" />
                </button>
                <button
                  onClick={() => setManualYm((m) => shiftMonth(m ?? today, +1))}
                  aria-label="ماه بعد"
                  className="size-9 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors"
                >
                  <ChevronLeft className="size-4" />
                </button>
              </div>
            </div>
          </header>

          {/* grid — شاسی عین رفرنس: جدول بدون فاصله با بوردر مشترک + اسکرول افقی در موبایل */}
          {isLoading ? (
            <div className="overflow-x-auto border-t border-line" aria-hidden="true">
              <div className="grid min-w-[700px]" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
                {Array.from({ length: 42 }).map((_, i) => (
                  <div key={i} className="min-h-[108px] border-b border-l border-line p-2.5">
                    <div className="skeleton-fa size-6 rounded-full opacity-70" />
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
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="overflow-x-auto border-t border-line"
              >
                <div
                  className="grid min-w-[700px]"
                  style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}
                  role="grid"
                  aria-label={`تقویم ${monthTitle}`}
                >
                  {/* weekday header */}
                  {FA_WEEKDAYS.map((w, i) => (
                    <div
                      key={w}
                      role="columnheader"
                      className={cn(
                        "border-b border-line bg-cream/60 py-3 text-center text-[11px] font-semibold text-smoke dark:bg-ink/20",
                        i === 6 && "text-warn"
                      )}
                    >
                      {w}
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
                  // لیبل‌های این روز — مدل نوشتاری رفرنس: هر رخداد «یک» چیپ است:
                  // اعزام = «عنوان برنامه» (بولد، با آیکن دسته کنارش) + «روز ۱: تیتر روز اول»؛
                  // روزهای بعد = «روز N: تیتر همان روز». نشان‌های اعزام/بازگشت
                  // گوشهٔ خانه سر جایشان می‌مانند و داخل متن تکرار نمی‌شوند.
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
                  const renderChip = (c: CellChip) => {
                    const ended = isEndedProgram(c.entry.p);
                    const past = faDateParts(c.entry.iso)?.past ?? false;
                    const color = difficultyColor(c.entry.p.difficulty);
                    // نوار لهجه‌ای راست + ستون متن — عین ایونت رفرنس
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
                          "flex flex-col gap-0.5 rounded border-r-2 px-1.5 py-1 transition hover:brightness-95",
                          ended
                            ? "border-line bg-ink/8 text-smoke"
                            : cn(color.bg, color.text, edge),
                          past && !ended && "opacity-45"
                        )}
                      >
                        {c.isDeparture && (
                          <span className="flex items-center gap-1 text-[10px] md:text-[11px] font-bold leading-snug">
                            {ended ? (
                              <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <CategoryIcon category={c.entry.p.category} className="size-3 shrink-0 opacity-80" aria-hidden="true" />
                            )}
                            <strong className="line-clamp-2 font-bold">{c.title}</strong>
                          </span>
                        )}
                        {c.dayText && (
                          <span className="line-clamp-2 text-[9px] md:text-[10px] leading-[1.9] opacity-85">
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
                        "relative min-h-[108px] border-l border-line p-2 md:p-2.5 transition-colors",
                        "[&:nth-child(7n)]:border-l-0",
                        !isLastRow && "border-b",
                        cell.outside ? "bg-sand/50 dark:bg-ink/10" : "bg-card",
                        isToday && "bg-sun-tint/40 ring-1 ring-inset ring-sun"
                      )}
                    >
                      {/* day-top — شماره روز + برچسب امروز (عین رفرنس) */}
                      <div className="mb-2 flex h-6 items-center gap-1.5">
                        <span
                          className={cn(
                            "grid size-6 place-items-center text-[13px] font-semibold tabular-fa",
                            isToday
                              ? "rounded-full bg-sun font-extrabold text-ink-on-sun"
                              : isFriday
                                ? "text-warn"
                                : "text-ink/70",
                            cell.outside && !isToday && "opacity-45"
                          )}
                        >
                          {toFa(jd)}
                        </span>
                        {isToday && <span className="text-[8px] font-bold text-sun-deep">امروز</span>}
                      </div>
                      {/* 8-d — نشان اعزام/بازگشت (گوشهٔ چپِ خانه؛ در موبایل فقط آیکن) */}
                      {(startsTrip || endsTrip) && (
                        <div className="absolute top-1.5 left-1.5 z-10 flex flex-col items-start gap-0.5">
                          <div className="flex items-center gap-0.5">
                            {startsTrip && (
                              <span
                                title="اعزام"
                                className="inline-flex items-center gap-0.5 rounded-full border border-sun/50 bg-white/85 px-1 text-[9.5px] font-bold leading-[15px] text-sun-deep shadow-sm"
                              >
                                <Flag aria-hidden="true" className="size-2.5 shrink-0 md:size-3" />
                                <span className="hidden md:inline">اعزام</span>
                              </span>
                            )}
                            {(startsTrip ?? []).some((p) => p.status === "تکمیل ظرفیت") && (
                              <span
                                title="تکمیل ظرفیت"
                                className="inline-flex items-center gap-0.5 rounded-full border border-bad/40 bg-white/85 px-1 text-[9.5px] font-bold leading-[15px] text-bad shadow-sm"
                              >
                                <Users aria-hidden="true" className="size-2.5 shrink-0 md:size-3" />
                                <span className="hidden md:inline">تکمیل ظرفیت</span>
                              </span>
                            )}
                          </div>
                          {endsTrip && (
                            <span
                              title="بازگشت"
                              className="inline-flex items-center gap-0.5 rounded-full border border-forest/30 bg-white/85 px-1 text-[9.5px] font-bold leading-[15px] text-forest-ink shadow-sm"
                            >
                              <Undo2 aria-hidden="true" className="size-2.5 shrink-0 md:size-3" />
                              <span className="hidden md:inline">بازگشت</span>
                            </span>
                          )}
                        </div>
                      )}
                      {/* events */}
                      {cellChips.length > 0 && (
                        <div className="mt-auto flex flex-col gap-1">
                          {cellChips.slice(0, 3).map((c) => renderChip(c))}
                          {cellChips.length > 3 && (
                            <span className="px-1 text-[10px] text-smoke">+{toFa(cellChips.length - 3)} مورد</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                </div>
              </motion.div>
            </AnimatePresence>
          )}

          {/* legend — نوار راهنمای پایین جدول (عین رفرنس) */}
          <footer className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-line px-4 md:px-6 py-3 text-[11px] text-smoke">
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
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
            </span>
            <span className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1">
                <Mountain className="size-3.5" />
                کوهنوردی
              </span>
              <span className="inline-flex items-center gap-1">
                <Tent className="size-3.5" />
                طبیعت‌گردی
              </span>
            </span>
          </footer>
        </section>

        {/* ── فهرست اعزام‌های این ماه ── */}
        <section>
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="shrink-0 h-7 w-1.5 rounded-full bg-gradient-to-b from-forest to-sun" />
                <h2 className="text-[24px] md:text-[28px] text-forest-ink leading-snug">اعزام‌های {monthTitle}</h2>
              </div>
              <p className="text-smoke text-[15px] mt-1 pr-[18px]">
                {monthPrograms.length > 0
                  ? "برای مشاهدهٔ جزئیات و ثبت‌نام، روی برنامه بزنید."
                  : "چشم‌انداز ماه‌های بعد را از فلش‌های بالای تقویم ببینید."}
              </p>
            </div>
          </div>

          {monthPrograms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-card/60 p-8 text-center text-sm text-smoke">
              <CalendarDays className="size-8 mx-auto text-smoke/50 mb-3" aria-hidden="true" />
              در {monthTitle} اعزامی نداریم؛ نزدیک‌ترین اعزام در تقویم مشخص شده است.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {monthPrograms.map((p) => {
                const d = faDateParts(p.startISO);
                const past = d?.past ?? false;
                const ended = past || isEndedProgram(p);
                return (
                  <Link
                    key={p.slug}
                    href={`/programs/${p.slug}`}
                    className={cn(
                      "group bg-card rounded-xl border border-line p-3.5 flex items-center gap-4 hover:border-forest/40 hover:shadow-card transition-all",
                      past && "opacity-60"
                    )}
                  >
                    <div className="relative w-20 h-14 rounded-lg overflow-hidden shrink-0">
                      <Image src={p.image || programFallbackImage(p.slug)} alt={p.title} fill className="object-cover transition-transform duration-500 group-hover:scale-105" sizes="80px" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-[14.5px] leading-snug group-hover:text-forest-ink transition-colors line-clamp-1">
                        {p.title}
                      </h3>
                      <p className="text-xs text-smoke mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <CategoryIcon category={p.category} className="size-3.5" />
                          {faWeekdayDate(p.startISO)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" />
                          {p.province}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <DifficultyBadge difficulty={p.difficulty} />
                      <span className="text-[13px] font-extrabold text-forest-ink tabular-fa whitespace-nowrap">{faPrice(p.priceMember)}</span>
                      {ended ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-ink/8 border border-line px-1.5 py-0.5 text-[10px] font-bold text-smoke whitespace-nowrap">
                          <CheckCircle2 className="size-2.5 shrink-0" aria-hidden="true" />
                          اتمام برنامه
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-ok whitespace-nowrap">{p.status}</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
