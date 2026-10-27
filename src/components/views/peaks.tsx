"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, LayoutGrid, Table2, Sun, CloudSun, CloudFog, Wind, Cloud, CloudRain, CloudSnow, CloudLightning, Thermometer, Gauge, Droplets, Snowflake, Star } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PeakCard } from "@/components/site/cards";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { SectionHeaderlessHero } from "./view-helpers";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { IranMap, PeakTable } from "@/components/site/iran-map";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

const fetchPeaks = (query: string) =>
  fetch(`/api/peaks${query ? `?${query}` : ""}`).then((r) => r.json() as Promise<{ items: Peak[] }>);

export function PeaksView() {
  const [q, setQ] = useState("");
  const [province, setProvince] = useState("all");
  const [view, setView] = useState<"grid" | "table">("grid");

  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());

  const { data, isLoading } = useQuery({
    queryKey: ["peaks", params.toString()],
    queryFn: () => fetchPeaks(params.toString()),
  });

  /** فهرست کامل استان‌ها از همهٔ قله‌ها (بدون جستجو) تا گزینه‌ها با جستجو کم نشوند. */
  const { data: allData } = useQuery({
    queryKey: ["peaks", ""],
    queryFn: () => fetchPeaks(""),
  });

  const provinces = useMemo(
    () => [...new Set((allData?.items ?? []).map((p) => p.province))].sort((a, b) => a.localeCompare(b, "fa")),
    [allData]
  );

  const peaks = (data?.items ?? []).filter((p) => province === "all" || p.province === province);

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "قله‌ها" }]} />
      <SectionHeaderlessHero title="قله‌های ایران" subtitle={`${toFa(peaks.length)} قله در برنامه‌مان موجود است`} imageKey="peaksHero" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {/* Iran map — جستجو و زوم داخل خود نقشه؛ قله‌ها به صفحهٔ قله لینک می‌شوند */}
        <div className="mb-8">
          <IranMap peaks={peaks} query={q} onQueryChange={setQ} />
        </div>

        {/* Weather strip */}
        <WeatherStrip peaks={peaks} />

        {/* Toolbar: جستجو + فیلتر استان سمت راست، انتخاب نوع نمایش سمت چپ */}
        <div className="mb-6 mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-nowrap">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 size-4.5 text-smoke" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="نام قله را جستجو کنید…"
                className="h-12 pr-11 bg-card dark:bg-card text-foreground shadow-card rounded-xl"
                aria-label="جستجوی قله"
              />
            </div>
            <Select dir="rtl" value={province} onValueChange={setProvince}>
              <SelectTrigger className="h-10 w-full rounded-full bg-card px-4 dark:bg-card sm:w-52" aria-label="استان">
                <SelectValue placeholder="همه استان‌ها" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">همه استان‌ها</SelectItem>
                {provinces.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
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

        {/* Content */}
        {isLoading ? (
          <GridSkeleton count={6} />
        ) : peaks.length === 0 ? (
          <EmptyState
            title="قله‌ای یافت نشد"
            text="نام دیگری را جستجو کنید یا استان را تغییر دهید."
            actionLabel="پاک کردن جستجو"
            onAction={() => {
              setQ("");
              setProvince("all");
            }}
          />
        ) : view === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {peaks.map((p) => (
              <div key={p.id} className="relative">
                <PeakCard peak={p} />
                {p.simorgh ? (
                  <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-sun px-2.5 py-0.5 text-[11px] font-bold text-ink-on-sun shadow-sm" title="قله سیمرغی">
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
