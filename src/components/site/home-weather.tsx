"use client";

import { useQuery } from "@tanstack/react-query";
import { AppLink as Link } from "@/components/site/app-link";
import {
  Sun,
  CloudSun,
  CloudFog,
  Wind,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudLightning,
  TriangleAlert,
  BadgeCheck,
  Gauge,
  Mountain,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * «پنجرهٔ صعود هفته» — live weather band on the home page.
 * Shares /api/weather with the peaks pages; four flagship peaks whose
 * coordinates the API knows, rendered as glass tiles. Each tile carries the
 * 5-day safety advisory as a tone-coded chip (good/caution/danger) and links
 * to the peak page. Band hides itself entirely if the API fails.
 */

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

interface WeatherItem {
  peak: string;
  condition: string;
  icon: string;
  tempFa: string;
  windFa: string;
  advisory?: { level: "good" | "caution" | "danger"; title: string; text: string };
  source?: "open-meteo" | "mock";
}

const PEAKS = ["دماوند", "علم‌کوه", "سبلان", "توچال"];

const ADVISORY_META = {
  good: { label: "پنجرهٔ مناسب", chip: "bg-ok-tint text-ok", ring: "hover:ring-ok/40" },
  caution: { label: "احتیاط", chip: "bg-warn-tint text-warn", ring: "hover:ring-warn/40" },
  danger: { label: "خطر", chip: "bg-bad-tint text-bad", ring: "hover:ring-bad/40" },
} as const;

function WeatherTile({ w }: { w: WeatherItem }) {
  const Icon = WICON[w.icon] ?? Sun;
  const adv = ADVISORY_META[w.advisory?.level ?? "good"];
  return (
    <Link
      href={`/peaks/${encodeURIComponent(w.peak)}`}
      aria-label={`وضعیت هوا و صفحات قله ${w.peak}`}
      className={cn(
        "group relative block rounded-xl border border-line bg-card/85 backdrop-blur p-4 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover hover:ring-1",
        adv.ring
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold text-forest-ink flex items-center gap-1.5">
            <Mountain className="size-4 text-forest-ink/70" />
            {w.peak}
          </div>
          <div className="text-xs text-smoke mt-0.5">{w.condition}</div>
        </div>
        <Icon className="size-9 text-sun shrink-0 transition-transform duration-300 group-hover:scale-110" />
      </div>
      <div className="flex items-end justify-between gap-2 mt-3">
        <span className="font-display text-3xl leading-none text-ink" dir="ltr">
          {w.tempFa}°
        </span>
        <span className="text-[11px] text-smoke inline-flex items-center gap-1">
          <Wind className="size-3.5" />
          باد {w.windFa}
        </span>
      </div>
      <span
        className={cn(
          "absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold",
          adv.chip
        )}
        title={w.advisory?.title}
      >
        {w.advisory?.level === "good" ? <BadgeCheck className="size-3" /> : <TriangleAlert className="size-3" />}
        {adv.label}
      </span>
    </Link>
  );
}

export function HomeWeatherBand() {
  const { data, isError } = useQuery({
    queryKey: ["weather", "home-band"],
    queryFn: () =>
      fetch(`/api/weather?peaks=${encodeURIComponent(PEAKS.join(","))}`).then((r) => r.json() as Promise<{ items: WeatherItem[] }>),
    staleTime: 10 * 60 * 1000,
  });

  if (isError) return null;
  const items = data?.items ?? [];
  const source = items[0]?.source;

  return (
    <section
      aria-label="پنجرهٔ صعود هفته — پیش‌بینی هوا در قله‌های شاخص"
      className="mt-14 border-y border-line bg-gradient-to-l from-lake-tint/80 via-cream to-sun-tint/60 dark:from-lake-tint/40 dark:via-cream dark:to-sun-tint/30"
    >
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[22px] md:text-2xl text-forest-ink flex items-center gap-2">
              <CloudSun className="size-5.5 text-lake" />
              پنجرهٔ صعود هفته
            </h2>
            <p className="text-sm text-smoke mt-1">وضعیت جوی قله‌های شاخص و هشدار ایمنی ۵ روزه</p>
          </div>
          <Link
            href="/peaks"
            className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1"
          >
            همهٔ قله‌ها و جزئیات هوا
            <Wind className="size-4" />
          </Link>
        </div>

        {data && items.length === 0 ? null : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {items.length === 0
              ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-[132px] rounded-xl border border-line bg-card/60 skeleton-fa" />)
              : items.map((w) => <WeatherTile key={w.peak} w={w} />)}
          </div>
        )}

        {items.length > 0 && (
          <p className="text-[11px] text-smoke mt-4 flex items-center gap-1.5">
            <Gauge className="size-3.5" />
            پیش‌بینی زندهٔ Open-Meteo با برچسب‌های فارسی — {source === "open-meteo" ? "به‌روزرسانی هر ۲۰ دقیقه" : "دادهٔ نمایشی امروز"} · برای برنامه‌ریزی دقیق‌تر صفحهٔ هر قله را ببینید.
          </p>
        )}
      </div>
    </section>
  );
}
