"use client";

/**
 * FilterChipRow — ردیف واحد دکمه‌های فیلتر (pill) برای «برنامه‌ها» و «گزارش سفرها».
 *
 * یک ظاهر واحد برای همهٔ صفحات فهرست:
 *  • h-10 rounded-full، فعال = bg-forest سفید + سایه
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
              ? "border-forest bg-forest text-white shadow-card"
              : "border-line bg-card text-smoke hover:border-forest/40 hover:text-forest-ink"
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
