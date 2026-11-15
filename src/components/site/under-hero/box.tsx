"use client";

/* ═══════════════════════════════════════════════════════════════════════════
   باکس یکپارچهٔ زیر هیرو — الگوی مرجع «below-the-hero-boxes»
   ───────────────────────────────────────────────────────────────────────────
   یک کارت واحد زیر هیروی هر صفحه (بدون تیتر — کارت روی لبهٔ هیرو می‌نشیند):
     • چهار خانهٔ آمار/اطلاعات با خط‌های جداکنندهٔ مویی
       (۲ ستون در موبایل، ۴ ستون از md به بالا)
     • نوار اختیاری تب‌ها (دامنه/دستهٔ برنامه‌ها)
     • نوار اختیاری فیلتر (جست‌وجو + سلکت‌ها) روی سطح خاکستری روشن
   همهٔ صفحات فهرست از همین قطعه استفاده می‌کنند تا زبان بصری‌شان یکی بماند.
   قاب بیرونی (عرض/پدینگ/بالا آمدن) از UnderHeroFrame می‌آید تا با کارت
   «نزدیک‌ترین اعزام» تقویم هم‌خانواده باشد.
   ═══════════════════════════════════════════════════════════════════════════ */

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { UnderHeroFrame } from "./frame";

/** یک خانهٔ آمار/اطلاعات داخل باکس */
export interface UnderHeroStat {
  icon: LucideIcon;
  /** مقدار اصلی — عدد یا متن (ایمیل، آیدی، شماره) */
  value: ReactNode;
  /** متن توضیح زیر مقدار */
  label: ReactNode;
  /** مقدار چپ‌به‌راست است (ایمیل/شماره/آیدی) — راست‌چین و یک‌خطی (کوتاه با سه‌نقطه) */
  ltr?: boolean;
  /** کلاس اضافه روی مقدار (برای متن‌های بلند مثل ایمیل) */
  valueClassName?: string;
  /** در صورت وجود، کل خانه لینک می‌شود */
  href?: string;
  /** عنوان کامل (tooltip) برای مقدارهای کوتاه‌شده */
  title?: string;
}

export function UnderHeroBox({
  stats,
  toolbar,
  filters,
  className,
  liftClassName = "-mt-20",
  cardClassName,
}: {
  /** خانه‌های آمار — روی هم یک ردیف (اختیاری؛ بدون آن باکس فقط تب/فیلتر دارد) */
  stats?: UnderHeroStat[];
  /** نوار تب‌ها (دامنه/دسته‌ها) — بین آمار و فیلتر */
  toolbar?: ReactNode;
  /** نوار فیلتر (جست‌وجو + سلکت‌ها) */
  filters?: ReactNode;
  className?: string;
  /** فاصلهٔ بالا آمدن کارت روی لبهٔ هیرو */
  liftClassName?: string;
  cardClassName?: string;
}) {
  return (
    <UnderHeroFrame className={className} liftClassName={liftClassName}>
      <div
        className={cn(
          "overflow-hidden rounded-3xl border border-line bg-card shadow-panel",
          cardClassName
        )}
      >
        {/* چهار خانهٔ آمار — جداکننده‌های مویی بین سلول‌ها
            (۲ ستون تا md؛ از md به بالا ۴ ستون — تا مقدارهای متنی بلند
            مثل شماره/ایمیل در عرض‌های میانی بریده نشوند) */}
        {stats && stats.length > 0 ? (
          <div className="grid grid-cols-2 gap-px bg-line md:grid-cols-4">
            {stats.map((s, i) => (
              <UnderHeroStatCell key={i} {...s} />
            ))}
          </div>
        ) : null}

        {/* نوار تب‌ها — دامنه/دسته‌بندی */}
        {toolbar ? (
          <div className="flex flex-wrap items-center gap-2 px-4 py-4 sm:px-5">{toolbar}</div>
        ) : null}

        {/* نوار فیلتر — جست‌وجو + سلکت‌ها روی سطح خاکستری روشن */}
        {filters ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-line bg-sand/50 p-4">
            {filters}
          </div>
        ) : null}
      </div>
    </UnderHeroFrame>
  );
}

/** یک خانهٔ آمار — آیکون کاشی‌شده + مقدار + توضیح */
export function UnderHeroStatCell({
  icon: Icon,
  value,
  label,
  ltr,
  valueClassName,
  href,
  title,
}: UnderHeroStat) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-forest-tint text-sky-brand dark:text-lake sm:size-12"
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          dir={ltr ? "ltr" : undefined}
          title={title ?? (ltr && typeof value === "string" ? value : undefined)}
          className={cn(
            "tabular-fa block text-lg font-extrabold leading-tight text-forest-ink sm:text-xl",
            ltr ? "truncate text-right text-[13px] font-bold xl:text-sm" : "break-words",
            valueClassName
          )}
        >
          {value}
        </span>
        <span className="mt-1 block text-xs leading-5 text-smoke">{label}</span>
      </span>
    </>
  );

  const cls =
    "flex min-w-0 items-center gap-3 bg-card px-4 py-4 sm:gap-4 sm:px-5 sm:py-5";

  if (!href) return <div className={cls}>{inner}</div>;
  return (
    <a
      href={href}
      className={cn(cls, "transition-colors duration-200 hover:bg-sand/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest")}
    >
      {inner}
    </a>
  );
}

/** جست‌وجوی قرصی‌شکل داخل نوار فیلتر — الگوی مشترک همهٔ صفحات */
export function UnderHeroSearch({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex h-11 min-w-0 flex-1 basis-60 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm text-smoke transition-[color,box-shadow] focus-within:border-sky-brand/50 focus-within:ring-2 focus-within:ring-sky-brand/20",
        className
      )}
    >
      <Search className="size-4 shrink-0 text-smoke" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full bg-transparent text-ink outline-none placeholder:text-smoke"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="پاک کردن جست‌وجو"
          title="پاک کردن جست‌وجو"
          className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-smoke transition-colors hover:bg-line hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </label>
  );
}
