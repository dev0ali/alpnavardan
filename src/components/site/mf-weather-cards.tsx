"use client";

import { useQuery } from "@tanstack/react-query";
import { Mountain, Thermometer, Wind } from "lucide-react";
import { MfWeatherIcon } from "@/components/site/weather-icons";
import { AppLink as Link } from "@/components/site/app-link";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { useAuth } from "@/lib/admin-auth-client";
import { effectiveWeatherProvider, parseWeatherDisplay } from "@/lib/site-settings";
import { mfCondFa, mfCurrentPeriod, type MfForecast, type MfPeriod } from "@/lib/mountain-forecast-shared";
import { peakUrlName } from "@/lib/slug";

/**
 * MfWeatherCards — کارت‌های فشرده و خوانای پیش‌بینی mountain-forecast در صفحه اصلی:
 * فقط داده‌های کلیدی: نام و ارتفاع قله، وضعیت هوا، دمای قله، سرعت باد (با همان استایل رنگی) و دمای حسی.
 * در موبایل ۴ باکس در دو ستون کنار هم (grid-cols-2 lg:grid-cols-4) چیده می‌شوند.
 * بازهٔ نمایش‌داده‌شده «اکنون» است — بر پایهٔ ساعت تهران (خواستهٔ کاربر: در شب
 * دیگر آفتاب دیده نشود؛ آیکون شب ماه است). کش کهنه که صبح/ظهرِ گذشته را
 * دارد هم به نزدیک‌ترین بازه (شب) می‌رسد.
 */

const RAINY_CONDS = new Set([
  "drizzle",
  "rain-showers",
  "rain",
  "heavy-rain",
  "sleet-showers",
  "sleet",
  "snow-showers",
  "snow",
  "heavy-snow",
]);

function iconTone(cond: string, isNight: boolean): string {
  if (isNight) return "text-lake";
  if (cond === "clear") return "text-sun-deep";
  if (cond === "thunder") return "text-bad";
  if (RAINY_CONDS.has(cond)) return "text-lake";
  if (cond === "cloudy" || cond === "overcast" || cond === "fog" || cond === "partly-cloudy") return "text-lake";
  return "text-ink/60";
}

function windTone(kmh: number | null): string {
  if (kmh === null) return "text-smoke";
  // همان مرزهای خطر/هشدار صفحهٔ اصلی: ۴۵+ قرمز، ۳۵ تا ۴۵ کهربایی (خواستهٔ کاربر)
  if (kmh >= 45) return "bg-bad/15 text-bad";
  if (kmh >= 35) return "bg-sun/20 text-[#8a5f0a] dark:text-sun-deep";
  return "bg-sand/80 text-ink/75";
}

function CurrentPanel({ p }: { p: MfPeriod }) {
  const condFa = mfCondFa(p);
  return (
    <div className="space-y-2.5 rounded-xl bg-cream/70 p-2.5 dark:bg-forest-tint/30 sm:p-3">
      {/* وضعیت هوا (آیکون + شرح کوتاه) و دمای قله — بازهٔ «اکنون» (صبح/ظهر/شب) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="shrink-0" title={`${condFa} — ${p.periodFa}`}>
            <MfWeatherIcon
              cond={p.cond}
              isNight={p.isNight}
              className={cn("size-7 sm:size-9", iconTone(p.cond, p.isNight))}
            />
          </span>
          <span className="truncate text-[11px] font-bold text-forest-ink sm:text-xs" title={`${condFa} — ${p.periodFa}`}>
            {condFa || "—"}
          </span>
        </div>
        <div className="shrink-0 text-left">
          <span className="block text-[9px] text-smoke sm:text-[10px]">
            دمای قله <span className="opacity-80">({p.periodFa})</span>
          </span>
          <span className="block font-display text-xl font-extrabold leading-none tabular-nums text-ink sm:text-2xl" dir="ltr">
            {p.tMax !== null ? `${toFa(p.tMax)}°` : "—"}
          </span>
        </div>
      </div>

      {/* دمای حسی + سرعت باد */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line/70 pt-2">
        <div className="flex min-w-0 items-center gap-1">
          <Thermometer className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
          <span className="text-[10px] text-smoke sm:text-[11px]">دمای حسی</span>
          <span className="font-bold tabular-nums text-[11.5px] text-ink sm:text-xs" dir="ltr">
            {p.chill !== null ? `${toFa(p.chill)}°` : "—"}
          </span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 tabular-nums sm:px-2 sm:py-1",
            windTone(p.windSpeed)
          )}
          title={`سرعت باد${p.windDirFa ? ` (${p.windDirFa})` : ""}`}
        >
          <Wind className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="text-[11.5px] font-extrabold leading-none sm:text-[13px]">
            {p.windSpeed !== null ? toFa(p.windSpeed) : "—"}
          </span>
          {p.windSpeed !== null && (
            <span className="text-[9px] font-semibold leading-none opacity-65 sm:text-[10px]" dir="ltr">
              km/h
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

function PeakCard({ item }: { item: { peak: string; height: number | null; forecast: MfForecast } }) {
  const f = item.forecast;
  const today = f.days[0];
  // بازهٔ «اکنون» بر پایهٔ ساعت تهران — نه لزوماً اولین بازهٔ کش (خواستهٔ کاربر)
  const current = today ? mfCurrentPeriod(today.periods) : undefined;
  const heightMeters = item.height ?? f.elevation;

  return (
    <Link
      href={`/peaks/${encodeURIComponent(peakUrlName(item.peak))}`}
      aria-label={`پیش‌بینی دقیق قله ${item.peak}`}
      className="group flex h-full flex-col justify-between rounded-2xl border border-line bg-card p-3 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover hover:ring-1 hover:ring-lake/40 sm:p-4"
    >
      {/* سربرگ کارت — نام و ارتفاع قله */}
      <div className="mb-2 flex items-center justify-between gap-1.5 sm:mb-2.5 sm:gap-2">
        <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
          <Mountain className="size-3.5 shrink-0 text-lake sm:size-4" aria-hidden="true" />
          <span className="truncate text-[13px] font-extrabold text-forest-ink sm:text-sm">
            {item.peak}
          </span>
        </div>
        {heightMeters !== null && (
          <span
            className="shrink-0 rounded-full bg-lake-tint px-2 py-0.5 text-[9.5px] font-bold tabular-nums text-lake sm:text-[10.5px]"
            title="ارتفاع قله"
          >
            {toFa(heightMeters)} م
          </span>
        )}
      </div>

      {/* پنل داده‌های کلیدی */}
      {current ? (
        <CurrentPanel p={current} />
      ) : (
        <div className="rounded-xl bg-cream/60 py-5 text-center text-[11px] text-smoke">
          دادهٔ امروز در دسترس نیست
        </div>
      )}
    </Link>
  );
}

export function MfWeatherCards() {
  const settings = useSettings();
  const session = useAuth((s) => s.user);
  const wx = parseWeatherDisplay(settings.weatherDisplay);
  const provider = effectiveWeatherProvider(wx, !!session);

  const { data, isError, isLoading } = useQuery({
    queryKey: ["weather-display", "home"],
    queryFn: () =>
      fetch("/api/weather-display").then(
        (r) => r.json() as Promise<{ ok: boolean; items?: { peak: string; height: number | null; forecast: MfForecast }[] }>
      ),
    staleTime: 10 * 60 * 1000,
    enabled: provider === "mountain-forecast",
  });

  if (provider !== "mountain-forecast") return null;
  if (isError) return null;
  const items = data?.items ?? [];
  if (!isLoading && items.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
      {items.length === 0
        ? Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[144px] rounded-2xl border border-line bg-card/60 skeleton-fa sm:h-[164px]" />
          ))
        : items.map((it) => <PeakCard key={it.peak} item={it} />)}
    </div>
  );
}
