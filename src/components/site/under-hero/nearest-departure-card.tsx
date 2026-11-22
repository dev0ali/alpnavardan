"use client";

/* ═══════════════════════════════════════════════════════════════════════════
   کارت «نزدیک‌ترین اعزام» — هم‌خانوادهٔ باکس زیر هیرو
   ───────────────────────────────────────────────────────────────────────────
   کارت سرمه‌ای روی لبهٔ هیرو می‌نشیند و اطلاعات نزدیک‌ترین اعزام را با
   شمارش معکوس نشان می‌دهد. اگر اعزامی در پیش نباشد، همان قاب می‌ماند ولی
   داده‌های برنامه حذف می‌شوند و فقط پیام خالی‌بودن نمایش داده می‌شود.
   ═══════════════════════════════════════════════════════════════════════════ */

import Image from "next/image";
import { motion } from "framer-motion";
import { CalendarDays, Clock, Mountain, Users, ArrowLeft, Tent } from "lucide-react";
import { AppLink as Link } from "@/components/site/app-link";
import { Countdown } from "@/components/site/countdown";
import { programFallbackImage } from "@/components/site/cards";
import { cardThumbSrc } from "@/lib/media-preview";
import { cn } from "@/lib/utils";
import { difficultyColor, faDateParts, faWeekdayDate, toFa } from "@/lib/fa";
import type { Program } from "@/lib/types";

/** Category → calendar icon (C2): کوهنوردی = Mountain, طبیعت‌گردی = Tent. */
export const CategoryIcon = ({ category, className }: { category: string; className?: string }) =>
  category.includes("طبیعت") ? <Tent className={className} /> : <Mountain className={className} />;

const motionProps = {
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const },
};

export function NearestDepartureCard({
  program,
  loading = false,
  className,
}: {
  /** نزدیک‌ترین اعزام؛ null = هیچ اعزامی در پیش نیست */
  program: Program | null;
  /** در حال گرفتن داده — قاب با اسکلت می‌ماند تا پیام «اعزامی نیست» الکی نلرزد */
  loading?: boolean;
  className?: string;
}) {
  // ── حالت خالی: قاب می‌ماند، داده‌ها حذف می‌شوند ──
  if (!program) {
    return (
      <motion.section
        {...motionProps}
        className={cn(
          "relative overflow-hidden rounded-2xl bg-gradient-to-l from-forest to-forest-deep text-white shadow-atlas-lift",
          className
        )}
      >
        <div aria-hidden="true" className="absolute -left-16 -top-20 size-64 rounded-full bg-sun/10 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-24 right-1/4 size-56 rounded-full bg-lake/10 blur-3xl" />
        <div className="relative flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:gap-4 sm:p-6 lg:p-7">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold text-white/85 backdrop-blur-sm">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            نزدیک‌ترین اعزام
          </span>
          {loading ? (
            <div className="w-full max-w-xs space-y-2 py-1" aria-hidden="true">
              <div className="h-3 w-2/3 animate-pulse rounded-full bg-white/15" />
              <div className="h-3 w-2/5 animate-pulse rounded-full bg-white/10" />
            </div>
          ) : (
            <>
              <p className="text-[13px] text-white/75">در حال حاضر اعزامی در تقویم ثبت نشده است.</p>
              <Link
                href="/programs"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-4 text-[12px] font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/20 sm:ms-auto"
              >
                مشاهده برنامه‌ها
                <ArrowLeft className="size-3.5" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </motion.section>
    );
  }

  const date = faDateParts(program.startISO);
  const remainingSeats = Math.max(0, program.capacity - program.booked);
  const isFull = program.status === "تکمیل ظرفیت";
  const bookedPct =
    program.capacity > 0 ? Math.min(100, Math.round((program.booked / program.capacity) * 100)) : 0;

  return (
    <motion.section
      {...motionProps}
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-l from-forest to-forest-deep text-white shadow-atlas-lift",
        className
      )}
    >
      {/* عکس برنامه در سمت چپ (دسکتاپ) — با گرادیان به پس‌زمینهٔ سرمه‌ای محو می‌شود */}
      <div aria-hidden="true" className="absolute inset-y-0 left-0 hidden w-2/5 lg:block">
        <Image
          src={cardThumbSrc(program.image || programFallbackImage(program.slug))}
          alt=""
          fill
          className="object-cover opacity-40"
          sizes="40vw"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-forest via-forest/75 to-transparent" />
      </div>
      <div aria-hidden="true" className="absolute -left-16 -top-20 size-64 rounded-full bg-sun/10 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-24 right-1/4 size-56 rounded-full bg-lake/10 blur-3xl" />

      <div className="relative flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center lg:gap-10 lg:p-8">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun shadow-sm">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            نزدیک‌ترین اعزام
          </span>
          <h2 className="mt-3 font-display text-[22px] leading-snug md:text-3xl">{program.title}</h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 backdrop-blur-sm">
              <span className={cn("size-1.5 rounded-full", difficultyColor(program.difficulty).dot)} />
              {program.difficulty}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 backdrop-blur-sm">
              <Clock className="size-3" aria-hidden="true" />
              {toFa(program.durationDays)} روز
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/90 backdrop-blur-sm">
              <CategoryIcon category={program.category} className="size-3" />
              {program.category}
            </span>
          </div>

          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <Mountain className="size-4 shrink-0" aria-hidden="true" />
              {program.cityRegion || program.peakName} · {program.province}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              {faWeekdayDate(program.startISO)} {toFa(date!.jy)}
            </span>
          </p>

          {/* ظرفیت — نوار نازک و خوانا */}
          <div className="mt-4 max-w-xs">
            <div className="flex items-center justify-between text-[11px] text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-3.5" aria-hidden="true" />
                {remainingSeats > 0 ? `${toFa(remainingSeats)} جای مانده` : "تکمیل ظرفیت"}
              </span>
              <span>ظرفیت {toFa(program.capacity)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-sun" style={{ width: `${bookedPct}%` }} />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-stretch gap-3 lg:items-center">
          <span className="text-[11px] font-bold text-white/70">شمارش معکوس تا اعزام</span>
          <Countdown
            iso={program.startISO}
            className="w-full justify-between [&>div]:min-w-0 [&>div]:flex-1 sm:w-auto sm:justify-start sm:[&>div]:flex-none"
          />
          <Link
            href={`/programs/${program.slug}`}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-6 font-bold shadow-card transition-colors",
              isFull
                ? "border border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
                : "bg-sun text-ink-on-sun hover:bg-sun-deep"
            )}
          >
            {isFull ? "مشاهده برنامه" : "ثبت‌نام در این برنامه"}
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </motion.section>
  );
}
