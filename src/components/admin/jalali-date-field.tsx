"use client";

import { useMemo, type ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { Field } from "@/components/admin/admin-ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FA_MONTHS, faDateParts, isoToJalali, jalaliToGregorian, jalaliMonthLength } from "@/lib/fa";
import { cn } from "@/lib/utils";

/**
 * JalaliDateField — انتخاب تاریخ شمسی برای فرم‌های ادمین (B8).
 * DB همیشه ISO ذخیره می‌کند؛ این فیلد از ISO می‌خواند و به ISO برمی‌گرداند.
 * label برچسب فیلد، value رشتهٔ «YYYY-MM-DD» یا «YYYY-MM-DDTHH:mm» است.
 */

const pad = (n: number) => String(n).padStart(2, "0");

function splitIso(iso: string): { date: string; time: string } {
  const [d, t] = iso.split("T");
  return { date: d ?? "", time: t ? t.slice(0, 5) : "" };
}

export function JalaliDateField({
  label,
  value,
  onChange,
  hint,
  withTime = false,
  disabled = false,
  timeDisabled = false,
  timeAddon,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  hint?: string;
  withTime?: boolean;
  disabled?: boolean;
  /** فقط ورودی ساعت قفل می‌شود (تاریخ همچنان قابل انتخاب است) */
  timeDisabled?: boolean;
  /** عنصر دلخواه کنار ورودی ساعت (مثل سوییچ «اعلام در گروه») — فقط وقتی withTime */
  timeAddon?: ReactNode;
}) {
  const { date, time } = splitIso(value || "");
  const j = useMemo(() => isoToJalali(date), [date]);
  const today = new Date();
  const jToday = isoToJalali(
    `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  );
  const years = useMemo(() => {
    const y = jToday?.jy ?? 1404;
    return Array.from({ length: 12 }, (_, i) => y - 6 + i);
  }, [jToday?.jy]);

  const preview = useMemo(() => faDateParts(value || date || ""), [value, date]);

  const setPart = (jy?: number, jm?: number, jd?: number) => {
    const ny = jy ?? j?.jy ?? (jToday?.jy ?? 1404);
    const nm = jm ?? j?.jm ?? 1;
    let nd = jd ?? j?.jd ?? 1;
    // مهار روز در محدودهٔ ماه شمسی
    nd = Math.min(Math.max(1, nd), jalaliMonthLength(ny, nm));
    const [gy, gm, gd] = jalaliToGregorian(ny, nm, nd);
    const nextDate = `${gy}-${pad(gm)}-${pad(gd)}`;
    onChange(withTime && time ? `${nextDate}T${time}` : nextDate);
  };

  const setTime = (t: string) => {
    onChange(date ? `${date}T${t}` : t);
  };

  const dayItems = useMemo(() => {
    const len = j ? jalaliMonthLength(j.jy, j.jm) : 31;
    return Array.from({ length: len }, (_, i) => i + 1);
  }, [j]);

  return (
    <Field label={label} hint={hint}>
      <div className={cn("flex flex-wrap items-center gap-2", disabled && "pointer-events-none opacity-60")} aria-disabled={disabled}>
        <Select dir="rtl" disabled={disabled} value={j ? String(j.jd) : ""} onValueChange={(v) => setPart(undefined, undefined, Number(v))}>
          <SelectTrigger className="h-10 w-[86px] bg-card" aria-label="روز">
            <SelectValue placeholder="روز" />
          </SelectTrigger>
          <SelectContent className="max-h-64">
            {dayItems.map((d) => (
              <SelectItem key={d} value={String(d)}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select dir="rtl" disabled={disabled} value={j ? String(j.jm) : ""} onValueChange={(v) => setPart(undefined, Number(v))}>
          <SelectTrigger className="h-10 w-[132px] bg-card" aria-label="ماه">
            <SelectValue placeholder="ماه" />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {FA_MONTHS.map((m, i) => (
              <SelectItem key={m} value={String(i + 1)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select dir="rtl" disabled={disabled} value={j ? String(j.jy) : ""} onValueChange={(v) => setPart(Number(v))}>
          <SelectTrigger className="h-10 w-[110px] bg-card" aria-label="سال">
            <SelectValue placeholder="سال" />
          </SelectTrigger>
          <SelectContent className="max-h-64">
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {withTime && (
          <>
            <input
              type="time"
              dir="ltr"
              value={time}
              disabled={disabled || timeDisabled}
              onChange={(e) => setTime(e.target.value)}
              aria-label="ساعت"
              title={timeDisabled ? "ساعت حرکت در گروه اعلام می‌شود" : undefined}
              className="h-10 rounded-md border border-line bg-card px-2 text-left text-sm tabular-nums disabled:cursor-not-allowed disabled:opacity-60"
            />
            {timeAddon}
          </>
        )}
      </div>
      {preview && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] font-bold text-forest-ink">
          <CalendarDays className="size-3.5" />
          {preview.label}
        </p>
      )}
    </Field>
  );
}
