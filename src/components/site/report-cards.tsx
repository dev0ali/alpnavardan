"use client";

/**
 * کارت‌های اختصاصی فهرست «گزارش سفرها» — الگوی سایت مرجع.
 *
 * سه لایه:
 *  1) نوار آمار (چهار کاشی) — روی لبهٔ پایین هیرو شناور است؛
 *  2) کارت ویژه (گزارش پین‌شده) — تمام‌عرض، تصویر در یک سو و پنل تیره در سوی دیگر؛
 *  3) شبکهٔ سه‌ستونهٔ کارت‌های فهرست — چیپ دسته/درجه روی کاور، لوکیشن، عنوان،
 *     چکیده و نوار متای فشرده (تاریخ | مدت | ارتفاع یا دسته).
 *
 * چرا کارت جدا و نه ReportCard عمومی؟ کارت عمومی برای بخش «آخرین گزارش‌های سفرها»
 * صفحهٔ اصلی می‌ماند؛ اینجا ریتم بصری با سایت مرجع هماهنگ شده است.
 */

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { ArrowLeft, CalendarDays, Clock3, Leaf, MapPin, Mountain, Pin, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { difficultyColor } from "@/lib/fa";
import type { Report } from "@/lib/types";

/* ── متادیتای مشترک کارت‌های گزارش ─────────────────────────
   دسته، لوکیشن، ارتفاع و درجهٔ سختی — از یک‌جا محاسبه می‌شود تا کارت ویژه و
   کارت شبکه‌ای دقیقاً یک روایت داشته باشند. */
export function reportMeta(report: Report) {
  const type = (report.type ?? "").trim() || "کوهنوردی";
  /** لوکیشن کارت: استان · منطقه؛ گزارش‌های قدیمیِ بدون لوکیشن → نام برنامه/قلهٔ مرتبط */
  const location = [report.province, report.cityRegion].filter(Boolean).join(" · ") || report.programTitle;
  /** ارتفاع فقط برای گزارش‌های کوهنوردی (طبق دسته‌بندی) */
  const altitude = type === "کوهنوردی" ? (report.stats?.altitude ?? "").trim() : "";
  return {
    type,
    location,
    altitude,
    difficulty: (report.difficulty ?? "").trim(),
    dateLabel: (report.dateLabel ?? "").trim(),
    durationLabel: (report.durationLabel ?? "").trim(),
    excerpt: (report.excerpt ?? "").trim(),
  };
}

/* ── کاشی آمار ───────────────────────────────────────────────
   آیکون کرم/کهربایی داخل مربع آبی کمرنگ (خواستهٔ کاربر). */
export function ReportStatTile({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-4 bg-card p-5">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lake-tint text-lake ring-1 ring-inset ring-lake/20">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-black leading-8 text-forest-ink tabular-fa">{value}</span>
        <span className="block truncate text-xs text-smoke">{label}</span>
      </span>
    </div>
  );
}

/* ── کارت ویژه (گزارش پین‌شده) ────────────────────────────────
   تمام‌عرض؛ تصویر در یک سو و پنل سرمه‌ای ثابت در سوی دیگر (متن روی سطح
   تیره می‌نشیند تا همیشه خوانا بماند). */
export function ReportFeaturedCard({ report, pinned = false }: { report: Report; pinned?: boolean }) {
  const meta = reportMeta(report);
  return (
    <Link
      href={`/reports/${report.slug}`}
      className="group grid overflow-hidden rounded-3xl bg-forest-dark text-white shadow-card-hover md:grid-cols-2"
    >
      {/* ── تصویر ── */}
      <div className="relative min-h-[260px] overflow-hidden">
        {report.cover ? (
          <Image
            src={report.cover}
            alt={report.title}
            fill
            priority
            sizes="(max-width:768px) 100vw, 560px"
            className="object-cover transition duration-700 group-hover:scale-105"
          />
        ) : (
          <span className="absolute inset-0 bg-sand" aria-hidden="true" />
        )}
        {pinned ? (
          <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun">
            <Pin className="size-3.5" aria-hidden="true" />
            گزارش ویژه
          </span>
        ) : null}
      </div>

      {/* ── پنل متن ── */}
      <div className="flex flex-col justify-center gap-4 p-8 md:p-10">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/80">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MapPin className="size-4 shrink-0 text-sun" aria-hidden="true" />
            <span className="truncate">{meta.location}</span>
          </span>
          {meta.difficulty ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Mountain className="size-4 shrink-0 text-sun" aria-hidden="true" />
                {meta.difficulty}
              </span>
            </>
          ) : null}
        </div>

        <h2 className="text-balance-fa text-2xl font-black leading-[1.6] text-white md:text-3xl">
          {report.title}
        </h2>

        <p className="max-w-2xl text-sm leading-8 text-white/85 md:text-[15px]">{meta.excerpt}</p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/80">
          {meta.dateLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {meta.dateLabel}
            </span>
          ) : null}
          {meta.durationLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {meta.durationLabel}
            </span>
          ) : null}
          {meta.altitude ? (
            <span className="inline-flex items-center gap-1.5">
              <Mountain className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {meta.altitude}
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-white/75">به قلم {report.author}</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-forest-deep">
            مطالعه گزارش
            <ArrowLeft className="size-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ── کارت شبکه‌ای فهرست ──────────────────────────────────────
   چیپ دسته و درجهٔ سختی روی کاور، لوکیشن، عنوان، چکیده و نوار متای فشرده. */
export function ReportGridCard({ report }: { report: Report }) {
  const meta = reportMeta(report);
  const dot = difficultyColor(meta.difficulty).dot;
  return (
    <Link
      href={`/reports/${report.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:border-forest/25 hover:shadow-card-hover"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        {report.cover ? (
          <Image
            src={report.cover}
            alt={report.title}
            fill
            sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 380px"
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="absolute inset-0 bg-sand" aria-hidden="true" />
        )}

        {/* چیپ دسته (سمت شروع خط) و درجهٔ سختی (سمت پایان خط) */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium text-forest-ink backdrop-blur">
            {meta.type}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium text-forest-ink backdrop-blur">
            <span className={cn("size-1.5 rounded-full", dot)} aria-hidden="true" />
            {meta.difficulty}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex items-center gap-1 text-xs text-smoke">
          <MapPin className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
          <span className="truncate">{meta.location}</span>
        </div>

        <h3 className="text-balance-fa text-[17px] font-bold leading-8 text-forest-ink line-clamp-2 transition-colors group-hover:text-lake">
          {report.title}
        </h3>

        <p className="mt-2 line-clamp-2 text-sm leading-7 text-smoke">{meta.excerpt}</p>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-smoke">
            {meta.dateLabel ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <CalendarDays className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
                <span className="truncate">{meta.dateLabel}</span>
              </span>
            ) : null}
            {meta.durationLabel ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Clock3 className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
                <span className="truncate">{meta.durationLabel}</span>
              </span>
            ) : null}
            {meta.altitude ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Mountain className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
                <span className="truncate">{meta.altitude}</span>
              </span>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Leaf className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
                <span className="truncate">{meta.type}</span>
              </span>
            )}
          </div>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-tint text-forest-ink transition group-hover:bg-forest group-hover:text-white">
            <ArrowLeft className="size-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
