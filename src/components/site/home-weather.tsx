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
import { useAuth } from "@/lib/admin-auth-client";
import { useSettings } from "@/lib/use-settings";
import { parseWeatherDisplay } from "@/lib/site-settings";
import { MfWeatherCards } from "@/components/site/mf-weather-cards";
import {
  DEFAULT_WEATHER_CONFIG,
  sanitizeWeatherConfig,
  type HomeConfig,
} from "@/lib/home-config";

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
  source?: "open-meteo" | "openweathermap" | "meteosource" | "mock";
}

const ADVISORY_META = {
  good: { label: "پنجرهٔ مناسب", chip: "bg-ok-tint text-ok", ring: "hover:ring-ok/40" },
  caution: { label: "احتیاط", chip: "bg-warn-tint text-warn", ring: "hover:ring-warn/40" },
  danger: { label: "خطر", chip: "bg-bad-tint text-bad", ring: "hover:ring-bad/40" },
} as const;

const SOURCE_FOOTER: Record<string, string> = {
  "open-meteo": "پیش‌بینی زندهٔ Open-Meteo با برچسب‌های فارسی — به‌روزرسانی هر ۲۰ دقیقه",
  openweathermap: "پیش‌بینی زندهٔ OpenWeatherMap — به‌روزرسانی هر ۲۰ دقیقه",
  meteosource: "پیش‌بینی زندهٔ MeteoSource — به‌روزرسانی هر ۲۰ دقیقه",
  mock: "دادهٔ نمایشی امروز",
};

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
  // کانفیگ بخش از پنل (قله‌ها) — ارائه‌دهنده از تنظیمات سایت (نمایش آب و هوا) می‌آید
  const { data: homeCfg } = useQuery({
    queryKey: ["home-config"],
    queryFn: () => fetch("/api/home-config").then((r) => r.json() as Promise<HomeConfig>),
    staleTime: 5 * 60 * 1000,
  });
  const settings = useSettings();
  const session = useAuth((s) => s.user);
  const wx = parseWeatherDisplay(settings.weatherDisplay);
  // گیت «فقط اعضا» برای دادهٔ دقیق (خواستهٔ کاربر — انتخاب: مخفی کامل):
  // میهمان در حالت روشن، به‌جای کارت‌های mountain-forecast همان کاشی‌های
  // عمومی Open-Meteo را می‌بیند.
  const mfAllowed = !wx.precise.membersOnly || !!session;
  const homeProvider = wx.home.provider === "mountain-forecast" && !mfAllowed ? "open-meteo" : wx.home.provider;
  const wcfg = homeCfg
    ? sanitizeWeatherConfig(homeCfg.sections.find((s) => s.key === "weather")?.config)
    : DEFAULT_WEATHER_CONFIG;
  const peaksKey = wcfg.peaks.join(",");

  const { data, isError } = useQuery({
    queryKey: ["weather", "home-band", peaksKey, homeProvider],
    queryFn: () =>
      fetch(`/api/weather?peaks=${encodeURIComponent(peaksKey)}&provider=${homeProvider === "openweathermap" || homeProvider === "meteosource" ? homeProvider : wcfg.provider}`).then(
        (r) => r.json() as Promise<{ items: WeatherItem[] }>
      ),
    staleTime: 10 * 60 * 1000,
    // در حالت mountain-forecast باکس جدولی رندر می‌شود — این کوئری لازم نیست
    enabled: homeProvider !== "mountain-forecast" && peaksKey.length > 0,
  });

  // ارائه‌دهندهٔ mountain-forecast (کرولر) — باکس‌های نمایشی جدول دقیق با کش خودکار
  if (homeProvider === "mountain-forecast") {
    return (
      <section
        aria-label="پنجرهٔ صعود هفته — پیش‌بینی دقیق قله‌های شاخص"
        className="border-y border-line bg-gradient-to-l from-lake-tint/80 via-cream to-sun-tint/60 dark:from-lake-tint/40 dark:via-cream dark:to-sun-tint/30"
      >
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[22px] md:text-2xl text-forest-ink flex items-center gap-2">
                <CloudSun className="size-5.5 text-lake" />
                پنجرهٔ صعود هفته
              </h2>
              <p className="text-sm text-smoke mt-1">پیش‌بینی دقیق قله‌های شاخص از جدول mountain-forecast</p>
            </div>
            <Link
              href="/peaks"
              className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1"
            >
              همهٔ قله‌ها و جزئیات هوا
              <Wind className="size-4" />
            </Link>
          </div>
          <MfWeatherCards section="home" />
        </div>
      </section>
    );
  }

  if (isError) return null;
  const items = data?.items ?? [];
  const source = items[0]?.source;

  return (
    <section
      aria-label="پنجرهٔ صعود هفته — پیش‌بینی هوا در قله‌های شاخص"
      className="border-y border-line bg-gradient-to-l from-lake-tint/80 via-cream to-sun-tint/60 dark:from-lake-tint/40 dark:via-cream dark:to-sun-tint/30"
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
              ? Array.from({ length: wcfg.peaks.length || 4 }).map((_, i) => <div key={i} className="h-[132px] rounded-xl border border-line bg-card/60 skeleton-fa" />)
              : items.map((w) => <WeatherTile key={w.peak} w={w} />)}
          </div>
        )}

        {items.length > 0 && (
          <p className="text-[11px] text-smoke mt-4 flex items-center gap-1.5">
            <Gauge className="size-3.5" />
            {SOURCE_FOOTER[source ?? "mock"]} · برای برنامه‌ریزی دقیق‌تر صفحهٔ هر قله را ببینید.
          </p>
        )}
      </div>
    </section>
  );
}
