"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, LayoutGrid, Table2, Sun, CloudSun, CloudFog, Wind, Cloud, CloudRain, CloudSnow, CloudLightning, Thermometer, Gauge, Droplets, Snowflake, Star } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PeakCard } from "@/components/site/cards";
import { SectionHeaderlessHero } from "./view-helpers";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { IranMap, PeakTable } from "@/components/site/iran-map";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { Peak } from "@/lib/types";

interface WeatherItem {
  peak: string;
  condition: string;
  icon: string;
  tempFa: string;
  windFa: string;
  humidityFa: string;
  snowLineFa: string;
  source?: "open-meteo" | "mock";
  daily?: { label: string; icon: string; tMaxFa: string; tMinFa: string }[];
}

const WICON: Record<string, React.ComponentType<{ className?: string }>> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  "cloud-fog": CloudFog,
  wind: Wind,
  cloud: Cloud,
  "cloud-rain": CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

/** Weather strip — deterministic per-day forecast chips for the loaded peaks. */
function WeatherStrip({ peaks }: { peaks: Peak[] }) {
  const names = useMemo(() => peaks.slice(0, 5).map((p) => p.name).join(","), [peaks]);
  const { data } = useQuery({
    queryKey: ["weather", names],
    queryFn: () => fetch(`/api/weather?peaks=${encodeURIComponent(names)}`).then((r) => r.json() as Promise<{ items: WeatherItem[] }>),
    enabled: names.length > 0,
  });
  if (!data?.items.length) return null;

  return (
    <section aria-label="وضعیت هوا در قله‌ها" className="mb-8">
      <div className="bg-gradient-to-l from-lake-tint via-white to-lake-tint/40 rounded-2xl border border-line p-5">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <h2 className="font-bold text-forest-ink flex items-center gap-2">
            <Thermometer className="size-5 text-lake" />
            وضعیت هوا در قله‌ها امروز
          </h2>
          <span className="text-xs text-smoke flex items-center gap-1.5">
            <span
              className={cn("size-1.5 rounded-full", data.items[0]?.source === "open-meteo" ? "bg-ok animate-pulse" : "bg-sun")}
              aria-hidden="true"
            />
            {data.items[0]?.source === "open-meteo" ? "دادهٔ زندهٔ Open-Meteo" : "داده نمایشی — به‌روزرسانی روزانه"}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {data.items.map((w) => {
            const Icon = WICON[w.icon] ?? Sun;
            return (
              <div key={w.peak} className="bg-card rounded-xl border border-line p-3.5 text-center hover:shadow-card transition-shadow">
                <Icon className="size-7 text-sun mx-auto" />
                <div className="font-bold text-[15px] mt-1.5">{w.peak}</div>
                <div className="text-xs text-smoke">{w.condition}</div>
                <div className="font-display text-2xl text-forest-ink mt-1.5 leading-none pt-1">{w.tempFa}°</div>
                <div className="mt-2 pt-2 border-t border-line grid grid-cols-3 gap-1 text-[10.5px] text-smoke" dir="rtl">
                  <span className="flex flex-col items-center gap-0.5" title="باد">
                    <Wind className="size-3.5 text-lake" />
                    {w.windFa}
                  </span>
                  <span className="flex flex-col items-center gap-0.5" title="رطوبت">
                    <Droplets className="size-3.5 text-lake" />
                    {w.humidityFa}
                  </span>
                  <span className="flex flex-col items-center gap-0.5" title="خط برف">
                    <Snowflake className="size-3.5 text-lake" />
                    {w.snowLineFa}
                  </span>
                </div>
                {w.daily && w.daily.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-line grid grid-cols-5 gap-0.5">
                    {w.daily.map((d) => {
                      const DIcon = WICON[d.icon] ?? Sun;
                      return (
                        <span key={d.label} className="flex flex-col items-center gap-1" title={`${d.label}: بیشینه ${d.tMaxFa} · کمینه ${d.tMinFa}`}>
                          <DIcon className="size-3.5 text-lake" />
                          <span className="text-[9px] font-bold text-ink leading-none">{d.tMaxFa}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-smoke mt-3 flex items-center gap-1.5">
          <Gauge className="size-3.5" />
          باد (کیلومتر/ساعت) · رطوبت (٪) · خط برف (متر)
        </p>
      </div>
    </section>
  );
}

const DIFFS = ["همه", "آسان", "متوسط", "دشوار", "فنی"];

export function PeaksView() {
  const [q, setQ] = useState("");
  const [diff, setDiff] = useState("همه");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [selected, setSelected] = useState<Peak | null>(null);

  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (diff !== "همه") params.set("difficulty", diff);

  const { data, isLoading } = useQuery({
    queryKey: ["peaks", params.toString()],
    queryFn: () => fetch(`/api/peaks?${params.toString()}`).then((r) => r.json() as Promise<{ items: Peak[] }>),
  });

  const peaks = data?.items ?? [];

  return (
    <div className="animate-in-fa">
      <SectionHeaderlessHero title="قله‌های ایران" subtitle={`${toFa(peaks.length)} قله در برنامه‌مان موجود است`} imageKey="peaksHero" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {/* Head row: search right, view toggle far LEFT */}
        <div className="flex flex-wrap gap-3 items-center justify-between mb-6">
          <div className="flex flex-1 min-w-[240px] max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 size-4.5 text-smoke" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="نام قله را جستجو کنید..."
                className="h-12 pr-11 bg-card shadow-card rounded-xl"
                aria-label="جستجوی قله"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 bg-card rounded-xl border border-line p-1">
              {DIFFS.map((d) => (
                <button
                  key={d}
                  onClick={() => setDiff(d)}
                  className={cn(
                    "h-9 rounded-lg px-3 text-[13px] font-medium transition-colors",
                    diff === d ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
            <div className="flex rounded-xl border border-line bg-card p-1" role="group" aria-label="نوع نمایش">
              <button
                onClick={() => setView("grid")}
                aria-pressed={view === "grid"}
                className={cn("size-9 grid place-items-center rounded-lg transition-colors", view === "grid" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink")}
                aria-label="نمایش شبکه‌ای"
              >
                <LayoutGrid className="size-4.5" />
              </button>
              <button
                onClick={() => setView("table")}
                aria-pressed={view === "table"}
                className={cn("size-9 grid place-items-center rounded-lg transition-colors", view === "table" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink")}
                aria-label="نمایش جدولی"
              >
                <Table2 className="size-4.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Iran map */}
        <div className="mb-8">
          <IranMap peaks={peaks} onSelect={(p) => setSelected(p)} />
        </div>

        {/* Weather strip */}
        <WeatherStrip peaks={peaks} />

        {/* Selected peak highlight from map */}
        {selected && (
          <div className="mb-6 rounded-2xl border border-sun/50 bg-sun-tint p-5 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[220px]">
              <h3 className="font-bold text-lg text-forest-ink">{selected.name}</h3>
              <p className="text-sm text-smoke mt-1 leading-7">{selected.description}</p>
              <p className="text-[13px] text-smoke mt-1">
                ارتفاع: <b className="text-ink">{toFa(selected.height)}</b> متر · استان {selected.province} · بهترین فصل: {selected.bestSeason}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <a
                href={`/peaks/${encodeURIComponent(selected.name)}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-forest px-5 h-10 text-white text-sm font-bold hover:bg-forest-deep transition-colors"
              >
                صفحهٔ قله
              </a>
              <button onClick={() => setSelected(null)} className="text-sm font-bold text-forest-ink hover:underline underline-offset-4">
                بستن ✕
              </button>
            </div>
          </div>
        )}

        {/* Content */}
        {isLoading ? (
          <GridSkeleton count={6} />
        ) : peaks.length === 0 ? (
          <EmptyState
            title="قله‌ای یافت نشد"
            text="نام دیگری را جستجو کنید یا فیلتر درجه سختی را تغییر دهید."
            actionLabel="حذف فیلترها"
            onAction={() => {
              setQ("");
              setDiff("همه");
            }}
          />
        ) : view === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {peaks.map((p) => (
              <div key={p.id} className="relative">
                <PeakCard peak={p} />
                {p.simorgh ? (
                  <span className="absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-sun px-2.5 py-0.5 text-[11px] font-bold text-ink-on-sun shadow-sm" title="قله سیمرغی">
                    <Star className="size-3" />
                    سیمرغی
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <PeakTable peaks={peaks} />
        )}
      </div>
    </div>
  );
}
