import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * GET /api/weather?peaks=دماوند,علم‌کوه&provider=open-meteo
 * Live forecasts (WMO codes → Persian labels/icons, snow line from the
 * freezing-level isotherm) + a 5-day mini outlook. Providers:
 * - open-meteo (default, keyless)
 * - openweathermap (needs API key — falls back to open-meteo without one)
 * - meteomatics (needs username/password — falls back to open-meteo without them)
 * Peaks without coordinates (or on any fetch error) fall back to the
 * deterministic pseudo-forecast, so the UI never breaks.
 */

const PEAK_COORDS: Record<string, { lat: number; lon: number; elevation: number }> = {
  "دماوند": { lat: 35.955, lon: 52.11, elevation: 5610 },
  "علم‌کوه": { lat: 36.39, lon: 50.93, elevation: 4848 },
  "سبلان": { lat: 38.27, lon: 47.83, elevation: 4811 },
  "الوند": { lat: 34.73, lon: 48.45, elevation: 3574 },
  "توچال": { lat: 35.88, lon: 51.42, elevation: 3964 },
  "زردکوه بختیاری": { lat: 32.65, lon: 50.07, elevation: 4221 },
};

const FALLBACK_CONDITIONS = [
  { label: "آفتابی", icon: "sun" },
  { label: "کمی ابری", icon: "cloud-sun" },
  { label: "مه‌آلود", icon: "cloud-fog" },
  { label: "بادی", icon: "wind" },
  { label: "نیمه‌ابری", icon: "cloud" },
] as const;

interface Advisory {
  level: "good" | "caution" | "danger";
  title: string;
  text: string;
}

interface WeatherItem {
  peak: string;
  condition: string;
  icon: string;
  tempC: number;
  tempFa: string;
  /** دمای حسی — Open-Meteo: apparent_temperature / OWM: main.feels_like */
  feelsLikeFa?: string;
  windKmh: number;
  windFa: string;
  humidity: number;
  humidityFa: string;
  snowLineM: number;
  snowLineFa: string;
  sunrise?: string;
  sunset?: string;
  advisory: Advisory;
  source: "open-meteo" | "openweathermap" | "meteosource" | "mock";
  daily?: { label: string; icon: string; tMaxFa: string; tMinFa: string }[];
}

/* ── helpers ── */

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function groupFa(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
}

function wmo(code: number): { label: string; icon: string } {
  if (code === 0) return { label: "صاف و آفتابی", icon: "sun" };
  if (code === 1 || code === 2) return { label: "کمی ابری", icon: "cloud-sun" };
  if (code === 3) return { label: "ابری", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "مه‌آلود", icon: "cloud-fog" };
  if (code >= 95) return { label: "رعد و برق", icon: "storm" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "برفی", icon: "snow" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: "بارانی", icon: "cloud-rain" };
  return { label: "نیمه‌ابری", icon: "cloud" };
}

const weekdayFa = new Intl.DateTimeFormat("fa-IR", { weekday: "long" });

/** Persian HH:mm from an Open-Meteo local ISO string (…T06:12). */
function faTime(iso: string | undefined): string | undefined {
  if (!iso || iso.length < 16) return undefined;
  return toFa(iso.slice(11, 16));
}

/**
 * Mountain-safety advisory derived from the 5-day codes + peak wind.
 * Danger: thunderstorm, heavy snow/blizzard or wind ≥ ۴۵. Caution: any
 * precipitation, fog or wind ۳۵–۴۵. Good: stable window — framed as a climb
 * suggestion. (مرزهای باد به خواستهٔ کاربر: ۴۵ و بالاتر خطر، ۳۵ تا ۴۵ هشدار)
 */
function advisoryFrom(codes: number[], windKmh: number): Advisory {
  if (codes.some((c) => c >= 95))
    return {
      level: "danger",
      title: "هشدار رعد و برق",
      text: "در بازهٔ ۵ روز آینده احتمال طوفان و رعد و برق وجود دارد؛ صعود در ارتفاعات و خط‌الرأس‌ها توصیه نمی‌شود.",
    };
  if (codes.some((c) => (c >= 73 && c <= 77) || c === 85 || c === 86))
    return {
      level: "danger",
      title: "هشدار برف و کولاک",
      text: "برف سنگین یا کولاک در پیش‌بینی دیده می‌شود؛ خط برف پایین می‌آید و مسیر پرسنگلاپ خواهد بود.",
    };
  if (windKmh >= 45)
    return {
      level: "danger",
      title: "خطر باد شدید",
      text: `سرعت باد در تراز قله به ${toFa(Math.round(windKmh))} کیلومتر بر ساعت می‌رسد؛ خطر یخ‌زدگی سریع و پرتاب از مسیر — صعود توصیه نمی‌شود.`,
    };
  if (codes.some((c) => (c >= 51 && c <= 67) || c === 71 || (c >= 80 && c <= 82)))
    return {
      level: "caution",
      title: "احتمال بارش",
      text: "باران یا بارش سبک در روزهای پیش‌رو پیش‌بینی می‌شود؛ کاور و لایهٔ ضدآب فراموش نشود.",
    };
  if (codes.some((c) => c === 45 || c === 48))
    return {
      level: "caution",
      title: "مه‌آلودی",
      text: "مه در بخشی از روزهای آینده انتظار می‌رود؛ دید افقی کم است و فاصلهٔ گروه باید کوتاه‌تر نگه داشته شود.",
    };
  if (windKmh >= 35)
    return {
      level: "caution",
      title: "هشدار وزش باد",
      text: `سرعت باد تا ${toFa(Math.round(windKmh))} کیلومتر بر ساعت پیش‌بینی می‌شود؛ در گردنه‌ها و پشته‌های بادخورده احتیاط کنید.`,
    };
  return {
    level: "good",
    title: "شرایط مساعد",
    text: "پیش‌بینی ۵ روزه پایدار و بدون بارش مهم است؛ پنجرهٔ مناسبی برای برنامه‌ریزی صعود است.",
  };
}

function mockAdvisory(icon: string, windKmh: number): Advisory {
  if (windKmh >= 45)
    return {
      level: "danger",
      title: "خطر باد شدید",
      text: `سرعت باد تا ${toFa(windKmh)} کیلومتر بر ساعت پیش‌بینی می‌شود؛ خطر یخ‌زدگی و پرتاب از مسیر — صعود توصیه نمی‌شود.`,
    };
  if (icon === "wind")
    return {
      level: "caution",
      title: "هشدار وزش باد",
      text: `سرعت باد تا ${toFa(windKmh)} کیلومتر بر ساعت پیش‌بینی می‌شود؛ در گردنه‌ها احتیاط کنید.`,
    };
  if (icon === "cloud-fog")
    return {
      level: "caution",
      title: "مه‌آلودی",
      text: "مه صبحگاهی در ارتفاعات انتظار می‌رود؛ حرکت گروهی و فاصلهٔ کوتاه را رعایت کنید.",
    };
  return {
    level: "good",
    title: "شرایط مساعد",
    text: "آسمان نسبتاً صاف و باد ملایم؛ شرایط مناسبی برای صعود پیش‌بینی می‌شود.",
  };
}

function mockItem(name: string, dayKey: string): WeatherItem {
  const h = hashStr(`${name}|${dayKey}`);
  const cond = FALLBACK_CONDITIONS[h % FALLBACK_CONDITIONS.length];
  const temp = 17 - (h % 15);
  const wind = 6 + (h % 34);
  const humidity = 22 + (h % 46);
  const snowLine = 4200 + (h % 900);
  return {
    peak: name,
    condition: cond.label,
    icon: cond.icon,
    tempC: temp,
    tempFa: toFa(temp),
    windKmh: wind,
    windFa: toFa(wind),
    humidity,
    humidityFa: toFa(humidity),
    snowLineM: snowLine,
    snowLineFa: toFa(groupFa(snowLine)),
    sunrise: faTime("2026-01-01T06:12"),
    sunset: faTime("2026-01-01T17:24"),
    advisory: mockAdvisory(cond.icon, wind),
    source: "mock",
  };
}

/* ── in-memory cache (20 min live / 2 min mock) to keep provider usage friendly.
 * Mock fallbacks cache only briefly so a transient provider failure
 * self-heals instead of poisoning the band for 20 minutes. ── */
const CACHE_TTL = 20 * 60 * 1000;
const MOCK_TTL = 2 * 60 * 1000;
const cache = new Map<string, { exp: number; item: WeatherItem }>();

/** Provider credentials — Setting rows managed from Admin > صفحه اصلی (بخش آب‌وهوا). */
async function readWeatherKeys(): Promise<{ owmKey: string; msKey: string }> {
  try {
    const rows = await db.setting.findMany({
      where: { key: { in: ["weatherOwmKey", "weatherMsKey"] } },
    });
    const v = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
    return { owmKey: v("weatherOwmKey"), msKey: v("weatherMsKey") };
  } catch {
    return { owmKey: "", msKey: "" };
  }
}

/* ── OpenWeatherMap (needs API key) ── */

function owm(code: number): { label: string; icon: string } {
  if (code >= 200 && code < 300) return { label: "رعد و برق", icon: "storm" };
  if (code >= 300 && code < 400) return { label: "نم‌نم باران", icon: "cloud-rain" };
  if (code >= 500 && code < 600) return { label: "بارانی", icon: "cloud-rain" };
  if (code >= 600 && code < 700) return { label: "برفی", icon: "snow" };
  if (code >= 700 && code < 800) return { label: "مه‌آلود", icon: "cloud-fog" };
  if (code === 800) return { label: "صاف و آفتابی", icon: "sun" };
  if (code === 801 || code === 802) return { label: "کمی ابری", icon: "cloud-sun" };
  return { label: "ابری", icon: "cloud" };
}

function owmAdvisory(code: number, windKmh: number): Advisory {
  if (code >= 200 && code < 300)
    return {
      level: "danger",
      title: "هشدار رعد و برق",
      text: "احتمال طوفان و رعد و برق وجود دارد؛ صعود در ارتفاعات و خط‌الرأس‌ها توصیه نمی‌شود.",
    };
  if ((code >= 300 && code < 600) || (code >= 600 && code < 700))
    return {
      level: "caution",
      title: "احتمال بارش",
      text: "بارش در پیش‌بینی دیده می‌شود؛ کاور و لایهٔ ضدآب فراموش نشود.",
    };
  if (code >= 700 && code < 800)
    return {
      level: "caution",
      title: "مه‌آلودی",
      text: "مه انتظار می‌رود؛ دید افقی کم است و فاصلهٔ گروه باید کوتاه‌تر نگه داشته شود.",
    };
  if (windKmh >= 45)
    return {
      level: "danger",
      title: "خطر باد شدید",
      text: `سرعت باد به ${toFa(Math.round(windKmh))} کیلومتر بر ساعت می‌رسد؛ خطر یخ‌زدگی سریع و پرتاب از مسیر — صعود توصیه نمی‌شود.`,
    };
  if (windKmh >= 35)
    return {
      level: "caution",
      title: "هشدار وزش باد",
      text: `سرعت باد تا ${toFa(Math.round(windKmh))} کیلومتر بر ساعت پیش‌بینی می‌شود؛ در گردنه‌ها احتیاط کنید.`,
    };
  return { level: "good", title: "شرایط مساعد", text: "آسمان صاف و باد ملایم؛ شرایط مناسبی برای صعود پیش‌بینی می‌شود." };
}

async function fetchOWM(name: string, coords: { lat: number; lon: number }, key: string): Promise<WeatherItem | null> {
  try {
    const url =
      `https://api.openweathermap.org/data/2.5/weather?lat=${coords.lat}&lon=${coords.lon}` +
      `&appid=${encodeURIComponent(key)}&units=metric`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      main?: { temp: number; feels_like?: number; humidity: number };
      weather?: { id: number }[];
      wind?: { speed: number };
    };
    if (j.main == null) return null;
    const code = j.weather?.[0]?.id ?? 800;
    const cond = owm(code);
    const temp = Math.round(j.main.temp);
    const wind = Math.round((j.wind?.speed ?? 0) * 3.6);
    const humidity = Math.round(j.main.humidity ?? 0);
    return {
      peak: name,
      condition: cond.label,
      icon: cond.icon,
      tempC: temp,
      tempFa: toFa(temp),
      feelsLikeFa: j.main.feels_like != null ? toFa(Math.round(j.main.feels_like)) : undefined,
      windKmh: wind,
      windFa: toFa(wind),
      humidity,
      humidityFa: toFa(humidity),
      snowLineM: 0,
      snowLineFa: "—",
      advisory: owmAdvisory(code, wind),
      source: "openweathermap",
    };
  } catch {
    return null;
  }
}

/* ── MeteoSource (needs API key; icon mapping approximated) ── */

function msIcon(sym: number): { label: string; icon: string } {
  if (sym === 1) return { label: "صاف و آفتابی", icon: "sun" };
  if (sym === 2 || sym === 3) return { label: "کمی ابری", icon: "cloud-sun" };
  if (sym === 4) return { label: "ابری", icon: "cloud" };
  if (sym === 5 || sym === 6 || sym === 8) return { label: "بارانی", icon: "cloud-rain" };
  if (sym === 7 || sym === 9 || sym === 10) return { label: "برفی", icon: "snow" };
  if (sym === 13) return { label: "رعد و برق", icon: "storm" };
  if (sym === 15) return { label: "مه‌آلود", icon: "cloud-fog" };
  if (sym === 16) return { label: "بادی", icon: "wind" };
  return { label: "نیمه‌ابری", icon: "cloud" };
}

async function fetchMeteoSource(
  name: string,
  coords: { lat: number; lon: number },
  key: string
): Promise<WeatherItem | null> {
  try {
    // current: temp/humidity/wind/precip/cloud + symbol; hourly 24h for snow-line proxy via freezing level is not offered → skip
    const url =
      `https://api.meteosource.com/v1/point?lat=${coords.lat}&lon=${coords.lon}` +
      `&sections=current&timezone=Asia%2FTehran&key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      current?: {
        temperature?: number;
        wind_speed?: number;
        wind_gust?: number;
        humidity?: number;
        precipitation?: number;
        cloud_cover?: number;
        symbol_no?: number;
      };
    };
    const c = j.current;
    if (c?.temperature == null) return null;
    const temp = Math.round(c.temperature);
    const wind = Math.round((c.wind_gust ?? c.wind_speed ?? 0) * 3.6);
    const humidity = Math.round(c.humidity ?? 0);
    const sym = Math.round(c.symbol_no ?? 0);
    const cond = msIcon(sym);
    const advisory: Advisory =
      sym === 13
        ? { level: "danger", title: "هشدار رعد و برق", text: "احتمال طوفان و رعد و برق وجود دارد؛ صعود در ارتفاعات توصیه نمی‌شود." }
        : [7, 9, 10].includes(sym)
          ? { level: "caution", title: "احتمال بارش برف", text: "بارش برف در پیش‌بینی دیده می‌شود؛ تجهیزات زمستانی فراموش نشود." }
          : [5, 6, 8].includes(sym)
            ? { level: "caution", title: "احتمال بارش", text: "بارش در پیش‌بینی دیده می‌شود؛ کاور و لایهٔ ضدآب فراموش نشود." }
            : sym === 15
              ? { level: "caution", title: "مه‌آلودی", text: "مه انتظار می‌رود؛ دید افقی کم است." }
              : wind >= 45
                ? { level: "danger", title: "خطر باد شدید", text: `سرعت باد به ${toFa(wind)} کیلومتر بر ساعت می‌رسد؛ خطر یخ‌زدگی سریع و پرتاب از مسیر — صعود توصیه نمی‌شود.` }
                : wind >= 35
                  ? { level: "caution", title: "هشدار وزش باد", text: `سرعت باد تا ${toFa(wind)} کیلومتر بر ساعت پیش‌بینی می‌شود.` }
                  : { level: "good", title: "شرایط مساعد", text: "شرایط پایدار؛ پنجرهٔ مناسبی برای برنامه‌ریزی صعود است." };
    return {
      peak: name,
      condition: cond.label,
      icon: cond.icon,
      tempC: temp,
      tempFa: toFa(temp),
      windKmh: wind,
      windFa: toFa(wind),
      humidity,
      humidityFa: toFa(humidity),
      snowLineM: 0,
      snowLineFa: "—",
      advisory,
      source: "meteosource",
    };
  } catch {
    return null;
  }
}

/* ── باد در تراز قله — درون‌یابی از ترازهای فشار Open-Meteo ──
 * Open-Meteo باد را فقط برای «سطح مدل» برمی‌گرداند (wind_speed_10m)؛ مدلِ
 * هم‌گردشیِ ~۱۱ کیلومتری قله‌های تیز را صاف می‌کند و پارامتر elevation آن فقط
 * دما را اصلاح می‌کند. برای بادِ واقعیِ قله، بادِ هوای آزاد را از ترازهای فشار
 * در فشارِ تقریبیِ قله درون‌یابی می‌کنیم (رویکرد استاندارد پیش‌بینی کوهستانی). */

/** ترازهای فشار استانداردِ در دسترسِ Open-Meteo (hPa) — نزولی */
const OM_WIND_LEVELS = [1000, 925, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400];

/** فشار تقریبی هوا در ارتفاع داده‌شده (اتمسفر استاندارد، hPa) */
function pressureAtElevation(m: number): number {
  const h = Math.min(Math.max(m, 0), 11000);
  return 1013.25 * Math.pow(1 - 2.25577e-5 * h, 5.25588);
}

/** دو تراز فشارِ همسایه که فشار قله را در بر می‌گیرند؛ بیرونِ دامنه → null */
function bracketLevels(summitP: number): { lo: number; hi: number } | null {
  if (summitP >= OM_WIND_LEVELS[0] || summitP <= OM_WIND_LEVELS[OM_WIND_LEVELS.length - 1]) return null;
  for (let i = 0; i < OM_WIND_LEVELS.length - 1; i++) {
    const lo = OM_WIND_LEVELS[i];
    const hi = OM_WIND_LEVELS[i + 1];
    if (summitP <= lo && summitP >= hi) return { lo, hi };
  }
  return null;
}

/** درون‌یابی باد بین دو تراز فشار — خطی در لگاریتمِ فشار؛ دادهٔ غایب → null */
function windAtPressure(
  summitP: number,
  bracket: { lo: number; hi: number },
  wLo: number | null | undefined,
  wHi: number | null | undefined
): number | null {
  if (wLo == null || wHi == null || !Number.isFinite(wLo) || !Number.isFinite(wHi)) return null;
  const t = (Math.log(bracket.lo) - Math.log(summitP)) / (Math.log(bracket.lo) - Math.log(bracket.hi));
  return wLo + Math.min(Math.max(t, 0), 1) * (wHi - wLo);
}

/** بیشینهٔ بادِ قله در هر روز (۲۴ ساعتِ هدلی) از درون‌یابی ساعتی؛ خرابی/نبود → null */
function summitDailyWindMax(
  summitP: number,
  bracket: { lo: number; hi: number } | null,
  hourly: { time: string[] } & Record<string, number[]> | undefined,
  dayCount: number
): number[] | null {
  if (!bracket || !hourly || dayCount <= 0) return null;
  const wLoArr = hourly[`wind_speed_${bracket.lo}hPa`];
  const wHiArr = hourly[`wind_speed_${bracket.hi}hPa`];
  if (!Array.isArray(wLoArr) || !Array.isArray(wHiArr)) return null;
  const out: number[] = [];
  let any = false;
  for (let d = 0; d < dayCount; d++) {
    let mx = -Infinity;
    for (let i = d * 24; i < Math.min((d + 1) * 24, wLoArr.length, wHiArr.length); i++) {
      const w = windAtPressure(summitP, bracket, wLoArr[i], wHiArr[i]);
      if (w != null && w > mx) mx = w;
    }
    if (mx !== -Infinity) any = true;
    out.push(mx === -Infinity ? 0 : mx);
  }
  return any ? out : null;
}

async function fetchLive(name: string, coords: { lat: number; lon: number; elevation?: number }): Promise<WeatherItem | null> {
  try {
    /* باد در تراز قله — درون‌یابی از ترازهای فشار:
     * wind_speed_10m در Open-Meteo بادِ «سطح مدل» است؛ مدلِ هم‌گردشیِ ~۱۱ کیلومتری
     * قله‌های تیز (مثل علم‌کوه) را صاف می‌کند — DEM همان نقطه حدود ۳٫۴–۳٫۸ کیلومتر
     * است، نه ۴۸۵۰ متر — پس بادِ باکس‌ها همیشه به‌مراتب کمتر از واقعیتِ قله بود.
     * پارامتر elevation خود Open-Meteo فقط دما را اصلاح می‌کند، نه باد. راهِ درست:
     * باد را از ترازهای فشار (هوای آزاد) در فشارِ تقریبیِ قله درون‌یابی می‌کنیم —
     * همان رویکرد پیش‌بینی‌های کوهستانی مثل mountain-forecast. */
    const summitP = pressureAtElevation(coords.elevation ?? 0);
    const bracket = bracketLevels(summitP);
    const windVars = bracket ? `,wind_speed_${bracket.lo}hPa,wind_speed_${bracket.hi}hPa` : ``;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
      (coords.elevation ? `&elevation=${coords.elevation}` : ``) +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m${windVars}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,wind_speed_10m_max` +
      `&hourly=temperature_2m,freezing_level_height${windVars}&forecast_days=5&timezone=Asia%2FTehran`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      current?: { temperature_2m: number; apparent_temperature?: number; relative_humidity_2m: number; weather_code: number; wind_speed_10m: number } & Record<string, number>;
      hourly?: { time: string[]; freezing_level_height: number[] } & Record<string, number[]>;
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        sunrise: string[];
        sunset: string[];
        wind_speed_10m_max: number[];
      };
    };
    if (!j.current) return null;

    // snow line ≈ freezing level near midday (first 24h)
    let snowLine = 4200;
    const ft = j.hourly?.time ?? [];
    const fv = j.hourly?.freezing_level_height ?? [];
    const mid = ft.findIndex((t) => t.includes("T12:00"));
    if (mid >= 0 && fv[mid] != null) snowLine = Math.round(fv[mid] / 50) * 50;

    const daily: WeatherItem["daily"] = [];
    const dt = j.daily?.time ?? [];
    for (let i = 0; i < Math.min(dt.length, 5); i++) {
      const w = wmo(j.daily!.weather_code[i] ?? 0);
      const date = new Date(`${dt[i]}T12:00:00`);
      const label = i === 0 ? "امروز" : i === 1 ? "فردا" : (weekdayFa.format(date) || "");
      daily.push({
        label,
        icon: w.icon,
        tMaxFa: `${toFa(Math.round(j.daily!.temperature_2m_max[i]))}°`,
        tMinFa: `${toFa(Math.round(j.daily!.temperature_2m_min[i]))}°`,
      });
    }

    const cond = wmo(j.current.weather_code);
    const temp = Math.round(j.current.temperature_2m);
    // دمای حسی — apparent_temperature در همان ارتفاعِ اصلاح‌شدهٔ قله
    const feelsLike =
      j.current.apparent_temperature != null && Number.isFinite(j.current.apparent_temperature)
        ? Math.round(j.current.apparent_temperature)
        : null;
    // باد قله: درون‌یابیِ تراز فشار؛ نبودِ/خرابیِ دادهٔ ترازها → باد سطح مدل
    const summitWind = bracket
      ? windAtPressure(
          summitP,
          bracket,
          j.current[`wind_speed_${bracket.lo}hPa`],
          j.current[`wind_speed_${bracket.hi}hPa`]
        )
      : null;
    const wind = Math.round(summitWind ?? j.current.wind_speed_10m);
    const humidity = Math.round(j.current.relative_humidity_2m);
    const dCodes = j.daily?.weather_code ?? [];
    // بیشینهٔ بادِ هر روز از درون‌یابی ساعتیِ ترازهای فشار (باد قله)؛
    // نبودِ داده → بیشینهٔ باد سطح مدل (مثل قبل)
    const dWindMax = Math.max(
      0,
      ...(summitDailyWindMax(summitP, bracket, j.hourly, j.daily?.time?.length ?? 0) ??
        (j.daily?.wind_speed_10m_max?.length ? j.daily.wind_speed_10m_max : [wind]))
    );
    return {
      peak: name,
      condition: cond.label,
      icon: cond.icon,
      tempC: temp,
      tempFa: toFa(temp),
      feelsLikeFa: feelsLike !== null ? toFa(feelsLike) : undefined,
      windKmh: wind,
      windFa: toFa(wind),
      humidity,
      humidityFa: toFa(humidity),
      snowLineM: snowLine,
      snowLineFa: toFa(groupFa(snowLine)),
      sunrise: faTime(j.daily?.sunrise?.[0]),
      sunset: faTime(j.daily?.sunset?.[0]),
      advisory: advisoryFrom(dCodes, dWindMax),
      source: "open-meteo",
      daily,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const names = (sp.get("peaks") ?? sp.get("peak") ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, 6);

  if (names.length === 0) {
    return NextResponse.json({ items: [] });
  }

  const requested = sp.get("provider") ?? "open-meteo";
  const keys = await readWeatherKeys();
  // ارائه‌دهندهٔ مؤثر — کلیددارها بدون کلید به Open-Meteo برمی‌گردند
  const provider: "open-meteo" | "openweathermap" | "meteosource" =
    requested === "openweathermap" && keys.owmKey
      ? "openweathermap"
      : requested === "meteosource" && keys.msKey
        ? "meteosource"
        : "open-meteo";

  const dayKey = new Date().toISOString().slice(0, 10);

  // ارتفاع قله از بالاترین نقطهٔ ترک مسیر لینک‌شده (GPX) — fallback: ارتفاع ثبت‌شدهٔ قله
  const elevByPeak = new Map<string, number>();
  const coordByPeak = new Map<string, { lat: number; lon: number }>();
  try {
    const peakRows = await db.peak.findMany({
      where: { name: { in: names } },
      select: { name: true, height: true, trackSlug: true, lat: true, lng: true },
    });
    const trackIds = [...new Set(peakRows.map((p) => p.trackSlug).filter(Boolean))];
    const tracks =
      trackIds.length > 0
        ? await db.track.findMany({
            where: { id: { in: trackIds }, maxElevation: { gt: 0 } },
            select: { id: true, maxElevation: true },
          })
        : [];
    const elevByTrack = new Map(tracks.map((t) => [t.id, t.maxElevation]));
    for (const p of peakRows) {
      const fromTrack = p.trackSlug ? (elevByTrack.get(p.trackSlug) ?? 0) : 0;
      elevByPeak.set(p.name, fromTrack > 0 ? fromTrack : p.height > 0 ? p.height : 0);
      if (p.lat && p.lng) coordByPeak.set(p.name, { lat: p.lat, lon: p.lng });
    }
  } catch {
    /* دیتابیس در دسترس نیست — ارتفاع/مختصات ثابت PEAK_COORDS استفاده می‌شود */
  }

  const items = await Promise.all(
    names.map(async (name) => {
      const key = `${provider}|${name}|${dayKey}`;
      const hit = cache.get(key);
      if (hit && Date.now() < hit.exp) return hit.item;

      const base = PEAK_COORDS[name];
      // اولویت ارتفاع: ترک مسیر GPX ← ارتفاع قله ← مقدار ثابت.
      // مختصات: مختصاتِ ثبت‌شدهٔ خود قله (دقیق‌ترین نقطه — قلهٔ دیتابیسی) مقدم
      // است و مقدار ثابت فقط fallback است؛ سابقاً ثابت مقدم بود و برای سبلان ~۱۹
      // کیلومتر دورتر از قلهٔ واقعی بود (اصلاح: باکس هوا باید سرِ قله باشد).
      const el = elevByPeak.get(name) || base?.elevation || 0;
      const own = coordByPeak.get(name);
      const lat = own?.lat || base?.lat || 0;
      const lon = own?.lon || base?.lon || 0;
      const coords = lat && lon ? { lat, lon, elevation: el || base?.elevation || 0 } : undefined;
      let item: WeatherItem | null = null;
      if (coords) {
        if (provider === "openweathermap") item = await fetchOWM(name, coords, keys.owmKey);
        else if (provider === "meteosource") item = await fetchMeteoSource(name, coords, keys.msKey);
        else item = await fetchLive(name, coords);
      }
      item ??= mockItem(name, dayKey);
      cache.set(key, { exp: Date.now() + (item.source === "mock" ? MOCK_TTL : CACHE_TTL), item });
      return item;
    })
  );

  // خودِ API سمت سرور ۲۰ دقیقه کش می‌شود؛ این هدر فقط به مرورگر اجازه می‌دهد
  // ۵ دقیقه از پاسخ استفاده کند تا جابجایی بین صفحات درخواست تکراری نزند
  return NextResponse.json({ items }, {
    headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=600" },
  });
}
