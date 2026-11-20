"use client";

/**
 * FilterChipRow — ردیف واحد دکمه‌های فیلتر (pill) برای «برنامه‌ها» و «گزارش سفرها».
 *
 * یک ظاهر واحد برای همهٔ صفحات فهرست:
 *  • h-10 rounded-full، فعال = آبی #0284c7 سفید + سایه
 *  • چینش flex-wrap gap-2 + شمارندهٔ نتایج در همان سطر
 *  • نقش tablist/aria-selected و aria-label فارسی درست
 *  • آیکون اختیاری برای هر مقدار (از دسته‌بندی‌های مدیریت‌شدهٔ پنل)
 */

import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";

export interface FilterChipOption {
  value: string;
  /** آیکون اختیاری — دسته‌های دارای آیکون در پنل، اینجا هم نشان می‌گیرند. */
  Icon?: ComponentType<{ className?: string }>;
}

export function FilterChipRow({
  value,
  options,
  onChange,
  label,
  countSuffix,
  count,
  className,
  countClass = "text-xs text-smoke mr-1 tabular-fa",
}: {
  value: string;
  options: FilterChipOption[];
  onChange: (v: string) => void;
  /** برچسب دسترس‌پذیری ردیف — مثل «دسته‌بندی برنامه‌ها» */
  label: string;
  /** پسوند شمارندهٔ نتایج مثل «گزارش» یا «برنامه» — خالی = بدون شمارنده */
  countSuffix?: string;
  count?: number;
  className?: string;
  countClass?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} role="tablist" aria-label={label}>
      {options.map(({ value: v, Icon }) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors",
            value === v
              ? "border-[#0284c7] bg-[#0284c7] text-white shadow-card hover:bg-[#0270b0]"
              : "border-line bg-card text-smoke hover:border-[#0284c7]/40 hover:text-[#0284c7]"
          )}
        >
          {Icon ? <Icon className={cn("size-4", value === v ? "text-white" : "text-sun-deep")} /> : null}
          {v}
        </button>
      ))}
      {countSuffix && typeof count === "number" ? (
        <span className={countClass}>
          {toFa(count)} {countSuffix}
        </span>
      ) : null}
    </div>
  );
}
