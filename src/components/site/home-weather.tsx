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
  Thermometer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/admin-auth-client";
import { useSettings } from "@/lib/use-settings";
import { effectiveWeatherProvider, parseWeatherDisplay, weatherApiProvider } from "@/lib/site-settings";
import { MfWeatherCards } from "@/components/site/mf-weather-cards";
import { peakUrlName } from "@/lib/slug";
import {
  DEFAULT_WEATHER_CONFIG,
  sanitizeWeatherConfig,
  type HomeConfig,
} from "@/lib/home-config";

/**
 * «پنجرهٔ صعود امروز» — live weather band on the home page.
 * Shares /api/weather with the peaks pages; four flagship peaks whose
 * coordinates the API knows, rendered as glass tiles. Each tile carries the
 * safety advisory as a tone-coded chip (good/caution/danger) and links
 * to the peak page. Band hides itself entirely if the API fails.
 * (عنوان از «هفته» به «امروز» تغییر کرد — خواستهٔ کاربر: باکس فقط امروز را
 * نشان می‌دهد و سایر روزها در آن جایی ندارند.)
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
  /** دمای حسی — apparent_temperature در Open-Meteo / feels_like در OWM (خواستهٔ کاربر) */
  feelsLikeFa?: string;
  windKmh?: number;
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

/** رنگ عدد باد در کاشی‌ها — همان مرزهای خطر/هشدار توصیهٔ ایمنی (خواستهٔ کاربر):
 *  ۴۵ و بالاتر → قرمز (خطر) | ۳۵ تا ۴۵ → کهربایی (هشدار) | زیر ۳۵ → خنثی */
function windTone(kmh: number): string {
  if (kmh >= 45) return "text-bad font-extrabold";
  if (kmh >= 35) return "text-[#8a5f0a] dark:text-sun-deep font-bold";
  return "text-smoke";
}

function WeatherTile({ w }: { w: WeatherItem }) {
  const Icon = WICON[w.icon] ?? Sun;
  const adv = ADVISORY_META[w.advisory?.level ?? "good"];
  return (
    <Link
      href={`/peaks/${encodeURIComponent(peakUrlName(w.peak))}`}
      aria-label={`وضعیت هوا و صفحات قله ${w.peak}`}
      className={cn(
        "group relative flex h-full flex-col justify-between rounded-xl border border-line bg-card/85 p-3 backdrop-blur shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover hover:ring-1 sm:p-4",
        adv.ring
      )}
    >
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-[13px] font-bold text-forest-ink sm:gap-1.5 sm:text-base">
            <Mountain className="size-3.5 shrink-0 text-forest-ink/70 sm:size-4" />
            <span className="truncate">{w.peak}</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-smoke sm:text-xs">{w.condition}</div>
        </div>
        <Icon className="size-7 shrink-0 text-sun transition-transform duration-300 group-hover:scale-110 sm:size-9" />
      </div>

      <div className="mt-2.5 flex flex-wrap items-end justify-between gap-1.5 sm:mt-3 sm:gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-2xl leading-none text-ink tabular-nums sm:text-3xl" dir="ltr">
            {w.tempFa}°
          </span>
          {w.feelsLikeFa ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-smoke sm:text-[11px]" title="دمای حسی">
              <Thermometer className="size-3 shrink-0 text-lake" aria-hidden="true" />
              حسی {w.feelsLikeFa}°
            </span>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-1">
          <span
            className={cn("inline-flex items-center gap-1 text-[10px] sm:text-[11px]", windTone(w.windKmh ?? 0))}
            title="سرعت باد در تراز قله (km/h)"
          >
            <Wind className="size-3 shrink-0 sm:size-3.5" aria-hidden="true" />
            <span>باد {w.windFa}</span>
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold sm:px-2 sm:text-[10.5px]",
              adv.chip
            )}
            title={w.advisory?.title}
          >
            {w.advisory?.level === "good" ? <BadgeCheck className="size-2.5 sm:size-3" /> : <TriangleAlert className="size-2.5 sm:size-3" />}
            {adv.label}
          </span>
        </div>
      </div>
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
  // مرجع واحد سرویس‌دهنده: میهمان / عضو (تنظیمات ← هواشناسی ← نمایش آب و هوا)
  const homeProvider = effectiveWeatherProvider(wx, !!session);
  const wcfg = homeCfg
    ? sanitizeWeatherConfig(homeCfg.sections.find((s) => s.key === "weather")?.config)
    : DEFAULT_WEATHER_CONFIG;
  const peaksKey = wcfg.peaks.join(",");

  const { data, isError } = useQuery({
    queryKey: ["weather", "home-band", peaksKey, homeProvider],
    queryFn: () =>
      fetch(`/api/weather?peaks=${encodeURIComponent(peaksKey)}&provider=${weatherApiProvider(homeProvider)}`).then(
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
        aria-label="پنجرهٔ صعود امروز — پیش‌بینی دقیق قله‌های شاخص"
        className="border-y border-line bg-gradient-to-l from-lake-tint/80 via-cream to-sun-tint/60 dark:from-lake-tint/40 dark:via-cream dark:to-sun-tint/30"
      >
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[22px] md:text-2xl text-forest-ink flex items-center gap-2">
                <CloudSun className="size-5.5 text-lake" />
                پنجرهٔ صعود امروز
              </h2>
            </div>
            <Link
              href="/peaks"
              className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1"
            >
              همهٔ قله‌ها و جزئیات هوا
              <Wind className="size-4" />
            </Link>
          </div>
          <MfWeatherCards />
        </div>
      </section>
    );
  }

  if (isError) return null;
  const items = data?.items ?? [];
  const source = items[0]?.source;

  return (
    <section
      aria-label="پنجرهٔ صعود امروز — پیش‌بینی هوا در قله‌های شاخص"
      className="border-y border-line bg-gradient-to-l from-lake-tint/80 via-cream to-sun-tint/60 dark:from-lake-tint/40 dark:via-cream dark:to-sun-tint/30"
    >
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[22px] md:text-2xl text-forest-ink flex items-center gap-2">
              <CloudSun className="size-5.5 text-lake" />
              پنجرهٔ صعود امروز
            </h2>
            <p className="text-sm text-smoke mt-1">وضعیت لحظه‌ای قله‌های شاخص و هشدار ایمنی صعود</p>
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
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {items.length === 0
              ? Array.from({ length: wcfg.peaks.length || 4 }).map((_, i) => <div key={i} className="h-[118px] rounded-xl border border-line bg-card/60 skeleton-fa sm:h-[132px]" />)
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
