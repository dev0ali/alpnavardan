"use client";

/**
 * visits-tab/kpis — ۵ کارت شاخص با مقایسهٔ بازهٔ قبل و اسپارک‌لاین.
 *
 * اسپارک‌لاین از سری روزانهٔ همین بازه رسم می‌شود (۱۴ نقطهٔ آخر)؛ مقایسه
 * با بازهٔ هم‌طولِ بلافاصله قبل است (prev در پاسخ API).
 */

import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { faNumber, toFa } from "@/lib/fa";
import type { VisitsData } from "./helpers";

const SPARK_COLOR: Record<string, string> = {
  lake: "#0A86C4",
  ok: "#16a34a",
  forest: "#0c4a6e",
  warn: "#d97706",
  sun: "#f9ad26",
};

/** چیپ مقایسه با بازهٔ قبل — درصد تغییر یا «جدید». */
function Delta({ current, prev }: { current: number; prev: number }) {
  if (prev < 0) return null; // ربات‌ها مقایسه نمی‌شوند
  if (prev === 0 && current === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[10.5px] text-smoke">
        <Minus className="size-3" /> بدون تغییر
      </span>
    );
  }
  if (prev === 0) {
    return <span className="text-[10.5px] font-bold text-ok">جدید</span>;
  }
  const pct = ((current - prev) / prev) * 100;
  const up = pct >= 0;
  return (
    <span
      className={cn("inline-flex items-center gap-0.5 text-[10.5px] font-bold tabular-fa", up ? "text-ok" : "text-bad")}
      title={`بازهٔ قبل: ${faNumber(prev)}`}
    >
      {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {toFa(Math.abs(Math.round(pct)))}٪
    </span>
  );
}

/** اسپارک‌لاین ریز — بدون محور، فقط شکل روند. */
function Spark({ series, color }: { series: number[]; color: string }) {
  const data = series.map((v, i) => ({ i, v }));
  if (data.length < 2) return <div className="h-9" />;
  return (
    <div className="h-9 w-full" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`spark-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#spark-${color.replace("#", "")})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function KpiCards({ data, loading }: { data?: VisitsData; loading: boolean }) {
  const perDay = data?.perDay ?? [];
  const spark = (key: "pageviews" | "visitors" | "sessions") =>
    perDay.slice(-14).map((d) => d[key]);

  const cards = [
    {
      label: "بازدید صفحات",
      value: data?.totals.pageviews ?? 0,
      prev: data?.prev.pageviews ?? 0,
      hint: "مجموع بازدیدهای ثبت‌شده",
      tint: "text-forest-ink",
      color: SPARK_COLOR.forest,
      series: spark("pageviews"),
    },
    {
      label: "بازدیدکنندگان یکتا",
      value: data?.totals.visitors ?? 0,
      prev: data?.prev.visitors ?? 0,
      hint: "شمارش با کوکی مرورگر",
      tint: "text-lake",
      color: SPARK_COLOR.lake,
      series: spark("visitors"),
    },
    {
      label: "تعداد نشست‌ها",
      value: data?.totals.sessions ?? 0,
      prev: data?.prev.sessions ?? 0,
      hint: "پنجرهٔ ۳۰ دقیقه‌ای غیرفعالی",
      tint: "text-ok",
      color: SPARK_COLOR.ok,
      series: spark("sessions"),
    },
    {
      label: "صفحه در هر نشست",
      value: data?.totals.pagesPerSession ?? 0,
      prev: -1, // نسبت مشتق — مقایسهٔ مستقیم معنا ندارد
      hint: "میانگین صفحات دیده‌شده در هر نشست",
      tint: "text-sky-brand",
      color: SPARK_COLOR.sun,
      series: [],
      decimals: 1,
    },
    {
      label: "ترافیک ربات‌ها",
      value: data?.totals.bots ?? 0,
      prev: -1,
      hint: "درخواست خودکار — مستقل از فیلتر",
      tint: "text-warn",
      color: SPARK_COLOR.warn,
      series: [],
      unit: "درخواست",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {cards.map((k) => (
        <div
          key={k.label}
          className={cn(
            "rounded-2xl border border-line bg-card px-4 py-3.5 shadow-sm transition-opacity",
            k.tint === "text-warn" && "ap-soft-note",
            loading && "opacity-70"
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-bold text-smoke">{k.label}</p>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <p className={cn("font-display text-2xl leading-none tabular-fa", k.tint)}>
              {k.decimals ? toFa(k.value.toFixed(1)).replace(".", "٫") : faNumber(k.value)}
            </p>
            {k.unit && <span className="text-[10px] text-smoke">{k.unit}</span>}
          </div>
          <div className="mt-1 flex h-4 items-center">
            <Delta current={k.value} prev={k.prev} />
          </div>
          <div className="mt-1.5">
            {k.series.length >= 2 ? (
              <Spark series={k.series} color={k.color} />
            ) : (
              <p className="text-[10px] leading-4 text-smoke">{k.hint}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
