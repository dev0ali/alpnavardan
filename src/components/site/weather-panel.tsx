"use client";

/**
 * WeatherSection — باکس واحد «وضعیت آب و هوا» برای صفحهٔ قله و صفحهٔ برنامه.
 *
 * بازطراحی بر اساس رفرنس weather-table-reimagined (فقط ظاهر؛ داده و منطق همان است):
 * - سوییچ تب: قرص‌های گرد داخل یک کپسول کارت‌مانند (rounded-full + ring + shadow-sm)
 *   و هم‌ردیف عنوان سکشن (justify-between) — تب فعال با آبی برند sky-brand (0A86C4).
 * - کارت بیرونی: rounded-3xl + shadow-xl + ring — جدول لبه‌به‌لبه داخل کارت و
 *   نوار پانویس منبع (ارتفاع / زمان دریافت) چسبیده به پایینِ همان کارت.
 * - سرستون جدول: دو ردیفهٔ آبی برند (روزها + بازه‌های روشن‌تر) با ستون چسبانِ راست
 *   که نام قله را بالا و ارتفاع (متر) را زیر آن نشان می‌دهد.
 * - بدنه: زبرای ملایم روی ردیف‌های زوج، جداکنندهٔ عمودی فقط بین گروه‌های روز،
 *   آیکون وضعیت با متن فارسی وضعیت زیر آن، باد به‌صورت عدد ساده با فلش جهت.
 *
 * رنگ دماها «بر اساس مقدار» است نه بر اساس سطر (درخواست کاربر):
 *   زیر صفر → آبی (lake) | صفر تا ۵ درجه → سرمه‌ای «فقط متن، بدون کادر»
 *   | بالای ۵ درجه → قرمز (bad) — یکسان برای هر سه سطر بیشینه/کمینه/حسی.
 *
 * ستون اول (برچسب سطرها) و متن زیر آیکون وضعیت‌ها: خاکستری و بدون بولد (درخواست کاربر).
 * همهٔ اعداد جدول بدون بولد؛ اعداد باد/بارش/سطح انجماد/طلوع/غروب همرنگ ارتفاع ابر
 * (ink/75) — به‌جز باد که طبق درخواست کاربر دوباره داخل قرص رنگی است؛
 * «پایهٔ ابر» به «ارتفاع ابر» تغییر نام یافت.
 * غروب ۲۴ساعته («17:07») در ستون ظهر؛ طلوع در ستون صبح.
 * سطرها فشرده (py-1) با جداکنندهٔ افقی نازک خاکستری روشن (border-line) بالا/پایین هر سطر.
 *
 * دو تب:
 *  ۱) «هواشناسی عمومی» (پیش‌فرض) — همان دادهٔ /api/weather (Open-Meteo).
 *  ۲) «هواشناسی دقیق کوهستان» — جدول ۶ روزهٔ کرال‌شده از mountain-forecast؛
 *     فقط اعضای سایت. میهمان: قفل + پیام ورود. لینک خالی: اصلاً ساخته نمی‌شود.
 *
 * اصول:
 * - درخواست کرال فقط وقتی زده می‌شود که عضو وارد‌شده خودش تب دقیق را باز کند
 *   (lazy + کش سمت سرور با بازهٔ قابل‌تنظیم پنل؛ پیش‌فرض ۶ ساعت) — فشار به منبع تقریباً صفر.
 * - همهٔ اعداد جدول فارسی‌اند؛ ترجمهٔ روزها/وضعیت‌ها و تبدیل تاریخ شمسی آفلاین انجام شده است.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp,
  BadgeCheck,
  CloudSun,
  Droplets,
  Gauge,
  ListTree,
  Lock,
  Loader2,
  Moon,
  Mountain,
  RefreshCcw,
  Sunrise,
  Sunset,
  Sun,
  Thermometer,
  TriangleAlert,
  Wind,
  Snowflake,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa, faToday, isoToJalali, FA_MONTHS } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { effectiveWeatherProvider, guestMaySeePrecise, parseWeatherDisplay, SITE_SETTINGS_DEFAULTS, weatherApiProvider } from "@/lib/site-settings";
import { useAuth } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";
import { MfWeatherIcon } from "@/components/site/weather-icons";
import { mfCondFa, mfCurrentPeriod, MF_CONDITION_FA } from "@/lib/mountain-forecast-shared";
import type { MfForecast, MfPeriod, MfDay } from "@/lib/mountain-forecast-shared";

/* ── دادهٔ عمومی /api/weather ── */

const WICON: Record<string, React.ComponentType<{ className?: string }>> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  "cloud-fog": CloudSun,
  wind: Wind,
  cloud: CloudSun,
  "cloud-rain": CloudSun,
  snow: Snowflake,
  storm: TriangleAlert,
};

interface WeatherItem {
  peak: string;
  condition: string;
  icon: string;
  tempFa: string;
  /** دمای حسی — apparent_temperature در Open-Meteo (خواستهٔ کاربر) */
  feelsLikeFa?: string;
  windFa: string;
  humidityFa: string;
  snowLineFa: string;
  sunrise?: string;
  sunset?: string;
  advisory?: { level: "good" | "caution" | "danger"; title: string; text: string };
  source?: "open-meteo" | "openweathermap" | "meteosource" | "mock";
  daily?: { label: string; icon: string; tMaxFa: string; tMinFa: string }[];
}

/** برچسب منبع دادهٔ عمومی — OWM/MeteoSource هم «زنده» هستند نه نمایشی؛ قبلاً
 *  دادهٔ زندهٔ این دو ارائه‌دهنده زیر برچسب «داده نمایشی» می‌رفت (باگ). */
const GENERAL_SOURCE_FA: Record<string, string> = {
  "open-meteo": "دادهٔ زندهٔ Open-Meteo",
  openweathermap: "دادهٔ زندهٔ OpenWeatherMap",
  meteosource: "دادهٔ زندهٔ MeteoSource",
  mock: "داده نمایشی روزانه",
};

/* ── باکس «وضعیت آب و هوا» در حالت ارائه‌دهندهٔ mountain-forecast (خواستهٔ کاربر) ──
 * همان جای باکس Open-Meteo پر می‌شود — یک کارت بزرگ تک‌قله‌ای از دادهٔ جدول
 * دقیق (کش مشترک getForecast؛ گرم‌شده با کرول خودکار در صورت فعال بودن).
 * طراحی موقتی است — کاربر بعداً طراحی اختصاصی خودش را جای آن می‌گذارد. */
function MfGeneralBox({ context, name }: { context: { type: "peak" | "program"; slug: string }; name: string }) {
  // فقط از مسیر WeatherSection رندر می‌شود که گیت داده را پاس کرده — میهمانِ حالت
  // «فقط اعضا» چون به دادهٔ MF دسترسی ندارد، جای این باکس هواشناسی عمومی
  // Open-Meteo می‌نشیند (تب دقیق برایش قفل/نیازمند ورود است).
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["mf-forecast", context.type, context.slug],
    queryFn: () =>
      fetch(`/api/mountain-forecast?type=${context.type}&slug=${encodeURIComponent(context.slug)}`).then(async (r) => {
        const d = (await r.json()) as { ok?: boolean; forecast?: MfForecast; error?: string };
        if (!r.ok || !d.ok || !d.forecast) throw new Error(d.error ?? "خطا در دریافت اطلاعات");
        return d.forecast;
      }),
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });

  if (isLoading) {
    return (
      <div className="space-y-2" role="status" aria-label="در حال دریافت وضعیت آب و هوا">
        <div className="h-24 rounded-xl skeleton-fa" />
        <div className="h-16 rounded-xl skeleton-fa" />
      </div>
    );
  }

  if (isError || !data) {
    const noUrl = error instanceof Error && error.message === "no-forecast-url";
    return (
      <div className="text-center py-8">
        <p className="text-sm text-smoke">
          {noUrl
            ? "برای این قله لینک mountain-forecast ثبت نشده — وضعیت عمومی در دسترس است."
            : "منبع موقتاً در دسترس نیست — بعداً دوباره تلاش کنید."}
        </p>
        {!noUrl && (
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-line bg-card px-4 h-9 text-[13px] font-bold text-forest-ink hover:bg-forest-tint transition-colors"
          >
            <RefreshCcw className="size-3.5" />
            تلاش مجدد
          </button>
        )}
      </div>
    );
  }

  const today = data.days[0];
  const rest = data.days.slice(1);
  const summary = data.summaries?.shortFa ?? data.summaries?.short ?? null;
  // بازهٔ «اکنون» بر پایهٔ ساعت تهران — نه لزوماً اولین بازهٔ کش (خواستهٔ کاربر:
  // در شب آفتاب دیده نشود؛ آیکون شب ماه است). کش کهنه هم به نزدیک‌ترین بازه می‌رسد.
  const nowPeriod = today ? mfCurrentPeriod(today.periods) : undefined;

  return (
    <div className="space-y-4">
      {/* وضعیت امروز — بزرگ مثل باکس Open-Meteo */}
      <div className="flex items-center gap-5 flex-wrap">
        <div className="flex items-center gap-4">
          {nowPeriod && (
            <MfWeatherIcon
              cond={nowPeriod.cond}
              isNight={nowPeriod.isNight}
              className={cn("size-12", nowPeriod.isNight ? "text-lake" : "text-sun")}
            />
          )}
          <div>
            <div className="font-display text-4xl text-forest-ink leading-none">
              {nowPeriod?.tMax !== null && nowPeriod?.tMax !== undefined ? `${toFa(nowPeriod.tMax)}°` : "—"}
            </div>
            <div className="text-xs text-smoke mt-1">
              {today
                ? `${today.label} ${today.dateNum !== null ? toFa(today.dateNum) : ""} — ${name} — ${nowPeriod?.periodFa ?? ""}`
                : name}
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[240px] space-y-1.5">
          {(today?.periods ?? []).map((p) => (
            <div key={p.period} className="flex items-center justify-between rounded-lg bg-cream/60 px-3 py-1.5 text-[12px] dark:bg-forest-tint/30">
              <span className="font-bold text-forest-ink">{p.periodFa}</span>
              <span className="text-smoke">{mfCondFa(p) || "—"}</span>
              <span className="font-bold tabular-nums text-ink">{p.tMax !== null ? `${toFa(p.tMax)}°` : "—"}</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-smoke" title={`باد ${p.windDirFa}`}>
                <Wind className="size-3.5 text-lake" aria-hidden="true" />
                {p.windSpeed !== null ? `${toFa(p.windSpeed)} km/h` : "—"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* نوار ۶ روز بعد */}
      {rest.length > 0 && (
        <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5 border-t border-line pt-3">
          {rest.map((d) => {
            const noon = d.periods.find((p) => p.period === "PM") ?? d.periods[0];
            return (
              <div key={d.labelEn} className="rounded-lg border border-line bg-card py-2 text-center">
                <div className="text-[10.5px] font-bold text-forest-ink">{d.label}</div>
                {noon && <MfWeatherIcon cond={noon.cond} isNight={noon.isNight} className="mx-auto mt-1 size-5 text-lake" />}
                <div className="mt-1 text-[10.5px] tabular-nums text-smoke">
                  {noon?.tMax !== null && noon?.tMax !== undefined ? `${toFa(noon.tMax)}°` : "—"}
                  {noon?.tMin !== null && noon?.tMin !== undefined ? ` / ${toFa(noon.tMin)}°` : ""}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* خلاصهٔ روزهای ۱–۳ — ترجمه در نمایش (translate:true) انجام شده است */}
      {summary && (
        <p className="rounded-xl bg-lake-tint/50 px-3.5 py-2.5 text-[12px] leading-6 text-forest-ink">{summary}</p>
      )}
      <p className="text-[10.5px] text-smoke flex items-center gap-1.5">
        <Gauge className="size-3" aria-hidden="true" />
        دادهٔ جدول دقیق mountain-forecast — کش مشترک با پنجرهٔ صعود و کرول خودکار
      </p>
    </div>
  );
}

function GeneralWeather({
  name,
  provider = "open-meteo",
}: {
  name: string;
  /** ارائه‌دهندهٔ پنل برای باکس وضعیت (OWM/MeteoSource واقعاً اعمال شود — قبلاً
   *   انتخاب این دو بی‌اثر بود و همیشه Open-Meteo می‌آمد؛ باگ) */
  provider?: "open-meteo" | "openweathermap" | "meteosource";
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["weather", name, provider],
    queryFn: () =>
      fetch(`/api/weather?peaks=${encodeURIComponent(name)}&provider=${provider}`).then((r) => r.json() as Promise<{ items: WeatherItem[] }>),
    enabled: name.trim() !== "",
    staleTime: 10 * 60 * 1000,
  });
  const w = data?.items?.[0];

  if (isLoading) return <div className="h-32 rounded-xl skeleton-fa" aria-hidden="true" />;
  if (!w) return null;
  const Icon = WICON[w.icon] ?? Sun;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5 flex-wrap">
        <div className="flex items-center gap-4">
          <Icon className="size-12 text-sun" />
          <div>
            <div className="font-display text-4xl text-forest-ink leading-none">{w.tempFa}°</div>
            <div className="text-xs text-smoke mt-1">{w.condition}</div>
          </div>
        </div>
        <div className="flex-1 min-w-[220px] grid grid-cols-3 lg:grid-cols-6 gap-2 text-center">
          {[
            ...(w.feelsLikeFa ? [{ icon: Thermometer, label: "دمای حسی", value: `${w.feelsLikeFa}°` }] : []),
            { icon: Wind, label: "باد", value: w.windFa },
            { icon: Droplets, label: "رطوبت", value: w.humidityFa },
            { icon: Snowflake, label: "خط برف", value: w.snowLineFa },
            { icon: Sunrise, label: "طلوع", value: w.sunrise ?? "—" },
            { icon: Sunset, label: "غروب", value: w.sunset ?? "—" },
          ].map(({ icon: I, label, value }) => (
            <div key={label} className="bg-card rounded-xl border border-line py-3 px-2">
              <I className="size-4.5 text-lake mx-auto" />
              <div className="text-[13px] font-bold text-ink mt-1">{value}</div>
              <div className="text-[11px] text-smoke">{label}</div>
            </div>
          ))}
        </div>
      </div>
      {w.daily && w.daily.length > 0 && (
        <div className="pt-4 border-t border-line grid grid-cols-5 gap-2">
          {w.daily.map((d) => {
            const DIcon = WICON[d.icon] ?? Sun;
            return (
              <div key={d.label} className="text-center bg-card border border-line rounded-lg py-2" title={`${d.label}: بیشینه ${d.tMaxFa} · کمینه ${d.tMinFa}`}>
                <span className="block text-[10px] font-medium text-smoke leading-none">{d.label}</span>
                <DIcon className="size-4.5 mx-auto mt-1.5 text-lake" />
                <span className="block text-[11px] font-bold text-ink mt-1.5 leading-none" dir="ltr">
                  {d.tMaxFa} / {d.tMinFa}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {w.advisory && (
        <div
          className={cn(
            "rounded-xl border p-3.5 flex items-start gap-3",
            w.advisory.level === "danger" && "border-bad/30 bg-bad/10",
            w.advisory.level === "caution" && "border-sun/40 bg-sun/10",
            w.advisory.level === "good" && "border-ok/30 bg-ok/10"
          )}
          role="status"
        >
          {w.advisory.level === "danger" ? (
            <TriangleAlert className="size-5 shrink-0 text-bad mt-0.5" />
          ) : w.advisory.level === "caution" ? (
            <CloudSun className="size-5 shrink-0 text-[#a8760c] mt-0.5" />
          ) : (
            <BadgeCheck className="size-5 shrink-0 text-ok mt-0.5" />
          )}
          <div>
            <div
              className={cn(
                "text-sm font-bold",
                w.advisory.level === "danger" && "text-bad",
                w.advisory.level === "caution" && "text-[#8a5f0a]",
                w.advisory.level === "good" && "text-ok"
              )}
            >
              {w.advisory.title}
            </div>
            <p className="text-[13px] text-ink/80 leading-6 mt-0.5">{w.advisory.text}</p>
          </div>
        </div>
      )}
      <p className="text-[11px] text-smoke flex items-center gap-1.5">
        <Gauge className="size-3.5" />
        دمای حسی و دما (°C) · باد (کیلومتر/ساعت) · رطوبت (٪) · خط برف (متر) — {GENERAL_SOURCE_FA[w.source ?? "mock"] ?? "دادهٔ زنده"}
      </p>
    </div>
  );
}

/* ── جدول هواشناسی دقیق — بازطراحی بر اساس رفرنس ── */

/** عدد فارسی با ممیز «٫» و منفی «−» — برای دما/بارش/باد. */
function faNum(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const s = Math.round(v * 10) / 10;
  return toFa(String(s)).replace(".", "٫").replace("-", "−");
}

/** «۰۷ آبان» از تاریخ میلادی کامل — تبدیل شمسی کاملاً آفلاین (jalaali). */
function faJalaliDayMonth(iso: string | null): string {
  if (!iso) return "";
  const p = isoToJalali(iso);
  if (!p) return "";
  return `${toFa(String(p.jd).padStart(2, "0"))} ${FA_MONTHS[p.jm - 1]}`;
}

/** «۰۷» و «آبان» جدا — برای برچسب افقیِ ریلِ روزِ بسته (روز هفته / تاریخ / ماه). */
function faJalaliParts(iso: string | null): { day: string; month: string } | null {
  if (!iso) return null;
  const p = isoToJalali(iso);
  if (!p) return null;
  return { day: toFa(String(p.jd).padStart(2, "0")), month: FA_MONTHS[p.jm - 1] };
}

/** عنوان باکس خلاصه از ستون‌های جدول — خواستهٔ کاربر:
 *  «خلاصه وضعیت هوا - روزهای {روز اولین ستون} تا {روز سومین ستون}»
 *  (و برای باکس دوم: چهارمین تا ششمین ستون) — مثال:
 *  «خلاصه وضعیت هوا - روزهای شنبه تا دوشنبه».
 *  اگر ستون‌ها در دسترس نبودند، به بازهٔ عددی برمی‌گردد. */
function summaryRangeTitleFa(days: MfDay[], fromIdx: number, toIdx: number): string {
  // «—» (خط فاصلهٔ منبع) هم مثل برچسب غایب رد می‌شود تا هرگز «روزهای — تا …» نسازد
  const clean = (s: string | undefined): string => {
    const t = s?.trim();
    return t && t !== "—" ? t : "";
  };
  const a = clean(days[fromIdx]?.label);
  const b = clean(days[toIdx]?.label);
  if (a && b) return `خلاصه وضعیت هوا - روزهای ${a} تا ${b}`;
  // تک‌ستونه (فقط شبِ امروز مانده) یا برچسب غایب → بازهٔ عددی، نه خط فاصله
  if (a) return `خلاصه وضعیت هوا - روز ${a}`;
  return `خلاصه وضعیت هوا - روزهای ${toFa(fromIdx + 1)} تا ${toFa(toIdx + 1)}`;
}

/**
 * رنگِ دما بر اساس «مقدار» (مرجع طراحی):
 *   t < 0 → آبی (mf-ink-cold) | t > 5 → قرمز (mf-ink-warm) | بین آن → رنگ متن
 */
function TempValue({ t, bold = false }: { t: number | null; bold?: boolean }) {
  if (t === null || !Number.isFinite(t)) {
    return (
      <span className="text-foreground/40" dir="ltr">
        —
      </span>
    );
  }
  const v = faNum(t);
  const weight = bold ? "font-bold tabular-nums" : "font-medium tabular-nums";
  if (t < 0) {
    return (
      <span className={cn("mf-ink-cold", weight)} dir="ltr">
        {v}°
      </span>
    );
  }
  if (t > 5) {
    return (
      <span className={cn("mf-ink-warm", weight)} dir="ltr">
        {v}°
      </span>
    );
  }
  return (
    <span className={cn("text-foreground", weight)} dir="ltr">
      {v}°
    </span>
  );
}

function RainValue({ v }: { v: number | null }) {
  if (v === null || !Number.isFinite(v)) {
    return <span className="text-foreground/40">—</span>;
  }
  if (v > 0) {
    return (
      <span
        className="inline-flex items-center rounded-md bg-sky-brand/12 px-1.5 py-0.5 text-xs font-bold text-sky-brand tabular-nums"
        dir="ltr"
      >
        {faNum(v)}
      </span>
    );
  }
  return (
    <span className="text-foreground/75 tabular-nums" dir="ltr">
      {faNum(v)}
    </span>
  );
}

/**
 * تُن قرص باد:
 *   زیر ۳۰ → خنثی | ۳۰ تا ۳۹ → کهربایی ملایم | ۴۰ تا ۶۰ → نارنجی | بالای ۶۰ → قرمز خطر
 */
function windTone(kmh: number): string {
  if (kmh < 30) return "border border-line/80 bg-sand/75 text-foreground/85 dark:bg-card/80";
  if (kmh < 40) return "border border-amber-500/30 bg-amber-500/14 text-amber-800 dark:text-amber-300";
  if (kmh <= 60) return "border border-orange-500/35 bg-orange-500/15 text-orange-700 dark:text-orange-300";
  return "border border-bad/35 bg-bad/15 text-bad font-bold";
}

/** عدد باد — داخل نشانگر خوانا + فلش جهت */
function WindBadge({ p }: { p: MfPeriod }) {
  if (p.windSpeed === null || !Number.isFinite(p.windSpeed)) {
    return <span className="text-foreground/40">—</span>;
  }
  const label = `باد ${faNum(p.windSpeed)} کیلومتر بر ساعت${p.windDirFa ? ` از سمت ${p.windDirFa}` : ""}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums",
        windTone(p.windSpeed)
      )}
    >
      <ArrowUp
        className="size-3 shrink-0"
        style={{ transform: `rotate(${p.windDeg ?? 0}deg)` }}
        aria-hidden="true"
      />
      {toFa(Math.round(p.windSpeed))}
    </span>
  );
}

/** تُن آیکون وضعیت — خورشید کهربایی، بارش آبی، رعد قرمز، بقیه خنثی. */
const RAINY_CONDS = new Set(["drizzle", "rain-showers", "rain", "heavy-rain", "sleet-showers", "sleet", "snow-showers", "snow", "heavy-snow"]);
function condTone(cond: string, isNight: boolean): string {
  if (cond === "clear") return isNight ? "text-muted-foreground" : "text-sun";
  if (cond === "thunder") return "text-bad";
  if (RAINY_CONDS.has(cond)) return "text-lake";
  return "text-muted-foreground";
}

/** ارتفاع عددی با جداکنندهٔ هزارگان فارسی — برای سطح انجماد/پایهٔ ابر. */
function faMeters(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  return toFa(String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
}

/**
 * هشدارِ روز — بر پایهٔ بیشترین باد آن روز و رگبار برف:
 *   باد بالای ۶۰ + رگبار برف → «خطر کولاک شدید» | باد بالای ۶۰ → «خطر طوفان شدید»
 *   باد ۴۰ تا ۶۰ + رگبار برف → «هشدار کولاک» | باد ۴۰ تا ۶۰ → «هشدار وزش باد»
 *   رگبار برف با باد ضعیف → «رگبار برف»
 */
interface MfDayAlert {
  kind: "danger" | "warn" | "snow";
  text: string;
  /** هشدارهای کولاک/برف آیکون دانه‌برف هم دارند */
  snowIcon: boolean;
}

function dayAlert(d: MfDay): MfDayAlert | null {
  const maxWind = d.periods.reduce((m, p) => Math.max(m, p.windSpeed ?? 0), 0);
  const snowy = d.periods.some((p) => p.cond === "snow-showers" || p.cond === "snow" || p.cond === "heavy-snow");
  const strong = maxWind > 60;
  const mild = maxWind >= 40 && maxWind <= 60;
  if (strong && snowy) return { kind: "danger", text: "خطر کولاک شدید", snowIcon: true };
  if (strong) return { kind: "danger", text: "خطر طوفان شدید", snowIcon: false };
  if (mild && snowy) return { kind: "warn", text: "هشدار کولاک", snowIcon: true };
  if (mild) return { kind: "warn", text: "هشدار وزش باد", snowIcon: false };
  if (snowy) return { kind: "snow", text: "رگبار برف", snowIcon: true };
  return null;
}

/** استایل یکپارچهٔ هشدار و خطر در ریل بسته و سرستون باز */
function alertTheme(alert: MfDayAlert) {
  if (alert.kind === "danger") {
    return {
      Icon: TriangleAlert,
      railBg: "bg-gradient-to-b from-rose-50/95 via-rose-50/45 to-[#f6f9fc] dark:from-rose-950/45 dark:via-rose-950/20 dark:to-card",
      topAccent: "border-t-[3px] border-t-bad",
      iconWrap: "bg-bad/14 text-bad border border-bad/25",
      railTag: "bg-bad text-white shadow-xs",
      headerChip: "bg-bad text-white shadow-xs",
      dateColor: "text-bad dark:text-rose-300",
    };
  }
  if (alert.kind === "warn") {
    return {
      Icon: TriangleAlert,
      railBg: "bg-gradient-to-b from-amber-50/95 via-amber-50/45 to-[#f6f9fc] dark:from-amber-950/40 dark:via-amber-950/15 dark:to-card",
      topAccent: "border-t-[3px] border-t-amber-500",
      iconWrap: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30",
      railTag: "bg-amber-500/18 text-amber-900 dark:text-amber-200 border border-amber-500/35",
      headerChip: "bg-amber-400 text-amber-950 shadow-xs",
      dateColor: "text-amber-800 dark:text-amber-300",
    };
  }
  return {
    Icon: Snowflake,
    railBg: "bg-gradient-to-b from-sky-50/95 via-sky-50/45 to-[#f6f9fc] dark:from-sky-950/35 dark:via-sky-950/15 dark:to-card",
    topAccent: "border-t-[3px] border-t-sky-brand",
    iconWrap: "bg-sky-brand/12 text-sky-brand border border-sky-brand/25",
    railTag: "bg-sky-brand/14 text-forest-ink border border-sky-brand/25",
    headerChip: "bg-white/20 text-white border border-white/30",
    dateColor: "text-sky-brand",
  };
}

interface MfRowSpec {
  key: string;
  /** آیکونِ برچسب سطر (کم‌رنگ، مثل مرجع) */
  icon: React.ReactNode;
  /** متنِ برچسب سطر */
  label: React.ReactNode;
  cell: (p: MfPeriod, d: MfDay) => React.ReactNode;
}

/* ── عرض ستون‌های جدول هواشناسی (پیکسل) ──
 * ستونِ برچسب‌ها/نام قله باریک‌تر از مرجع تا جای یک روزِ بازِ دوم باز شود؛
 * پنلِ روزهای بسته هم باریک‌تر تا فضای خالی نماند. */
const MF_COL_LABEL = 156; // نام قله + عنوان سطرها
const MF_COL_PERIOD = 64; // هر ستونِ صبح/ظهر/شب
const MF_COL_PANEL = 56; // پنلِ عمودیِ روزِ بسته

/** useLayoutEffect بدون هشدار SSR — برای سنجش عرض کادر پیش از رنگ‌آمیزی اولیه. */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function ForecastTable({ forecast, name }: { forecast: MfForecast; name?: string }) {
  const rows: MfRowSpec[] = [
    {
      key: "cond",
      icon: <CloudSun className="size-4" aria-hidden="true" />,
      label: "وضعیت",
      cell: (p) => (
        <div className="flex flex-col items-center gap-0.5 py-0.5">
          <MfWeatherIcon cond={p.cond} isNight={p.isNight} className={cn("size-5 shrink-0", condTone(p.cond, p.isNight))} />
          <span className="text-[11px] font-medium text-muted-foreground">{mfCondFa(p) || MF_CONDITION_FA[p.cond] || p.condFa}</span>
        </div>
      ),
    },
    {
      key: "wind",
      icon: <Wind className="size-4" aria-hidden="true" />,
      label: (
        <>
          باد <span dir="ltr" className="text-[11px] opacity-75">(km/h)</span>
        </>
      ),
      cell: (p) => <WindBadge p={p} />,
    },
    {
      key: "rain",
      icon: <Droplets className="size-4" aria-hidden="true" />,
      label: (
        <>
          بارش <span dir="ltr" className="text-[11px] opacity-75">(mm)</span>
        </>
      ),
      cell: (p) => <RainValue v={p.rainMm} />,
    },
    {
      key: "freezing",
      icon: <Thermometer className="size-4" aria-hidden="true" />,
      label: (
        <>
          سطح انجماد <span dir="ltr" className="text-[11px] opacity-75">(m)</span>
        </>
      ),
      cell: (p) =>
        p.freezingLevel === null ? (
          <span className="text-foreground/40">—</span>
        ) : (
          <span className="text-foreground/90 tabular-nums" title="ارتفاعی که دما صفر درجه است؛ بالاتر از آن بارش برفی است">
            {faMeters(p.freezingLevel)}
          </span>
        ),
    },
    {
      key: "cloud",
      icon: <CloudSun className="size-4" aria-hidden="true" />,
      label: (
        <>
          ارتفاع ابر <span dir="ltr" className="text-[11px] opacity-75">(m)</span>
        </>
      ),
      cell: (p) =>
        p.cloudBase === null ? (
          <span className="text-foreground/40">—</span>
        ) : (
          <span className="text-foreground/90 tabular-nums" title="ارتفاعی که ابرها از آن بالا شکل می‌گیرند">
            {faMeters(p.cloudBase)}
          </span>
        ),
    },
    {
      key: "tmax",
      icon: <Thermometer className="size-4" aria-hidden="true" />,
      label: (
        <>
          بیشینه <span dir="ltr" className="text-[11px] opacity-75">(°C)</span>
        </>
      ),
      cell: (p) => <TempValue t={p.tMax} bold />,
    },
    {
      key: "tmin",
      icon: <Thermometer className="size-4" aria-hidden="true" />,
      label: (
        <>
          کمینه <span dir="ltr" className="text-[11px] opacity-75">(°C)</span>
        </>
      ),
      cell: (p) => <TempValue t={p.tMin} bold />,
    },
    {
      key: "chill",
      icon: <Snowflake className="size-4" aria-hidden="true" />,
      label: (
        <>
          دمای حسی <span dir="ltr" className="text-[11px] opacity-75">(°C)</span>
        </>
      ),
      cell: (p) => <TempValue t={p.chill} />,
    },
    // دمای ارتفاع‌های میانی (بین قله و Base؛ خودِ قله و Base حذف) — از گراف دمای همان صفحه
    ...(forecast.levels ?? []).map((lv) => ({
      key: `level-${lv.elevation}`,
      icon: <Mountain className="size-4" aria-hidden="true" />,
      label: `${toFa(lv.elevation)} متر`,
      cell: (p: MfPeriod, d: MfDay) => <TempValue t={lv.temps[`${d.dateIso ?? d.labelEn}~${p.period}`] ?? null} />,
    })),
    {
      // طلوع فقط در ستون «صبح» و غروب فقط در ستون «ظهر» مقدار دارد (خواستهٔ کاربر)
      key: "sunrise",
      icon: <Sunrise className="size-4" aria-hidden="true" />,
      label: "طلوع",
      cell: (p) =>
        p.sunrise ? (
          <span className="text-foreground" dir="ltr" title="طلوع خورشید">
            {toFa(p.sunrise)}
          </span>
        ) : (
          <span className="text-foreground/50">—</span>
        ),
    },
    {
      key: "sunset",
      icon: <Sunset className="size-4" aria-hidden="true" />,
      label: "غروب",
      cell: (p) =>
        p.sunset ? (
          <span className="text-foreground" dir="ltr" title="غروب خورشید">
            {toFa(p.sunset)}
          </span>
        ) : (
          <span className="text-foreground/50">—</span>
        ),
    },
  ];

  /** روزهای هفته — روز اول «امروز» است. */
  const days = forecast.days;
  /**
   * آکاردئونِ «skyfold»: دو روز باز (امروز + یک روزِ منتخب) هر وقت در عرض کادر
   * جا شوند، وگرنه فقط یک روز. روزهای بسته هرکدام یک پنلِ باریکِ عمودی (نام روز +
   * تاریخ، چرخیده) هستند که از سرِ تا ته جدول کشیده می‌شود؛ با کلیک روی پنل،
   * همان روز باز می‌شود و روزِ بازِ قبلی بسته.
   */
  const [pick, setPick] = useState<number | null>(null);
  /** آیا عرضِ کادر برای دو روزِ باز کافی است؟ */
  const [canTwo, setCanTwo] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  /**
   * روزهایی که داده (بازه) دارند — «امروز» وقتی بازه‌های گذشته‌اش حذف شده باشد
   * ممکن است فقط شب یا حتی هیچ بازه‌ای داشته باشد؛ چنین روزی پنلِ بسته می‌شود تا
   * ستونِ خالی در جدول نیفتد و عرضِ ستون‌های دیگر پر شود.
   */
  const dataDayIdx = days.map((d, di) => (d.periods.length > 0 ? di : -1)).filter((di) => di >= 0);
  /** شمار کل سطرها — پنلِ روزِ بسته از همین تعداد سطر عبور می‌کند */
  const totalRows = rows.length + 2;
  /** ارجاع سرستون روزها — برای آوردن ستونِ تازه‌باز در کادر قاب */
  const headRefs = useRef<Array<HTMLTableCellElement | null>>([]);

  /** روزهای باز — به ترتیبِ تقویم (امروز + روزِ منتخب) */
  const openDays = (() => {
    const first = dataDayIdx[0];
    if (first === undefined) return [];
    const second = dataDayIdx[1];
    const chosen = pick !== null && dataDayIdx.includes(pick) ? pick : undefined;
    if (!canTwo) return chosen !== undefined ? [chosen] : [first];
    if (chosen !== undefined && chosen !== first) return [first, chosen];
    return second !== undefined ? [first, second] : [first];
  })();
  const openSet = new Set(openDays);
  const closedDays = days.map((_, di) => di).filter((di) => !openSet.has(di));
  /** سلول‌های دادهٔ روزهای باز همراه با فلگ شروع روز جدید برای خط جداکنندهٔ دقیق */
  const openCells = openDays.flatMap((di) =>
    days[di].periods.map((p, pi) => ({ p, d: days[di], isDayStart: pi === 0 }))
  );
  /**
   * حداقل عرضی که دو روزِ باز در آن جا می‌شوند — با بازه‌های واقعیِ همان دو روز
   * حساب می‌شود تا وقتی «امروز» بازه‌های گذشته‌اش را از دست داده، جای کمتری
   * لازم باشد و زودتر جا شود.
   */
  const needTwo =
    MF_COL_LABEL +
    (dataDayIdx[0] !== undefined ? days[dataDayIdx[0]].periods.length : 0) * MF_COL_PERIOD +
    (dataDayIdx[1] !== undefined ? days[dataDayIdx[1]].periods.length : 0) * MF_COL_PERIOD +
    Math.max(0, days.length - 2) * MF_COL_PANEL;
  /** حداقل عرضِ جدول — تا در صفحه‌های باریک، ستون‌ها له نشوند و جدول اسکرول شود */
  const minWidth = MF_COL_LABEL + openCells.length * MF_COL_PERIOD + closedDays.length * MF_COL_PANEL;

  /** سنجش عرض کادر — دو روز باز فقط وقتی که واقعاً جا شوند */
  useIsoLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const check = () => setCanTwo(wrap.clientWidth >= needTwo);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [needTwo]);

  /** باز کردن یک روز — روزِ بازِ قبلی خودکار بسته می‌شود (آکاردئون) */
  const toggleDay = (di: number) => {
    if (days[di]?.periods.length === 0) return;
    setPick(di);
    window.requestAnimationFrame(() => {
      headRefs.current[di]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };

  return (
    <div ref={wrapRef} className="overflow-x-auto scrollbar-slim">
      <table
        style={{ minWidth }}
        className="w-full table-fixed border-collapse text-sm"
      >
        <colgroup>
          <col style={{ width: MF_COL_LABEL }} />
          {days.map((d, di) =>
            openSet.has(di) ? (
              d.periods.map((_, pi) => <col key={`c-${di}-${pi}`} />)
            ) : (
              <col key={`p-${di}`} style={{ width: MF_COL_PANEL }} />
            )
          )}
        </colgroup>
        <tbody>
          {/* ── ردیف سرستون روزها ── */}
          <tr className="mf-bg-header mf-ink-header">
            <td
              rowSpan={2}
              className="sticky right-0 z-20 mf-bg-header px-3.5 py-3 align-middle shadow-[-6px_0_12px_-6px_rgba(0,0,0,0.18)]"
            >
              <div className="flex items-center gap-1.5 text-[15px] font-extrabold leading-snug">
                <Mountain className="size-4 shrink-0 text-white/85" aria-hidden="true" />
                <span className="truncate">{name ?? "پیش‌بینی کوهستان"}</span>
              </div>
              {forecast.elevation !== null ? (
                <div className="mt-1 ps-5.5 text-xs font-semibold text-white/85 tabular-nums">
                  ارتفاع {faMeters(forecast.elevation)} متر
                </div>
              ) : null}
            </td>
            {days.map((d, di) => {
              const parts = faJalaliParts(d.dateIso);
              const alert = dayAlert(d);
              const theme = alert ? alertTheme(alert) : null;

              /* روزِ باز — سرستون کامل با نشانگر هشدار/خطر در صورت وجود */
              if (openSet.has(di)) {
                return (
                  <td
                    key={`open-${di}`}
                    ref={(el) => {
                      headRefs.current[di] = el;
                    }}
                    colSpan={d.periods.length}
                    className="mf-day-open border-s-2 border-white/30 px-2 pt-2.5 pb-2 text-center align-middle"
                  >
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <span className="text-[15px] font-extrabold">{d.label}</span>
                      {alert && theme ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-bold leading-4",
                            theme.headerChip
                          )}
                        >
                          {alert.snowIcon && alert.kind !== "snow" ? (
                            <Snowflake className="size-3 shrink-0" aria-hidden="true" />
                          ) : null}
                          <theme.Icon className="size-3 shrink-0" aria-hidden="true" />
                          {alert.text}
                        </span>
                      ) : null}
                    </div>
                    {d.dateIso ? (
                      <div className="mt-0.5 text-[11px] font-medium text-white/85">{faJalaliDayMonth(d.dateIso)} ماه</div>
                    ) : d.dateNum !== null ? (
                      <div className="mt-0.5 text-[11px] font-medium text-white/85">{toFa(d.dateNum)}</div>
                    ) : null}
                  </td>
                );
              }

              /* روزِ بسته — ریل عمودی ساختاریافته با آیکون ایستاده، وضعیت خوانا و تاریخ هم‌تراز */
              const noon = d.periods.find((p) => p.period === "PM") ?? d.periods[0];
              const railMaxWind = d.periods.reduce((m, p) => Math.max(m, p.windSpeed ?? 0), 0);
              return (
                <td
                  key={`closed-${di}`}
                  ref={(el) => {
                    headRefs.current[di] = el;
                  }}
                  rowSpan={totalRows}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleDay(di)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleDay(di);
                    }
                  }}
                  aria-label={`باز کردن پیش‌بینی ${d.label}${alert ? ` (${alert.text})` : ""}`}
                  title={`کلیک برای باز کردن پیش‌بینی ${d.label}`}
                  className={cn(
                    "mf-day-open group cursor-pointer border-s-2 border-card px-1 py-3 text-center align-top transition-all hover:brightness-[0.97]",
                    theme ? cn(theme.railBg, theme.topAccent) : "mf-bg-collapsed mf-ink-collapsed"
                  )}
                >
                  <div className="flex h-full min-h-[340px] flex-col items-center justify-between gap-3">
                    {/* ناحیه ۱ (بالا): آیکون ایستاده و واضح وضعیت یا هشدار روز */}
                    <div className="flex flex-col items-center gap-1.5 pt-1">
                      {alert && theme ? (
                        <span
                          className={cn(
                            "flex items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5",
                            theme.iconWrap
                          )}
                        >
                          {alert.kind !== "snow" && alert.snowIcon ? (
                            <Snowflake className="size-3.5 shrink-0" aria-hidden="true" />
                          ) : null}
                          <theme.Icon className="size-4 shrink-0" aria-hidden="true" />
                        </span>
                      ) : noon ? (
                        <span className="flex size-8 items-center justify-center rounded-xl border border-line/70 bg-card/80 shadow-2xs">
                          <MfWeatherIcon
                            cond={noon.cond}
                            isNight={noon.isNight}
                            className={cn("size-4.5", condTone(noon.cond, noon.isNight))}
                          />
                        </span>
                      ) : null}
                    </div>

                    {/* ناحیه ۲ (میانه): برچسب عمودی هشدار/خطر یا خلاصه دما/باد در روزهای عادی */}
                    <div className="flex flex-1 items-center justify-center py-1">
                      {alert && theme ? (
                        <span
                          className={cn(
                            "whitespace-nowrap rounded-lg px-1.5 py-2.5 text-[11px] font-bold leading-none [writing-mode:vertical-rl]",
                            theme.railTag
                          )}
                        >
                          {alert.text}
                        </span>
                      ) : noon ? (
                        <span className="flex flex-col items-center gap-1.5 text-[10.5px] font-semibold text-smoke tabular-nums">
                          {noon.tMax !== null ? <TempValue t={noon.tMax} bold /> : null}
                          {railMaxWind > 0 ? (
                            <span className="text-[10px] opacity-80" title="بیشینه سرعت باد">
                              {toFa(Math.round(railMaxWind))}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </div>

                    {/* ناحیه ۳ (پایین): نام روز و تاریخ هم‌تراز در همهٔ ریل‌ها */}
                    <div className="flex flex-col items-center pb-1">
                      <span
                        className={cn(
                          "inline-block whitespace-nowrap text-[13px] font-bold [writing-mode:vertical-rl] transition-transform group-hover:scale-[1.03]",
                          theme ? theme.dateColor : "mf-ink-collapsed"
                        )}
                      >
                        {d.label} {parts ? parts.day : d.dateNum !== null ? toFa(d.dateNum) : ""}{" "}
                        {parts ? parts.month : ""}
                      </span>
                    </div>
                  </div>
                </td>
              );
            })}
          </tr>

          {/* ── ردیف بازه‌ها — صبح / ظهر / شب با آیکون کوچک ── */}
          <tr className="mf-bg-soft mf-ink-header">
            {openCells.map(({ p, isDayStart }, i) => (
              <td
                key={`${i}-${p.period}`}
                className={cn(
                  "mf-day-open py-1.5 text-center text-xs font-semibold",
                  isDayStart ? "border-s-2 border-white/30" : "border-s border-white/15"
                )}
              >
                <span className="inline-flex items-center justify-center gap-1">
                  {p.period === "AM" ? (
                    <Sunrise className="size-3 opacity-80" aria-hidden="true" />
                  ) : p.period === "PM" ? (
                    <Sun className="size-3 opacity-80" aria-hidden="true" />
                  ) : (
                    <Moon className="size-3 opacity-80" aria-hidden="true" />
                  )}
                  {p.periodFa}
                </span>
              </td>
            ))}
          </tr>

          {/* ── بدنهٔ داده‌ها — ستون برچسب چسبان + خطوط جداکنندهٔ روزها ── */}
          {rows.map(({ key, icon, label, cell }, ri) => {
            const stripe = ri % 2 === 1;
            return (
              <tr
                key={key}
                className={cn(
                  "border-t border-line/80 transition-colors hover:bg-sky-brand/[0.04]",
                  stripe ? "mf-bg-stripe" : "bg-card"
                )}
              >
                <td
                  className={cn(
                    "sticky right-0 z-10 whitespace-nowrap px-3 py-1.5 text-[13px] font-medium text-muted-foreground shadow-[-4px_0_10px_-6px_rgba(0,0,0,0.08)]",
                    stripe ? "mf-bg-stripe" : "bg-card"
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <span className="opacity-80">{icon}</span>
                    <span>{label}</span>
                  </span>
                </td>
                {openCells.map(({ p, d, isDayStart }, i) => (
                  <td
                    key={`${i}-${d.labelEn}-${p.period}`}
                    className={cn(
                      "mf-day-open px-1.5 py-1.5 text-center text-foreground tabular-nums",
                      isDayStart ? "border-s-2 border-line" : "border-s border-line/40"
                    )}
                  >
                    {cell(p, d)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** نوار پانویس منبع و راهنمای رنگ سرعت باد — داخل کارت و چسبیده به پایین */
function ForecastFooter({ forecast }: { forecast: MfForecast }) {
  const at = new Date(forecast.fetchedAt);
  const timeLabel = Number.isFinite(at.getTime())
    ? `${toFa(String(at.getHours()).padStart(2, "0"))}:${toFa(String(at.getMinutes()).padStart(2, "0"))}`
    : "";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sand/25 px-4 py-3 text-xs text-muted-foreground dark:bg-card/50">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Mountain className="size-3.5 text-sky-brand" aria-hidden="true" />
          ارتفاع قله: {forecast.elevation !== null ? `${faMeters(forecast.elevation)} متر` : "—"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <RefreshCcw className="size-3.5 text-sky-brand" aria-hidden="true" />
          دریافت: {faToday(at)}
          {timeLabel ? ` — ساعت ${timeLabel}` : ""}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
        <span className="font-semibold text-smoke">شدت باد (km/h):</span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-amber-500" />
          {toFa(30)}–{toFa(39)} احتیاط
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-orange-500" />
          {toFa(40)}–{toFa(60)} هشدار
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-full bg-bad" />
          +{toFa(60)} خطر
        </span>
      </div>
    </div>
  );
}

/** باکس اطلاع‌رسانی خلاصهٔ وضعیت هوا — فقط در تب هواشناسی کوهستان (اعضا).
 *  حالت «google» (خواستهٔ کاربر): ترجمه «خودکار» است — به محض رسیدن متن انگلیسی،
 *  همان مرورگر بازدیدکننده بدون هیچ دکمه و بدون API/مدارک آن را به فارسی
 *  برمی‌گرداند؛ نشد → همان انگلیسی می‌ماند. هر متن سرور فقط یک‌بار تلاش می‌شود. */
function SummaryNote({ title, text, auto = false }: { title: string; text: string; auto?: boolean }) {
  const [shown, setShown] = useState(text);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [lastText, setLastText] = useState(text);
  // هر متن انگلیسیِ سرور فقط یک‌بار به‌طور خودکار ترجمه می‌شود — تا شکست، لوپ بی‌نهایت نسازد
  const attemptedRef = useRef<string | null>(null);
  // تلاشِ در جریان — تا تغییر state، افکت دوباره اجرا نشود و تلاش لغو نشود
  const inFlightRef = useRef(false);
  // شمارندهٔ تلاش — «تلاش دوباره» با بالا بردنش افکت را دوباره اجرا می‌کند
  const [attemptSeq, setAttemptSeq] = useState(0);
  // متن تازه از سرور (refetch/کرال جدید) → خروجی نمایشی به حالت اول
  // (الگوی توصیه‌شدهٔ ری‌اکت: تنظیم state حین رندر هنگام تغییر prop)
  if (lastText !== text) {
    setLastText(text);
    setShown(text);
    setState("idle");
  }

  // ترجمهٔ خودکار — فقط برای متن اصلی انگلیسی سرور؛ خروجی فارسی دیگر تلاش نمی‌شود
  // (ترجمهٔ گوگل گاهی واژهٔ لاتین را داخل فارسی نگه می‌دارد → شرط «حروف لاتین» کافی نیست)
  // نکته: state عمداً در deps نیست — رفتن به «loading» نباید تلاشِ در جریان را لغو کند.
  useEffect(() => {
    if (!auto) return;
    if (shown !== text || attemptedRef.current === text) return;
    if (!/[A-Za-z]/.test(text)) return;
    if (inFlightRef.current) return;
    attemptedRef.current = text;
    inFlightRef.current = true;
    let cancelled = false;
    let settled = false;
    // نشان «در حال ترجمه» — خارج از بدنهٔ سنکرون افکت (قانون react-hooks/set-state-in-effect)؛
    // اگر ترجمه پیش از تایمر تمام شد (کش memo)، نباید حالت loading گیر کند → گارد settled
    const busyTimer = window.setTimeout(() => {
      if (!cancelled && !settled) setState("loading");
    }, 0);
    clientTranslateEnToFa(text)
      .then((fa) => {
        settled = true;
        inFlightRef.current = false;
        if (cancelled) return;
        setShown(fa);
        setState("idle");
      })
      .catch(() => {
        settled = true;
        inFlightRef.current = false;
        if (cancelled) return;
        setState("error");
      });
    return () => {
      cancelled = true;
      inFlightRef.current = false;
      window.clearTimeout(busyTimer);
    };
  }, [auto, shown, text, attemptSeq]);

  // تلاش دوباره — فقط بعد از شکست خودکار (بازنشانی گارد یک‌بارمصرف + اجرای دوبارهٔ افکت)
  const retry = () => {
    attemptedRef.current = null;
    setShown(text);
    setState("idle");
    setAttemptSeq((s) => s + 1);
  };

  return (
    <div className="flex items-start gap-3 rounded-xl border border-sky-brand/25 bg-card p-3.5" role="note">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-sky-brand/10">
        <ListTree className="size-4.5 text-sky-brand" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold text-sky-brand">{title}</div>
        <p className="mt-1 text-[13px] leading-6 text-ink/85" dir="auto">
          {shown}
        </p>
        {state === "loading" && (
          <p className="mt-1 flex items-center gap-1.5 text-[11px] leading-5 text-smoke">
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            در حال ترجمهٔ خودکار در مرورگر…
          </p>
        )}
        {state === "error" && (
          <p className="mt-1 text-[11px] leading-5 text-bad">
            ترجمه انجام نشد —{" "}
            <button
              type="button"
              onClick={retry}
              className="font-bold underline underline-offset-2 hover:opacity-80"
            >
              تلاش دوباره
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

/* ── تب دقیق — گیت عضویت + واکشی تنبل ── */

/** پاسخ gtx گوگل → متن ترجمه‌شده (آرایه‌ای از سگمنت‌ها [ترجمه، اصلی، …]). */
function parseGtxFa(data: unknown): string {
  const segs = Array.isArray(data) && Array.isArray(data[0]) ? (data[0] as unknown[]) : null;
  const out = (segs ?? [])
    .map((s) => (Array.isArray(s) ? String(s[0] ?? "") : ""))
    .join("")
    .trim();
  return out;
}

/* حافظهٔ نشست برای ترجمه‌های خودکار — ریمونت/بازگشتن به تب، درخواست تازه به گوگل نمی‌زند */
const gtMemo = new Map<string, string>();

/** سقف حافظهٔ نشست ترجمه — قدیمی‌ترین ورودی حذف می‌شود */
function gtMemoSet(k: string, v: string) {
  if (gtMemo.size >= 60) {
    const first = gtMemo.keys().next().value;
    if (first !== undefined) gtMemo.delete(first);
  }
  gtMemo.set(k, v);
}

/**
 * ترجمهٔ خودکار سمت مرورگر (حالت google — خواستهٔ کاربر: «نیازی به API نداره»).
 * ۱) مستقیم از مرورگر به endpoint عمومی گوگل (بدون کلید) — پاسخ موفق، CORS باز دارد
 * ۲) اگر مرورگر نتوانست (CORS/افزونه/شبکه) → رلهٔ هم‌مبدا بدون‌کلید خود سایت
 * هر دو مسیر رایگان و بی‌مدارک‌اند و به mountain-forecast کاری ندارند.
 */
async function clientTranslateEnToFa(text: string): Promise<string> {
  const trimmed = text.replace(/\s+/g, " ").trim().slice(0, 1800);
  const memo = gtMemo.get(trimmed);
  if (memo) return memo;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url);
    if (res.ok) {
      const fa = parseGtxFa(await res.json());
      if (fa) {
        gtMemoSet(trimmed, fa);
        return fa;
      }
    }
  } catch {
    /* مستقیم نشد → رله */
  }
  const res = await fetch(`/api/translate-fa?q=${encodeURIComponent(trimmed)}`);
  const d = (await res.json()) as { ok?: boolean; text?: string };
  if (res.ok && d.ok && d.text) {
    gtMemoSet(trimmed, d.text);
    return d.text;
  }
  throw new Error("translate-failed");
}

function PreciseWeather({ context, name }: { context: { type: "peak" | "program"; slug: string }; name: string }) {
  const user = useAuth((s) => s.user);
  const openLogin = useUi((s) => s.openLogin);
  // حالت ترجمهٔ خودکار مرورگر — انتخاب ادمین در: تنظیمات سایت ← هواشناسی
  const settings = useSettings();
  const googleAuto = (settings.weatherTranslateProvider ?? "") === "google";
  // گیت «نمایش دقیق» از مرجع واحد تنظیمات: میهمان فقط وقتی مجاز است که
  // سرویس‌دهندهٔ میهمان mountain-forecast باشد (سرور هم همان را بررسی می‌کند).
  // قبلاً این سوییچ در این تب بی‌اثر بود و میهمان حالت عمومی به قفل میخورد (باگ).
  const guestAllowed = guestMaySeePrecise(parseWeatherDisplay(settings.weatherDisplay));

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["mf-forecast", context.type, context.slug],
    queryFn: () =>
      fetch(`/api/mountain-forecast?type=${context.type}&slug=${encodeURIComponent(context.slug)}`).then(async (r) => {
        const d = (await r.json()) as { ok?: boolean; forecast?: MfForecast; error?: string };
        if (!r.ok || !d.ok || !d.forecast) throw new Error(d.error ?? "خطا در دریافت اطلاعات");
        return d.forecast;
      }),
    enabled: !!user || guestAllowed,
    staleTime: 30 * 60 * 1000, // کش سمت مرورگر — باز هم درخواست کمتر به منبع
    retry: 1,
  });

  // میهمانِ حالت «فقط اعضا» — قفل + دعوت به ورود (خود داده هرگز به مرورگر
  // میهمان نمی‌رسد؛ ۴۰۱ سرور)
  if (!user && !guestAllowed) {
    return (
      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">
        <div className="text-center py-12 px-4">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-forest-tint text-forest-ink">
            <Lock className="size-6" />
          </span>
          <p className="mt-4 font-bold text-forest-ink">هواشناسی دقیق کوهستان مخصوص اعضای سایت است</p>
          <p className="mt-1.5 text-sm text-smoke leading-6 max-w-md mx-auto">
            جدول دقیق ۶ روزهٔ پیش‌بینی (وضعیت، باد، بارش و دماها از ارتفاع قله) برای اعضای گروه نمایش داده می‌شود.
          </p>
          <button
            type="button"
            onClick={() => openLogin("login")}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-forest px-6 h-11 text-white text-sm font-bold hover:bg-forest-deep transition-colors"
          >
            <Lock className="size-4" />
            ورود / ثبت‌نام
          </button>
        </div>
      </div>
    );
  }

  if (isLoading || isFetching) {
    return (
      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">
        <div className="space-y-2 p-5" aria-label="در حال دریافت پیش‌بینی دقیق" role="status">
          <div className="flex items-center gap-2 py-3 text-sm text-smoke">
            <Loader2 className="size-4 animate-spin" />
            در حال دریافت پیش‌بینی دقیق…
          </div>
          <div className="h-9 rounded-lg skeleton-fa" />
          <div className="h-40 rounded-xl skeleton-fa" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    const guest401 = error instanceof Error && error.message === "auth-required";
    return (
      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">
        <div className="text-center py-10 px-5">
          <p className="font-bold text-bad">{guest401 ? "نشست شما منقضی شده است." : "خطا در دریافت اطلاعات هواشناسی دقیق"}</p>
          <p className="mt-1.5 text-sm text-smoke">
            {guest401
              ? "برای ادامه دوباره وارد حساب خود شوید."
              : "منبع موقتاً در دسترس نیست یا لینک ثبت‌شده پاسخ نداد — بعداً دوباره تلاش کنید."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line bg-card px-5 h-10 text-sm font-bold text-forest-ink hover:bg-forest-tint transition-colors"
          >
            <RefreshCcw className="size-4" />
            تلاش مجدد
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* خلاصه‌های «روزهای ۱–۳» و «روزهای ۴–۶» — از همان یک فچِ منبع، ترجمه‌شده سمت سرور؛
          باکس‌های مستقلِ بالای کارت، هم‌عرضِ خود کارت آب و هوا و جدا از آن (درخواست کاربر) */}
      {data.summaries?.short || data.summaries?.long ? (
        <div className="space-y-2.5">
          {data.summaries.short ? (
            <SummaryNote
              title={summaryRangeTitleFa(data.days, 0, 2)}
              text={data.summaries.shortFa ?? data.summaries.short}
              auto={googleAuto}
            />
          ) : null}
          {data.summaries.long ? (
            <SummaryNote
              title={summaryRangeTitleFa(data.days, 3, 5)}
              text={data.summaries.longFa ?? data.summaries.long}
              auto={googleAuto}
            />
          ) : null}
        </div>
      ) : null}
      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">
        <ForecastTable forecast={data} name={name} />
        <ForecastFooter forecast={data} />
      </div>
    </div>
  );
}

/* ── سکشن اصلی با دو تب ── */

const WEATHER_TABS = [
  { key: "general", label: "هواشناسی عمومی", icon: Sun },
  { key: "precise", label: "هواشناسی دقیق کوهستان", icon: ListTree },
] as const;

export function WeatherSection({
  peakName,
  forecastUrl,
  context,
  title = "وضعیت آب و هوا",
  headingId = "weather",
  hideOnPrint = false,
}: {
  /** نام قله برای هواشناسی عمومی — برنامهٔ طبیعتگردی خالی است */
  peakName: string;
  /** لینک resolve‌شدهٔ mountain-forecast — خالی = تب دقیق ساخته نمی‌شود */
  forecastUrl?: string;
  context: { type: "peak" | "program"; slug: string };
  title?: string;
  headingId?: string;
  hideOnPrint?: boolean;
}) {
  // ارائه‌دهندهٔ واحد باکس «وضعیت آب و هوا» (تنظیمات ← هواشناسی ← نمایش آب و هوا)
  // بر اساس میهمان/عضو؛ حالت mountain-forecast در نبود لینک به Open-Meteo برمی‌گردد.
  const settings = useSettings();
  const session = useAuth((s) => s.user);
  const wxCfg = parseWeatherDisplay(settings.weatherDisplay);
  const effective = effectiveWeatherProvider(wxCfg, !!session);
  const detailIsMf = effective === "mountain-forecast";

  // گیت تب «هواشناسی دقیق کوهستان»: میهمان فقط وقتی دسترسی دارد که سرویس‌دهندهٔ
  // خودش mountain-forecast باشد. سوییچ تب‌ها همیشه نمایان است و محتوای تب دقیق
  // برای میهمان قفل و نیازمند ورود است (PreciseWeather پیام ورود می‌دهد).
  const preciseAllowed = !!session || guestMaySeePrecise(wxCfg);

  const hasGeneral = peakName.trim() !== "";
  // تب دقیق صرفاً به «لینک پیش‌بینی ثبت‌شده» وابسته است — نه به نشست کاربر؛
  // میهمانِ حالت «فقط اعضا» هم سوییچ را می‌بیند و روی تب دقیق به قفل ورود می‌رسد.
  const hasPrecise = (forecastUrl ?? "").trim() !== "";
  const generalMf = detailIsMf && hasPrecise && preciseAllowed;
  // نمای پیش‌فرض تب‌ها از پنل — پیش‌فرض «هواشناسی دقیق کوهستان» (خواستهٔ کاربر)
  const defaultView = wxCfg.detail.defaultView;
  const computeDefaultTab = (): "general" | "precise" => {
    if (!hasGeneral) return "precise";
    if (!hasPrecise) return "general";
    // میهمانِ حالت «فقط اعضا» همیشه روی تب عمومی شروع می‌کند — تب دقیق برایش قفل است
    if (!preciseAllowed) return "general";
    return defaultView === "general" ? "general" : "precise";
  };
  const [tab, setTab] = useState<"general" | "precise">(computeDefaultTab);
  // باگ: در رندر اول، تنظیمات هنوز از سرور نرسیده (useSettings در اولین رندر
  // همیشه پیش‌فرض است) و نشست هنوز هیدریت نشده است — یعنی «نمای پیش‌فرض»
  // پنل بی‌اثر می‌ماند یا عضو روی تب اشتباه می‌افتاد. پس از رسیدن تنظیمات واقعی
  // یا نشست، پیش‌فرض یک‌بار دیگر اعمال می‌شود؛ انتخاب دستی کاربر بعد از آن
  // بازنویسی نمی‌شود.
  const settingsLoaded = settings !== SITE_SETTINGS_DEFAULTS;
  const resyncKey = `${settingsLoaded ? "s" : "-"}${session ? "u" : "-"}`;
  const lastResyncRef = useRef<string | null>(null);
  useEffect(() => {
    if (lastResyncRef.current === resyncKey) return;
    lastResyncRef.current = resyncKey;
    setTab(computeDefaultTab());
  }, [resyncKey]);
  if (!hasGeneral && !hasPrecise) return null;
  const active = hasGeneral ? tab : "precise";

  /** محتوای هواشناسی */
  const weatherBody =
    active === "general" ? (
      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">
        <div className="p-5">
          {generalMf ? (
            <MfGeneralBox context={context} name={peakName} />
          ) : (
            <GeneralWeather name={peakName} provider={weatherApiProvider(effective)} />
          )}
        </div>
      </div>
    ) : (
      <PreciseWeather context={context} name={peakName} />
    );

  return (
    <section
      aria-labelledby={headingId}
      className={cn(hideOnPrint && "print:hidden")}
    >
      {/* عنوان + سوییچ تب در یک ردیف — بیرون از باکس */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2
          id={headingId}
          className="flex items-center gap-2.5 border-s-4 border-sun ps-3 text-2xl font-extrabold text-forest-ink"
        >
          <CloudSun className="size-5.5 shrink-0 text-sky-brand" aria-hidden="true" />
          {title}
        </h2>

        {hasGeneral && hasPrecise ? (
          <div
            role="tablist"
            aria-label="بخش‌های وضعیت آب و هوا"
            className="flex rounded-full bg-card p-1 shadow-sm ring-1 ring-line"
          >
            {WEATHER_TABS.map(({ key, label, icon: I }) => (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={active === key}
                onClick={() => setTab(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] transition-colors sm:px-5",
                  active === key
                    ? "bg-sky-brand font-bold text-white shadow-sm"
                    : "font-medium text-smoke hover:bg-forest-tint/60 hover:text-forest-ink"
                )}
              >
                <I className="size-4" aria-hidden="true" />
                {label}
                {key === "precise" && !preciseAllowed ? (
                  <Lock className="size-3.5 text-smoke" aria-label="نیازمند ورود" />
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* کارت آب و هوا — تب عمومی؛ تب دقیق خلاصه‌ها را بیرون از کارت و هم‌عرضِ آن می‌چیند */}
      {weatherBody}
    </section>
  );
}
