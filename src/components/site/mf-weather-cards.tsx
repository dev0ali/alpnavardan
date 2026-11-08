"use client";

import { useQuery } from "@tanstack/react-query";
import { Cloud, Mountain, Snowflake, Sunrise, Sunset, Thermometer, Wind } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { MfWeatherIcon } from "@/components/site/weather-icons";
import { AppLink as Link } from "@/components/site/app-link";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { parseWeatherDisplay } from "@/lib/site-settings";
import type { MfForecast, MfPeriod } from "@/lib/mountain-forecast-shared";

/**
 * MfWeatherCards — باکس‌های نمایشی «mountain-forecast»: هر قله یک کارت با نام +
 * ارتفاع، پنلِ درشتِ «ستون در جریان» امروز و نوار روزهای بعد.
 *
 * ستون در جریان = اولین ستونِ «امروز»ی جدول منبع — صبح‌ها صبح، بعدازظهرها ظهر و
 * شب‌هنگام شب (منبع ستون‌های گذشتهٔ امروز را حذف می‌کند). خواستهٔ کاربر:
 * بدون کلمهٔ «صبح/ظهر/شب» — فقط آیکون بزرگ وضعیت + دمای درشت + باد؛ به‌علاوه
 * دمای حسی، سطح انجماد و ارتفاع ابرِ همان ستون، و طلوع (فقط ستون صبح) یا غروب
 * (فقط ستون ظهر) — ستون شب طلوع/غروب ندارد. بازه‌های تزریق‌شدهٔ پشتیبانِ صبح
 * (backfilled — mergeTodayMorning در mf-morning-backup) ستونِ فعلیِ منبع نیستند
 * و رد می‌شوند.
 *
 * آیکون‌ها همان آیکون‌های جدول «هواشناسی دقیق کوهستان» (MfWeatherIcon).
 * رنگ‌بندی: ابر و بارش آبی مثل هلال ماه (text-lake)، صافِ روز زرد، رعد قرمز،
 * شب ماهِ آبی؛ نیمه‌ابریِ روز دو‌رنگ (ابر آبی + خورشید زرد).
 * باد: بدون فلش جهت — علامت باد پشتِ عدد و km/h در انتهای خوشه؛ ۳۰ تا ۴۰ کادر
 * زرد، ۴۰ به بالا کادر قرمز. دما با dir=ltr تا منفیِ عدد سمت چپ بیفتد.
 *
 * داده از /api/weather-display (کش مشترک getForecast — گرم‌شده با کرول خودکار).
 * home = ۴ کارت پنجرهٔ صعود صفحهٔ اصلی (بزرگ‌تر)؛ peaks = کارت‌های صفحهٔ قله‌ها
 * (فشرده‌تر).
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

/** رنگ آیکون وضعیت در کارت — هماهنگ با condTone جدول دقیق + خواستهٔ کاربر:
 *  شب (ماه) آبی، صافِ روز زرد، ابر/بارش/مه آبی، رعد قرمز. نیمه‌ابریِ روز
 *  دو‌رنگ است (ابر آبی از رنگ والد، خورشید زرد درون خود کامپوننت). */
function iconTone(cond: string, isNight: boolean): string {
  if (isNight) return "text-lake";
  if (cond === "clear") return "text-sun-deep";
  if (cond === "thunder") return "text-bad";
  if (RAINY_CONDS.has(cond)) return "text-lake";
  if (cond === "cloudy" || cond === "overcast" || cond === "fog" || cond === "partly-cloudy") return "text-lake";
  return "text-ink/60";
}

/** خوشهٔ سرعت باد — خواستهٔ کاربر: ۳۰ تا ۴۰ کادر زرد، ۴۰ به بالا کادر قرمز،
 *  کمتر از ۳۰ بدون کادر اما تیره و خوانا. */
function windTone(kmh: number | null): string {
  if (kmh === null) return "text-smoke";
  if (kmh >= 40) return "bg-bad/15 text-bad";
  if (kmh >= 30) return "bg-sun/20 text-[#8a5f0a] dark:text-sun-deep";
  return "text-ink/75";
}

/** پنل «ستون در جریان» — خواستهٔ کاربر: فقط اولین ستونِ امروز، درشت، بدون کلمهٔ
 *  صبح/ظهر/شب (فقط آیکون بزرگ وضعیت) + دما و باد + دمای حسی، سطح انجماد،
 *  ارتفاع ابر و طلوع (ستون صبح) یا غروب (ستون ظهر)ِ همان ستون — ستون شب
 *  طلوع/غروب ندارد. مقدار ناموجود «—» می‌ماند. */
function CurrentPanel({ p, large }: { p: MfPeriod; large: boolean }) {
  const sunrise = p.period === "AM" ? p.sunrise : null;
  const sunset = p.period === "PM" ? p.sunset : null;
  const metrics: { Icon: LucideIcon; label: string; value: string }[] = [
    { Icon: Thermometer, label: "دمای حسی", value: p.chill !== null ? `${toFa(p.chill)}°` : "—" },
    { Icon: Snowflake, label: "سطح انجماد", value: p.freezingLevel !== null ? `${toFa(p.freezingLevel)} م` : "—" },
    { Icon: Cloud, label: "ارتفاع ابر", value: p.cloudBase !== null ? `${toFa(p.cloudBase)} م` : "—" },
  ];
  if (sunrise) metrics.push({ Icon: Sunrise, label: "طلوع", value: toFa(sunrise) });
  if (sunset) metrics.push({ Icon: Sunset, label: "غروب", value: toFa(sunset) });
  return (
    <div className={cn("rounded-xl bg-cream/60 dark:bg-forest-tint/30", large ? "px-3.5 py-3" : "px-2.5 py-2.5")}>
      {/* آیکون بزرگ وضعیت (بدون عنوان بازه) + دمای درشت + باد */}
      <div className="flex items-center justify-between gap-2">
        <span className="shrink-0" title={p.condFa}>
          <MfWeatherIcon
            cond={p.cond}
            isNight={p.isNight}
            className={cn(iconTone(p.cond, p.isNight), large ? "size-10" : "size-8")}
          />
        </span>
        <span
          className={cn("font-extrabold tabular-nums text-ink", large ? "text-[28px]" : "text-[22px]")}
          dir="ltr"
        >
          {p.tMax !== null ? `${toFa(p.tMax)}°` : "—"}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md tabular-nums",
            large ? "px-2 py-1" : "px-1.5 py-1",
            windTone(p.windSpeed)
          )}
          title={`باد ${p.windDirFa}`}
        >
          <Wind className={cn("shrink-0", large ? "size-4" : "size-3.5")} aria-hidden="true" />
          <span className={cn("font-extrabold leading-none", large ? "text-[14px]" : "text-[12.5px]")}>
            {p.windSpeed !== null ? toFa(p.windSpeed) : "—"}
          </span>
          {p.windSpeed !== null && (
            <span className={cn("font-semibold leading-none opacity-60", large ? "text-[10px]" : "text-[9.5px]")} dir="ltr">
              km/h
            </span>
          )}
        </span>
      </div>
      {/* سنجه‌های همان ستون — دمای حسی / سطح انجماد / ارتفاع ابر + طلوع یا غروب */}
      <div className={cn("mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5 border-t border-line/70", large ? "pt-2.5" : "pt-2")}>
        {metrics.map(({ Icon, label, value }) => (
          <div key={label} className="flex min-w-0 items-center gap-1">
            <Icon className={cn("shrink-0 text-lake", large ? "size-3.5" : "size-3")} aria-hidden="true" />
            <span className={cn("truncate text-smoke", large ? "text-[10.5px]" : "text-[9.5px]")}>{label}</span>
            <span className={cn("ms-auto shrink-0 font-bold tabular-nums text-ink", large ? "text-[12px]" : "text-[10.5px]")}>
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PeakCard({ item, compact }: { item: { peak: string; height: number | null; forecast: MfForecast }; compact: boolean }) {
  const f = item.forecast;
  const today = f.days[0];
  const rest = f.days.slice(1);
  const large = !compact;
  // ستون در جریان = اولین بازهٔ واقعیِ منبع برای امروز — بازه‌های تزریقیِ
  // پشتیبانِ صبح (backfilled) رد می‌شوند تا همیشه ستونِ «الان» نمایش داده شود
  const current = today
    ? (today.periods.find((p) => !p.backfilled) ?? today.periods[0])
    : undefined;
  return (
    <Link
      href={`/peaks/${encodeURIComponent(item.peak)}`}
      aria-label={`پیش‌بینی دقیق قله ${item.peak}`}
      className={cn(
        "group block rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover hover:ring-1 hover:ring-lake/40",
        compact ? "p-3" : "p-4"
      )}
    >
      {/* سربرگ کارت — نام + ارتفاع */}
      <div className={cn("mb-2.5 flex items-center justify-between gap-2", large && "mb-3")}>
        <div className="flex min-w-0 items-center gap-1.5">
          <Mountain className={cn("shrink-0 text-lake", large ? "size-4.5" : "size-4")} aria-hidden="true" />
          <span className={cn("truncate font-extrabold text-forest-ink", compact ? "text-[13px]" : "text-sm")}>
            {item.peak}
          </span>
        </div>
        <span className="shrink-0 rounded-full bg-lake-tint px-2 py-0.5 text-[10px] font-bold tabular-nums text-lake">
          {item.height !== null ? `${toFa(item.height)} م` : f.elevation !== null ? `${toFa(f.elevation)} م` : ""}
        </span>
      </div>

      {/* پنل ستون در جریان امروز */}
      {current ? (
        <CurrentPanel p={current} large={large} />
      ) : !today ? (
        <div className="py-3 text-center text-[11px] text-smoke">دادهٔ امروز در دسترس نیست</div>
      ) : null}

      {/* نوار روزهای بعد — آیکون + بیشینهٔ دما */}
      {rest.length > 0 && (
        <div className={cn("flex items-center justify-between gap-1 border-t border-line", large ? "mt-3 pt-2.5" : "mt-2.5 pt-2")}>
          {rest.map((d) => {
            const noon = d.periods.find((p) => p.period === "PM") ?? d.periods[0];
            return (
              <div key={d.labelEn} className="flex min-w-0 flex-col items-center gap-0.5" title={d.label}>
                {noon ? (
                  <MfWeatherIcon
                    cond={noon.cond}
                    isNight={noon.isNight}
                    className={cn(large ? "size-4" : "size-3.5", iconTone(noon.cond, noon.isNight))}
                  />
                ) : null}
                <span className={cn("text-smoke", large ? "text-[10px]" : "text-[9.5px]")}>{d.label}</span>
                <span
                  className={cn("font-bold tabular-nums text-ink", large ? "text-[10.5px]" : "text-[9.5px]")}
                  dir="ltr"
                >
                  {noon?.tMax !== null && noon?.tMax !== undefined ? `${toFa(noon.tMax)}°` : "—"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Link>
  );
}

export function MfWeatherCards({ section, compact = false }: { section: "home" | "peaks"; compact?: boolean }) {
  const settings = useSettings();
  const wx = parseWeatherDisplay(settings.weatherDisplay);
  const provider = section === "home" ? wx.home.provider : wx.peaksPage.provider;

  const { data, isError, isLoading } = useQuery({
    queryKey: ["weather-display", section],
    queryFn: () =>
      fetch(`/api/weather-display?section=${section}`).then((r) => r.json() as Promise<{ ok: boolean; items?: { peak: string; height: number | null; forecast: MfForecast }[] }>),
    staleTime: 10 * 60 * 1000,
    // ارائه‌دهنده این بخش mountain-forecast نیست — باکس اصلاً رندر نمی‌شود
    enabled: provider === "mountain-forecast",
  });

  if (provider !== "mountain-forecast") return null;
  if (isError) return null;
  const items = data?.items ?? [];
  if (!isLoading && items.length === 0) return null;

  return (
    <div
      className={cn(
        "grid gap-3",
        section === "home"
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      )}
    >
      {items.length === 0
        ? Array.from({ length: section === "home" ? 4 : 5 }).map((_, i) => (
            <div key={i} className={cn("rounded-2xl border border-line bg-card/60 skeleton-fa", compact ? "h-[208px]" : "h-[248px]")} />
          ))
        : items.map((it) => <PeakCard key={it.peak} item={it} compact={compact} />)}
    </div>
  );
}
