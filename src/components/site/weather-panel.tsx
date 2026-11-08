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
 * - درخواست کرال فقط وقتی زده می‌شود که عضو واردشده خودش تب دقیق را باز کند
 *   (lazy + کش سمت سرور با بازهٔ قابل‌تنظیم پنل؛ پیش‌فرض ۶ ساعت) — فشار به منبع تقریباً صفر.
 * - همهٔ اعداد جدول فارسی‌اند؛ ترجمهٔ روزها/وضعیت‌ها و تبدیل تاریخ شمسی آفلاین انجام شده است.
 */
import { useEffect, useRef, useState } from "react";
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
import { parseWeatherDisplay, SITE_SETTINGS_DEFAULTS } from "@/lib/site-settings";
import { useAuth } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";
import { MfWeatherIcon } from "@/components/site/weather-icons";
import { MF_CONDITION_FA } from "@/lib/mountain-forecast-shared";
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

  return (
    <div className="space-y-4">
      {/* وضعیت امروز — بزرگ مثل باکس Open-Meteo */}
      <div className="flex items-center gap-5 flex-wrap">
        <div className="flex items-center gap-4">
          {today?.periods[0] && (
            <MfWeatherIcon cond={today.periods[0].cond} isNight={today.periods[0].isNight} className="size-12 text-sun" />
          )}
          <div>
            <div className="font-display text-4xl text-forest-ink leading-none">
              {today?.periods[0]?.tMax !== null && today?.periods[0]?.tMax !== undefined ? `${toFa(today.periods[0].tMax)}°` : "—"}
            </div>
            <div className="text-xs text-smoke mt-1">
              {today ? `${today.label} ${today.dateNum !== null ? toFa(today.dateNum) : ""} — ${name}` : name}
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-[240px] space-y-1.5">
          {(today?.periods ?? []).map((p) => (
            <div key={p.period} className="flex items-center justify-between rounded-lg bg-cream/60 px-3 py-1.5 text-[12px] dark:bg-forest-tint/30">
              <span className="font-bold text-forest-ink">{p.periodFa}</span>
              <span className="text-smoke">{p.condFa}</span>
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
        <div className="flex-1 min-w-[220px] grid grid-cols-3 lg:grid-cols-5 gap-2 text-center">
          {[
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
        باد (کیلومتر/ساعت) · رطوبت (٪) · خط برف (متر) — {GENERAL_SOURCE_FA[w.source ?? "mock"] ?? "دادهٔ زنده"}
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
 * رنگ دما بر اساس «مقدار» (نه سطر):
 *   t < 0 → آبی | ۰ ≤ t ≤ ۵ → سرمه‌ای «فقط متن، بدون کادر» | t > 5 → قرمز
 *
 * خواستهٔ کاربر: «تمامی اعداد جدول بولد نباشند» و رنگ اعدادِ باد/بارش/سطح
 * انجماد/طلوع/غروب همرنگ اعدادِ ارتفاع ابر (ink/75) باشد.
 */
function TempValue({ t }: { t: number | null }) {
  if (t === null || !Number.isFinite(t)) {
    return (
      <span className="text-[13px] font-medium text-smoke/70" dir="ltr">
        —
      </span>
    );
  }
  const v = faNum(t);
  if (t < 0) {
    return (
      <span className="text-[13.5px] font-normal text-lake" dir="ltr">
        {v}°
      </span>
    );
  }
  if (t <= 5) {
    return (
      <span className="text-[13.5px] font-normal text-forest dark:text-[#9ec8ec]" dir="ltr">
        {v}°
      </span>
    );
  }
  return (
    <span className="text-[13.5px] font-normal text-bad" dir="ltr">
      {v}°
    </span>
  );
}

function RainValue({ v }: { v: number | null }) {
  if (v === null || !Number.isFinite(v)) {
    return <span className="text-[13px] text-smoke/70">—</span>;
  }
  return (
    <span className="text-[13px] font-normal text-ink/75" dir="ltr">
      {faNum(v)}
    </span>
  );
}

/** تُن قرص باد — مثل حالت قبل: ملایم خنثی / متوسط کهربایی / شدید قرمز. */
function windTone(kmh: number): string {
  if (kmh < 30) return "bg-muted/70 text-ink/80";
  if (kmh < 45) return "bg-sun/20 text-[#8a5f0a] dark:text-sun-deep";
  return "bg-bad/15 text-bad";
}

/** عدد باد — داخل مربع/قرص رنگی مثل حالت قبل (خواستهٔ کاربر) + فلش جهت؛
 *  وزن عدد هم مثل بقیهٔ اعداد جدول غیربولد می‌ماند.
 *  جهت فلش: زاویهٔ منبع شمال-مرجع است (۰° = شمال؛ گلیف SVG منبع در ۰° به
 *  سمت شمال اشاره می‌کند). آیکون ArrowUp هم در ۰° رو به شمال است — پس
 *  مستقیم با همان زاویه چرخانده می‌شود. قبلاً ArrowRight (۰° = شرق) با همان
 *  زاویه چرخانده می‌شد و همهٔ فلش‌ها ۹۰° اشتباه می‌شدند (باگ). */
function WindBadge({ p }: { p: MfPeriod }) {
  if (p.windSpeed === null || !Number.isFinite(p.windSpeed)) {
    return <span className="text-[13px] text-smoke/70">—</span>;
  }
  const label = `باد ${faNum(p.windSpeed)} کیلومتر بر ساعت${p.windDirFa ? ` از سمت ${p.windDirFa}` : ""}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-normal leading-none",
        windTone(p.windSpeed)
      )}
    >
      {toFa(Math.round(p.windSpeed))}
      <ArrowUp
        className="size-3.5 shrink-0"
        style={{ transform: `rotate(${p.windDeg ?? 0}deg)` }}
        aria-hidden="true"
      />
    </span>
  );
}

/** تُن آیکون وضعیت — خورشید کهربایی، بارش آبی، رعد قرمز، بقیه خنثی. */
const RAINY_CONDS = new Set(["drizzle", "rain-showers", "rain", "heavy-rain", "sleet-showers", "sleet", "snow-showers", "snow", "heavy-snow"]);
function condTone(cond: string, isNight: boolean): string {
  if (cond === "clear") return isNight ? "text-ink/55" : "text-sun-deep";
  if (cond === "thunder") return "text-bad";
  if (RAINY_CONDS.has(cond)) return "text-lake";
  return "text-ink/60";
}

/** ارتفاع عددی با جداکنندهٔ هزارگان فارسی — برای سطح انجماد/پایهٔ ابر. */
function faMeters(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  return toFa(String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
}

interface MfRowSpec {
  key: string;
  label: React.ReactNode;
  cell: (p: MfPeriod, d: MfDay) => React.ReactNode;
}

function ForecastTable({ forecast, name }: { forecast: MfForecast; name?: string }) {
  const rows: MfRowSpec[] = [
    {
      key: "cond",
      label: (
        <>
          <CloudSun className="size-4" aria-hidden="true" />
          وضعیت
        </>
      ),
      cell: (p) => (
        <span
          title={MF_CONDITION_FA[p.cond] ?? p.condFa}
          className="inline-flex max-w-20 flex-col items-center gap-0.5 text-center"
        >
          <MfWeatherIcon cond={p.cond} isNight={p.isNight} className={cn("size-5 shrink-0", condTone(p.cond, p.isNight))} />
          {/* برچسب از نقشهٔ زنده — نه متن کش‌شدهٔ کرال، تا تغییر برچسب‌ها فوراً اعمال شود */}
          <span className="text-[10px] font-normal leading-3.5 text-smoke">{MF_CONDITION_FA[p.cond] ?? p.condFa}</span>
        </span>
      ),
    },
    {
      key: "wind",
      label: (
        <>
          <Wind className="size-4" aria-hidden="true" />
          باد <span dir="ltr">(km/h)</span>
        </>
      ),
      cell: (p) => <WindBadge p={p} />,
    },
    {
      key: "rain",
      label: (
        <>
          <Droplets className="size-4" aria-hidden="true" />
          بارش <span dir="ltr">(mm)</span>
        </>
      ),
      cell: (p) => <RainValue v={p.rainMm} />,
    },
    {
      // خواستهٔ کاربر: برچسب یک‌خطی بماند و (m) از آن جدا نشود — whitespace-nowrap
      key: "freezing",
      label: (
        <>
          <Thermometer className="size-4" aria-hidden="true" />
          سطح انجماد <span dir="ltr">(m)</span>
        </>
      ),
      cell: (p) =>
        p.freezingLevel === null ? (
          <span className="text-[13px] text-smoke/70">—</span>
        ) : (
          <span className="text-[13px] font-normal text-ink/75" title="ارتفاعی که دما صفر درجه است؛ بالاتر از آن بارش برفی است">
            {faMeters(p.freezingLevel)}
          </span>
        ),
    },
    {
      key: "cloud",
      label: (
        <>
          <CloudSun className="size-4" aria-hidden="true" />
          ارتفاع ابر <span dir="ltr">(m)</span>
        </>
      ),
      cell: (p) =>
        p.cloudBase === null ? (
          <span className="text-[13px] text-smoke/70">—</span>
        ) : (
          <span className="text-[13px] font-normal text-ink/75" title="ارتفاعی که ابرها از آن بالا شکل می‌گیرند">
            {faMeters(p.cloudBase)}
          </span>
        ),
    },
    {
      key: "tmax",
      label: (
        <>
          <Thermometer className="size-4" aria-hidden="true" />
          بیشینه <span dir="ltr">(°C)</span>
        </>
      ),
      cell: (p) => <TempValue t={p.tMax} />,
    },
    {
      key: "tmin",
      label: (
        <>
          <Thermometer className="size-4" aria-hidden="true" />
          کمینه <span dir="ltr">(°C)</span>
        </>
      ),
      cell: (p) => <TempValue t={p.tMin} />,
    },
    {
      key: "chill",
      label: (
        <>
          <Snowflake className="size-4" aria-hidden="true" />
          دمای حسی <span dir="ltr">(°C)</span>
        </>
      ),
      cell: (p) => <TempValue t={p.chill} />,
    },
    // دمای ارتفاع‌های میانی (بین قله و Base؛ خودِ قله و Base حذف) — از گراف دمای همان صفحه
    ...(forecast.levels ?? []).map((lv) => ({
      key: `level-${lv.elevation}`,
      label: (
        <>
          <Mountain className="size-4" aria-hidden="true" />
          {toFa(lv.elevation)} متر
        </>
      ),
      cell: (p: MfPeriod, d: MfDay) => <TempValue t={lv.temps[`${d.dateIso ?? d.labelEn}~${p.period}`] ?? null} />,
    })),
    {
      // طلوع فقط در ستون «صبح» و غروب فقط در ستون «ظهر» مقدار دارد (خواستهٔ کاربر)
      key: "sunrise",
      label: (
        <>
          <Sunrise className="size-4" aria-hidden="true" />
          طلوع
        </>
      ),
      cell: (p) =>
        p.sunrise ? (
          <span className="text-[12.5px] font-normal text-ink/75" dir="ltr" title="طلوع خورشید">
            {toFa(p.sunrise)}
          </span>
        ) : (
          <span className="text-[13px] text-smoke/70">—</span>
        ),
    },
    {
      key: "sunset",
      label: (
        <>
          <Sunset className="size-4" aria-hidden="true" />
          غروب
        </>
      ),
      cell: (p) =>
        p.sunset ? (
          <span className="text-[12.5px] font-normal text-ink/75" dir="ltr" title="غروب خورشید">
            {toFa(p.sunset)}
          </span>
        ) : (
          <span className="text-[13px] text-smoke/70">—</span>
        ),
    },
  ];

  return (
    <div className="overflow-x-auto scrollbar-slim">
      <table className="w-full min-w-[620px] border-separate border-spacing-0">
        <thead>
          {/* ردیف روزها — سرستون آبی برند با ستون چسبانِ «نام قله / ارتفاع زیر آن» */}
          <tr className="bg-sky-brand text-white">
            <th
              scope="col"
              rowSpan={2}
              className="sticky right-0 z-10 min-w-36 bg-sky-brand px-4 py-2 text-right text-sm font-bold"
              title={name ? `${name}${forecast.elevation !== null ? ` · ارتفاع ${toFa(forecast.elevation)} متر` : ""}` : undefined}
            >
              {name ? (
                <>
                  <span className="block leading-5">{name}</span>
                  {forecast.elevation !== null ? (
                    <span className="mt-0.5 block text-[11.5px] font-medium leading-4 text-white/80">
                      {toFa(forecast.elevation)} متر
                    </span>
                  ) : null}
                </>
              ) : (
                <span>پیش‌بینی کوهستان</span>
              )}
            </th>
            {forecast.days.map((d, i) => (
              <th
                key={i}
                scope="colgroup"
                colSpan={d.periods.length}
                className={cn("border-r border-white/20 px-1 py-1.5 text-center text-sm font-bold")}
              >
                <span className="block leading-5">{d.label}</span>
                {d.dateIso ? (
                  <span className="mt-0.5 block text-[10.5px] font-medium leading-4 text-white/75">
                    {faJalaliDayMonth(d.dateIso)} ماه
                  </span>
                ) : d.dateNum !== null ? (
                  <span className="mt-0.5 block text-[10.5px] font-medium leading-4 text-white/75">{toFa(d.dateNum)}</span>
                ) : null}
              </th>
            ))}
          </tr>
          {/* ردیف بازه‌ها (صبح/ظهر/شب) — تُن روشن‌تر از ردیف روزها */}
          <tr className="bg-sky-brand-soft text-xs text-white/85">
            {forecast.days.map((d, di) =>
              d.periods.map((p, pi) => (
                <th
                  key={`${di}-${pi}`}
                  scope="col"
                  className={cn("px-1 py-1 text-center font-medium", pi === 0 && "border-r border-white/25")}
                >
                  {p.periodFa}
                </th>
              ))
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, cell }, ri) => {
            const zebra = ri % 2 === 1;
            const isLast = ri === rows.length - 1;
            return (
              <tr key={key} className={zebra ? "bg-muted/40" : undefined}>
                <th
                  scope="row"
                  className={cn(
                    "sticky right-0 z-10 whitespace-nowrap border-t border-line px-4 py-1 text-right text-[13px] font-normal text-smoke",
                    // پس‌زمینهٔ ماتِ هم‌رنگ سطرهای دیتا — ستون عناوین هم شکل جدول دیتا می‌شود
                    zebra ? "bg-[color-mix(in_oklab,var(--muted)_40%,var(--card))]" : "bg-card",
                    isLast && "border-b border-line"
                  )}
                >
                  <span className="flex items-center gap-2 leading-5">{label}</span>
                </th>
                {forecast.days.map((d, di) =>
                  d.periods.map((p, pi) => (
                    <td
                      key={`${di}-${pi}`}
                      className={cn(
                        "min-w-16 border-t border-line px-1 py-1 align-middle",
                        pi === 0 && "border-r border-line",
                        isLast && "border-b border-line"
                      )}
                    >
                      <div className="flex justify-center">{cell(p, d)}</div>
                    </td>
                  ))
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** نوار پانویس منبع — داخل کارت و چسبیده به پایین (مثل رفرنس). */
function ForecastFooter({ forecast }: { forecast: MfForecast }) {
  const at = new Date(forecast.fetchedAt);
  const timeLabel = Number.isFinite(at.getTime())
    ? `${toFa(String(at.getHours()).padStart(2, "0"))}:${toFa(String(at.getMinutes()).padStart(2, "0"))}`
    : "";
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line bg-muted/40 px-5 py-3 text-[11px] text-smoke">
      <span className="inline-flex items-center gap-1.5">
        <Mountain className="size-3.5" aria-hidden="true" />
        ارتفاع: {forecast.elevation !== null ? `${toFa(forecast.elevation)} متر` : "—"}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <RefreshCcw className="size-3.5" aria-hidden="true" />
        دریافت: {faToday(at)}
        {timeLabel ? ` — ساعت ${timeLabel}` : ""}
      </span>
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
  // گیت «فقط اعضا» از پنل — وقتی سوییچ خاموش است میهمان هم دادهٔ دقیق را
  // می‌بیند (سرور هم دقیقاً در همان حالت به میهمان اجازه می‌دهد). قبلاً این
  // سوییچ در این تب بی‌اثر بود و میهمانِ حالت عمومی به صفحهٔ قفل می‌خورد (باگ).
  const membersOnly = parseWeatherDisplay(settings.weatherDisplay).precise.membersOnly;

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["mf-forecast", context.type, context.slug],
    queryFn: () =>
      fetch(`/api/mountain-forecast?type=${context.type}&slug=${encodeURIComponent(context.slug)}`).then(async (r) => {
        const d = (await r.json()) as { ok?: boolean; forecast?: MfForecast; error?: string };
        if (!r.ok || !d.ok || !d.forecast) throw new Error(d.error ?? "خطا در دریافت اطلاعات");
        return d.forecast;
      }),
    enabled: !!user || !membersOnly,
    staleTime: 30 * 60 * 1000, // کش سمت مرورگر — باز هم درخواست کمتر به منبع
    retry: 1,
  });

  // میهمانِ حالت «فقط اعضا» — قفل + دعوت به ورود (خود داده هرگز به مرورگر
  // میهمان نمی‌رسد؛ ۴۰۱ سرور)
  if (!user && membersOnly) {
    return (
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
    );
  }

  if (isLoading || isFetching) {
    return (
      <div className="space-y-2 p-5" aria-label="در حال دریافت پیش‌بینی دقیق" role="status">
        <div className="flex items-center gap-2 py-3 text-sm text-smoke">
          <Loader2 className="size-4 animate-spin" />
          در حال دریافت پیش‌بینی دقیق…
        </div>
        <div className="h-9 rounded-lg skeleton-fa" />
        <div className="h-40 rounded-xl skeleton-fa" />
      </div>
    );
  }

  if (isError || !data) {
    const guest401 = error instanceof Error && error.message === "auth-required";
    return (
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
    );
  }

  return (
    <div>
      {/* خلاصه‌های «روزهای ۱–۳» و «روزهای ۴–۶» — از همان یک فچِ منبع، ترجمه‌شده سمت سرور؛
          فقط در نشست هواشناسی کوهستان (عضو) و هیچ درخواست اضافه‌ای به منبع نمی‌زند */}
      {data.summaries?.short || data.summaries?.long ? (
        <div className="space-y-2.5 border-b border-line bg-lake-tint/50 p-4 sm:p-5">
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
      <ForecastTable forecast={data} name={name} />
      <ForecastFooter forecast={data} />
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
  // ارائه‌دهندهٔ باکس «وضعیت آب و هوا» از پنل (تنظیمات ← هواشناسی ← نمایش آب و هوا)؛
  // حالت mountain-forecast در نبود لینک به Open-Meteo برمی‌گردد (دادهٔ جدولی وجود ندارد)
  const settings = useSettings();
  const session = useAuth((s) => s.user);
  const wxCfg = parseWeatherDisplay(settings.weatherDisplay);
  const detailIsMf = wxCfg.detail.provider === "mountain-forecast";

  // گیت «هواشناسی دقیق فقط اعضا» (تنظیمات ← هواشناسی ← نمایش آب و هوا):
  // سوییچ تب‌ها همیشه نمایان است (خواستهٔ کاربر)؛ در حالت «فقط اعضا» محتوای تب
  // دقیق برای میهمان قفل و نیازمند ورود است (PreciseWeather پیام ورود می‌دهد) و
  // باکس MFِ حالت عمومی هم برای میهمان به Open-Meteo برمی‌گردد.
  const preciseAllowed = !wxCfg.precise.membersOnly || !!session;

  const hasGeneral = peakName.trim() !== "";
  // تب دقیق صرفاً به «لینک پیش‌بینی ثبت‌شده» وابسته است — نه به نشست کاربر؛
  // میهمانِ حالت «فقط اعضا» هم سوییچ را می‌بیند و روی تب دقیق به قفل ورود می‌رسد.
  const hasPrecise = (forecastUrl ?? "").trim() !== "";
  const generalMf = detailIsMf && hasPrecise && preciseAllowed;
  // نمای پیش‌فرض تب‌ها از پنل — پیش‌فرض «هواشناسی دقیق کوهستان» (خواستهٔ کاربر)
  const defaultView = wxCfg.precise.defaultView;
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

  return (
    <section aria-labelledby={headingId} className={cn(hideOnPrint && "print:hidden")}>
      {/* عنوان + سوییچ تب در یک ردیف — مثل رفرنس */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id={headingId} className="flex items-center gap-2 text-2xl text-forest-ink">
          <Thermometer className="size-5.5 text-lake" aria-hidden="true" />
          {title}
        </h2>

        {hasGeneral && hasPrecise ? (
          <div role="tablist" aria-label="بخش‌های وضعیت آب و هوا" className="flex rounded-full bg-card p-1 shadow-sm ring-1 ring-line">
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

      {/* کارت واحد — جدول لبه‌به‌لبه + پانویس داخل کارت */}
      <div className="overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line">
        {active === "general" ? (
          <div className="p-5">
            {generalMf ? (
              <MfGeneralBox context={context} name={peakName} />
            ) : (
              <GeneralWeather
                name={peakName}
                provider={
                  wxCfg.detail.provider === "openweathermap" || wxCfg.detail.provider === "meteosource"
                    ? wxCfg.detail.provider
                    : "open-meteo"
                }
              />
            )}
          </div>
        ) : (
          <PreciseWeather context={context} name={peakName} />
        )}
      </div>
    </section>
  );
}
