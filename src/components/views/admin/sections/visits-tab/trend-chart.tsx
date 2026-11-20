"use client";

/**
 * visits-tab/trend-chart — نمودار روند بازدید + ستون «فعال در ۳۰ دقیقهٔ اخیر».
 *
 * ظاهر نمودار بازسازی‌شده از کارت «روند بازدید سایت» مرجع صاحب سایت
 * (persian-place-finder) — فقط ظاهر، نه داده:
 *  - دو سری «بازدید صفحات» و «بازدیدکنندگان یکتا» (سری نشست حذف شد؛
 *    KPI نشست‌ها می‌ماند)
 *  - بازدید صفحات: خط زرد کهربایی (#ffb900، ضخامت ۱) بدون fill
 *  - بازدیدکنندگان یکتا: خط نارنجی (#f54a00، ضخامت ۲) با fill بسیار
 *    ملایم (#f1f5f9)
 *  - خط‌ها مستقیم (linear) — مثل مرجع؛ منحنی نرم بین نقاط پیک ساختگی
 *    می‌سازد و مناسب دادهٔ واقعی نیست
 *  - گرید افقی+عمودی نقطه‌چین (3 3) هم‌رنگ border
 *  - محور Y سمت راست، محور X معکوس (قدیمی‌ترین در راست — RTL)
 *  - بدون dot و بدون legend — سری‌ها با زیرنویس کارت معرفی می‌شوند
 *  - tooltip: قاب سفید ساده با بوردر، بدون گوشهٔ گرد (مثل مرجع)، ارقام فارسی
 *  - اگر مقیاس دو سری بیش از ۴ برابر متفاوت باشد محور دوم (چپ) اضافه می‌شود
 *
 * ستون آنلاین از /api/admin/visits/online می‌آید و هر دقیقه تازه می‌شود.
 */

import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Eye } from "lucide-react";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { OnlineData, OnlineDot, when, type VisitsData } from "./helpers";

const fmtDay = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "short" });

const FONT = { fontSize: 10, fontFamily: "Vazirmatn" };
const AXIS_COLOR = "var(--smoke, #64748b)";
/** رنگ‌های مرجع — بازدید صفحات (زرد) و بازدیدکنندگان یکتا (نارنجی).
 *  fill یکتا با --sand (در حالت روشن = #f1f5f9 — دقیقاً رنگ مرجع؛ در تیره سازگار). */
const C_PAGEVIEWS = "#ffb900";
const C_VISITORS = "#f54a00";
const C_VISITORS_FILL = "var(--sand, #f1f5f9)";

/** آستانهٔ نیاز به محور دوم — نسبت بیشینهٔ دو سری. */
const DUAL_AXIS_RATIO = 4;

function OnlineColumn() {
  const { data, isPending } = useQuery({
    queryKey: ["admin-visits", "online"],
    queryFn: () => adminApi<OnlineData>("/api/admin/visits/online"),
    refetchInterval: 60_000, // هر دقیقه
    placeholderData: (prev) => prev,
  });

  const items = data?.items ?? [];
  return (
    <div className="flex h-full min-h-[220px] flex-col rounded-2xl border border-line bg-card p-4 shadow-sm">
      <p className="flex items-center gap-1.5 text-[13px] font-bold text-forest-ink">
        <Eye className="size-4 text-ok" />
        فعال در ۳۰ دقیقهٔ اخیر
      </p>
      <p className="mt-1 font-display text-2xl leading-none text-ok tabular-fa">
        {toFa(data?.count ?? 0)}
        <span className="ms-1 font-sans text-[11px] font-normal text-smoke">بازدیدکننده</span>
      </p>
      <div className="mt-3 flex flex-1 flex-col justify-center gap-1.5 overflow-y-auto scrollbar-slim">
        {isPending && items.length === 0 ? (
          <p className="py-6 text-center text-xs text-smoke">در حال بارگذاری…</p>
        ) : items.length === 0 ? (
          <div className="grid flex-1 place-items-center">
            <div className="text-center">
              <Eye className="mx-auto size-6 text-smoke/50" />
              <p className="mt-1.5 text-xs text-smoke">فعلاً کسی روی سایت نیست.</p>
              <p className="mt-0.5 text-[10px] text-smoke/70">ربات‌ها و مدیران حساب نمی‌شوند</p>
            </div>
          </div>
        ) : (
          items.slice(0, 8).map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg bg-sand/60 px-2.5 py-1.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <OnlineDot />
                <span className="min-w-0 truncate text-xs font-bold text-forest-ink">{u.name}</span>
              </span>
              <span className="min-w-0 truncate text-[10.5px] text-smoke" title={`${u.lastLabel} — ${when(u.lastSeen)}`}>
                {u.lastLabel}
              </span>
            </div>
          ))
        )}
      </div>
      <p className="mt-2 border-t border-line/60 pt-2 text-[10px] leading-4 text-smoke">
        بدون ربات و بدون مدیران — به‌روزرسانی خودکار هر دقیقه
      </p>
    </div>
  );
}

/** tooltip مرجع — قاب سفید ساده، بوردر، بدون گردی؛ ارقام فارسی. */
function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      dir="rtl"
      style={{
        margin: 0,
        padding: 10,
        backgroundColor: "var(--card, #fff)",
        border: "1px solid var(--line, #ccc)",
        borderRadius: 0,
        whiteSpace: "nowrap",
        fontFamily: "Vazirmatn",
        fontSize: 12,
      }}
    >
      <p style={{ margin: 0, fontWeight: 700, color: "var(--forest-ink, #1f2937)" }}>{label}</p>
      <ul style={{ padding: 0, margin: 0, listStyle: "none" }}>
        {payload.map((p, i) => (
          <li key={i} style={{ display: "block", paddingTop: 4, paddingBottom: 4, color: p.color }}>
            {p.name} : {toFa(Number(p.value ?? 0))}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendSection({ data, loading }: { data?: VisitsData; loading: boolean }) {
  const chartData = (data?.perDay ?? []).map((d) => ({
    ...d,
    label: fmtDay.format(new Date(`${d.date}T12:00:00`)),
  }));
  const hasData = chartData.some((d) => d.pageviews > 0 || d.visitors > 0);
  const maxPv = Math.max(0, ...chartData.map((d) => d.pageviews));
  const maxVis = Math.max(0, ...chartData.map((d) => d.visitors));
  // مقیاس‌های بسیار متفاوت → محور دوم برای خط یکتا (تخت دیده نشود)
  const dualAxis = maxPv > DUAL_AXIS_RATIO * Math.max(1, maxVis);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
      <div className="rounded-2xl border border-line bg-card p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-bold text-forest-ink">روند بازدید سایت</p>
          <p className="text-[11px] text-smoke">بازدیدکنندگان یکتا و بازدید صفحات</p>
        </div>
        {loading && !hasData ? (
          <div className="h-64 animate-pulse rounded-xl bg-sand/50" />
        ) : !hasData ? (
          <p className="py-20 text-center text-sm text-smoke">در این بازه بازدیدی ثبت نشده است.</p>
        ) : (
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line, #e2e8f0)" />
                {/* محور X معکوس — قدیمی‌ترین روز در راست (RTL مثل مرجع) */}
                <XAxis
                  dataKey="label"
                  reversed
                  tick={{ ...FONT, fill: AXIS_COLOR }}
                  tickMargin={6}
                  interval="preserveStartEnd"
                  tickLine={false}
                  axisLine={{ stroke: "var(--line, #e2e8f0)" }}
                />
                {/* محور اصلی (راست) — بازدید صفحات؛ در حالت دومحوره یکتا به چپ می‌رود */}
                <YAxis
                  yAxisId={dualAxis ? "pv" : "main"}
                  orientation="right"
                  tick={{ ...FONT, fill: AXIS_COLOR }}
                  tickFormatter={(v: number | string) => toFa(Number(v))}
                  allowDecimals={false}
                  width={34}
                  tickLine={false}
                  axisLine={false}
                />
                {dualAxis && (
                  <YAxis
                    yAxisId="vis"
                    orientation="left"
                    tick={{ ...FONT, fill: AXIS_COLOR }}
                    tickFormatter={(v: number | string) => toFa(Number(v))}
                    allowDecimals={false}
                    width={34}
                    tickLine={false}
                    axisLine={false}
                  />
                )}
                <Tooltip content={<ChartTooltip />} />
                {/* بازدید صفحات — زرد، نازک، بدون fill (مثل مرجع) */}
                <Area
                  yAxisId={dualAxis ? "pv" : "main"}
                  type="linear"
                  dataKey="pageviews"
                  name="بازدید صفحات"
                  stroke={C_PAGEVIEWS}
                  strokeWidth={1}
                  fill="transparent"
                  isAnimationActive={false}
                />
                {/* بازدیدکنندگان یکتا — نارنجی با fill ملایم (مثل مرجع) */}
                <Area
                  yAxisId={dualAxis ? "vis" : "main"}
                  type="linear"
                  dataKey="visitors"
                  name="بازدیدکنندگان یکتا"
                  stroke={C_VISITORS}
                  strokeWidth={2}
                  fill={C_VISITORS_FILL}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <OnlineColumn />
    </div>
  );
}
