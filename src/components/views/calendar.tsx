"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, Users, Mountain, ArrowLeft, MapPin, Tent, Flag, Undo2, CheckCircle2 } from "lucide-react";
import { SectionHeaderlessHero } from "@/components/views/view-helpers";
import { Countdown } from "@/components/site/countdown";
import { DifficultyBadge } from "@/components/site/ui-bits";
import { PROGRAM_FALLBACK_IMAGE } from "@/lib/images";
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
  toFa,
  todayJalali,
} from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";
import { departureMs, isProgramCancelled, isProgramEnded } from "@/lib/status";
import { cn } from "@/lib/utils";
import type { Program } from "@/lib/types";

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
    queryFn: () => fetch("/api/programs?pageSize=24").then((r) => r.json() as Promise<{ items: Program[] }>),
  });
  // برنامه‌های لغوشده هرگز وارد تقویم نمی‌شوند — اولویت لغو بر تاریخ، حتی اگر
  // تاریخ اعزام فرا رسیده یا گذشته باشد.
  const programs = useMemo(
    () => (data?.items ?? []).filter((p) => !isProgramCancelled(p)),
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

  // C1/8-d — travel-day cover: every day from departure to return gets the trip tone
  const travelCover = useMemo(() => {
    const m = new Map<number, Set<string>>();
    for (const p of programs) {
      const start = p.startISO.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
      const c = difficultyColor(p.difficulty).dot; // e.g. bg-ok
      const end = tripEndISO(p);
      for (let iso = start; iso <= end; iso = addDaysISO(iso, 1)) {
        const jp = isoToJalali(iso);
        if (!jp) continue;
        const key = jp.jy * 10000 + jp.jm * 100 + jp.jd;
        const set = m.get(key) ?? new Set<string>();
        set.add(c);
        m.set(key, set);
      }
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
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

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

  const grid = useMemo(() => {
    const { firstWeekday, days } = jalaliGridMeta(ym.jy, ym.jm);
    const cells: (number | null)[] = [...Array(firstWeekday).fill(null)];
    for (let d = 1; d <= days; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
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
      <SectionHeaderlessHero
        title="تقویم برنامه سفر"
        subtitle="نگاهی ماهانه به اعزام‌های گروه — برنامه‌ریزی کنید و جای خود را رزرو کنید"
        imageKey="calendarHero"
      />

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

        {/* ── تقویم ماه ── */}
        <section className="bg-card rounded-2xl border border-line shadow-card overflow-hidden">
          {/* month nav */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 md:px-6">
            <div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.h2
                  key={monthTitle}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="font-display text-2xl md:text-[28px] text-forest-ink leading-none pt-1"
                >
                  {monthTitle}
                </motion.h2>
              </AnimatePresence>
              <p className="text-xs text-smoke mt-1.5">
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
            <div className="flex items-center gap-2">
              {!isCurrentMonth && (
                <button
                  onClick={() => setManualYm(todayJalali())}
                  className="h-10 rounded-lg border border-line px-3.5 text-sm font-medium text-forest-ink hover:bg-forest-tint transition-colors"
                >
                  برو به امروز
                </button>
              )}
              <div className="flex items-center rounded-lg border border-line overflow-hidden">
                <button
                  onClick={() => setManualYm((m) => shiftMonth(m ?? today, -1))}
                  aria-label="ماه قبل"
                  className="size-10 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors border-l border-line"
                >
                  <ChevronRight className="size-4.5" />
                </button>
                <button
                  onClick={() => setManualYm((m) => shiftMonth(m ?? today, +1))}
                  aria-label="ماه بعد"
                  className="size-10 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors"
                >
                  <ChevronLeft className="size-4.5" />
                </button>
              </div>
            </div>
          </header>

          {/* weekday header */}
          <div className="grid grid-cols-7 border-b border-line bg-cream/60 dark:bg-ink/20" role="row">
            {FA_WEEKDAYS.map((w, i) => (
              <div
                key={w}
                className={cn(
                  "py-2.5 text-center text-xs font-bold text-smoke",
                  i === 6 && "text-warn"
                )}
              >
                <span className="hidden sm:inline">{w}</span>
                <span className="sm:hidden" aria-label={w}>{FA_WEEKDAYS_SHORT[i]}</span>
              </div>
            ))}
          </div>

          {/* grid */}
          {isLoading ? (
            <div className="grid grid-cols-7 gap-1.5 p-3" aria-hidden="true">
              {Array.from({ length: 35 }).map((_, i) => (
                <div key={i} className="skeleton-fa min-h-[72px] rounded-lg opacity-70" />
              ))}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${ym.jy}-${ym.jm}`}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 14 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="grid grid-cols-7 gap-1 sm:gap-1.5 p-2 sm:p-3"
                role="grid"
                aria-label={`تقویم ${monthTitle}`}
              >
                {grid.map((day, idx) => {
                  if (day === null) return <div key={`pad-${idx}`} aria-hidden="true" />;
                  const isFriday = idx % 7 === 6;
                  const isToday = isCurrentMonth && day === today.jd;
                  const dayList = monthPrograms.filter((p) => {
                    const jp = isoToJalali(p.startISO);
                    return jp && jp.jd === day;
                  });
                  const hasPast = dayList.length > 0 && (faDateParts(dayList[0].startISO)?.past ?? false);
                  // C1 — this cell is inside a multi-day trip?
                  const dayKey = ym.jy * 10000 + ym.jm * 100 + day;
                  const cover = travelCover.get(dayKey);
                  const inTrip = (cover?.size ?? 0) > 0;
                  // 8-d — این روز شروع/پایان سفر است؟ (یک روز می‌تواند هم اعزام و هم بازگشت باشد)
                  const startsTrip = tripMarks.start.get(dayKey);
                  const endsTrip = tripMarks.end.get(dayKey);
                  // لیبل‌های این روز: اعزام (عنوان برنامه + تیتر روز اول) و روزهای بعدی روزشمار
                  const cellEntries = dayEntries.get(dayKey) ?? [];
                  // عنوان برنامه لیبل جداست و روز ۱ لیبل جدای دیگری زیر آن —
                  // با همان فونت و تراز بقیه روزها
                  interface CellChip { key: string; entry: DayEntry; kind: "title" | "day"; dayNo: number; text: string }
                  const cellChips: CellChip[] = [];
                  for (const e of cellEntries) {
                    if (e.isDeparture) {
                      cellChips.push({ key: `${e.p.slug}-title`, entry: e, kind: "title", dayNo: 1, text: e.p.title });
                      if (e.dayTitle) cellChips.push({ key: `${e.p.slug}-d1`, entry: e, kind: "day", dayNo: 1, text: e.dayTitle });
                    } else {
                      cellChips.push({ key: `${e.p.slug}-d${e.dayNo}`, entry: e, kind: "day", dayNo: e.dayNo, text: e.dayTitle });
                    }
                  }
                  return (
                    <div
                      key={day}
                      className={cn(
                        "relative rounded-lg border min-h-[76px] sm:min-h-[92px] p-1.5 flex flex-col gap-1 transition-colors",
                        isFriday && !inTrip ? "bg-sun-tint/40 border-sun/25" : "bg-background/40 border-line/70",
                        inTrip && (cover!.has("bg-bad")
                          ? "bg-bad-tint/60 border-bad/30"
                          : cover!.has("bg-warn")
                            ? "bg-warn-tint/60 border-warn/30"
                            : cover!.has("bg-sun")
                              ? "bg-sun-tint/70 border-sun/30"
                              : "bg-ok-tint/60 border-ok/30"),
                        isToday && "ring-2 ring-sun ring-offset-1 ring-offset-card",
                        "hover:border-forest/30"
                      )}
                    >
                      <span
                        className={cn(
                          "text-[13px] font-bold leading-none pt-0.5 px-1 w-fit tabular-fa",
                          isToday
                            ? "bg-sun text-ink-on-sun rounded-full px-2 py-0.5 text-[11px]"
                            : isFriday
                              ? "text-warn"
                              : "text-ink/80"
                        )}
                      >
                        {isToday ? "امروز" : toFa(day)}
                      </span>
                      {/* 8-d — نشان اعزام/بازگشت (گوشهٔ چپِ خانه؛ در موبایل فقط آیکن) */}
                      {(startsTrip || endsTrip) && (
                        <div className="absolute top-1 left-1 z-10 flex flex-col items-start gap-0.5">
                          {startsTrip && (
                            <span
                              title="اعزام"
                              className="inline-flex items-center gap-0.5 rounded-full border border-sun/50 bg-white/85 px-1 text-[9.5px] font-bold leading-[15px] text-sun-deep shadow-sm"
                            >
                              <Flag aria-hidden="true" className="size-2.5 shrink-0 sm:size-3" />
                              <span className="hidden sm:inline">اعزام</span>
                            </span>
                          )}
                          {endsTrip && (
                            <span
                              title="بازگشت"
                              className="inline-flex items-center gap-0.5 rounded-full border border-forest/30 bg-white/85 px-1 text-[9.5px] font-bold leading-[15px] text-forest-ink shadow-sm"
                            >
                              <Undo2 aria-hidden="true" className="size-2.5 shrink-0 sm:size-3" />
                              <span className="hidden sm:inline">بازگشت</span>
                            </span>
                          )}
                        </div>
                      )}
                      {/* chips — small screens: colored dots only */}
                      {cellEntries.length > 0 && (
                        <>
                          <div className="sm:hidden flex flex-wrap gap-1 mt-auto justify-start">
                            {dayList.slice(0, 4).map((p) => (
                              <button
                                key={p.slug}
                                onClick={() => navigate(`/programs/${p.slug}`)}
                                aria-label={p.title}
                                className={cn("size-2 rounded-full", difficultyColor(p.difficulty).dot, hasPast && "opacity-40")}
                              />
                            ))}
                          </div>
                          <div className="hidden sm:flex flex-col gap-1 mt-auto">
                            {cellChips.slice(0, 3).map((c) => {
                              const ended = isEndedProgram(c.entry.p);
                              const past = faDateParts(c.entry.iso)?.past ?? false;
                              const color = difficultyColor(c.entry.p.difficulty);
                              const label = c.kind === "title" ? c.text : `روز ${toFa(c.dayNo)}: ${c.text}`;
                              return (
                                <a
                                  key={c.key}
                                  href={`/programs/${c.entry.p.slug}`}
                                  title={
                                    c.kind === "title"
                                      ? `${c.text}${c.entry.dayTitle ? ` — روز ${toFa(1)}: ${c.entry.dayTitle}` : ""} — ${ended ? "اتمام برنامه" : c.entry.p.status}`
                                      : `${c.entry.p.title} — روز ${toFa(c.dayNo)}: ${c.text}`
                                  }
                                  className={cn(
                                    "group flex items-start gap-1 rounded-md px-1.5 py-1 leading-snug transition-colors",
                                    ended
                                      ? "bg-ink/8 text-smoke border border-line"
                                      : color.bg,
                                    !ended && color.text,
                                    !ended && c.entry.isDeparture && c.entry.p.status === "تکمیل ظرفیت" && "border border-dashed border-current/40",
                                    past ? "opacity-45" : "hover:brightness-95 hover:shadow-card"
                                  )}
                                >
                                  {c.kind === "title" ? (
                                    ended ? (
                                      <CheckCircle2 className="size-3 shrink-0 mt-0.5" aria-hidden="true" />
                                    ) : (
                                      <CategoryIcon category={c.entry.p.category} className="size-3 shrink-0 opacity-80 mt-0.5" />
                                    )
                                  ) : null}
                                  <span
                                    className={cn(
                                      "min-w-0 flex-1",
                                      c.kind === "title"
                                        ? "line-clamp-2 text-[10.5px] font-bold"
                                        : "line-clamp-2 text-[10px] font-normal"
                                    )}
                                  >
                                    {label}
                                  </span>
                                  {ended && <span className="shrink-0 text-[9px] font-bold">اتمام برنامه</span>}
                                </a>
                              );
                            })}
                            {cellChips.length > 3 && (
                              <span className="text-[10px] text-smoke px-1">+{toFa(cellChips.length - 3)} مورد</span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          )}

          {/* legend */}
          <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 md:px-6 py-3.5 text-xs text-smoke">
            {[
              { label: "آسان", dot: "bg-ok" },
              { label: "متوسط", dot: "bg-sun" },
              { label: "دشوار", dot: "bg-warn" },
              { label: "فنی", dot: "bg-bad" },
            ].map((l) => (
              <span key={l.label} className="inline-flex items-center gap-1.5">
                <span className={cn("size-2.5 rounded-full", l.dot)} />
                {l.label}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full border border-dashed border-smoke" />
              تکمیل ظرفیت
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 aria-hidden="true" className="size-3.5 text-smoke" />
              اتمام برنامه
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-sun/70" />
              امروز
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-sm bg-ok-tint border border-ok/30" />
              بازهٔ سفر (از حرکت تا بازگشت)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Flag aria-hidden="true" className="size-3.5 text-sun-deep" />
              اعزام
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Undo2 aria-hidden="true" className="size-3.5 text-forest-ink" />
              بازگشت
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mountain className="size-3.5" />
              کوهنوردی
              <Tent className="size-3.5 mr-2" />
              طبیعت‌گردی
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
                      <Image src={p.image || PROGRAM_FALLBACK_IMAGE} alt={p.title} fill className="object-cover transition-transform duration-500 group-hover:scale-105" sizes="80px" />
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
