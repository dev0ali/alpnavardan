import { NextRequest, NextResponse } from "next/server";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * GET /api/weather?peaks=دماوند,علم‌کوه
 * Live forecasts from Open-Meteo (WMO codes → Persian labels/icons, snow line
 * from the freezing-level isotherm) + a 5-day mini outlook. Peaks without
 * coordinates (or on any fetch error) fall back to the deterministic
 * pseudo-forecast, so the UI never breaks.
 */

const PEAK_COORDS: Record<string, { lat: number; lon: number }> = {
  "دماوند": { lat: 35.955, lon: 52.11 },
  "علم‌کوه": { lat: 36.39, lon: 50.93 },
  "سبلان": { lat: 38.27, lon: 47.83 },
  "الوند": { lat: 34.73, lon: 48.45 },
  "توچال": { lat: 35.88, lon: 51.42 },
  "زردکوه بختیاری": { lat: 32.65, lon: 50.07 },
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
  windKmh: number;
  windFa: string;
  humidity: number;
  humidityFa: string;
  snowLineM: number;
  snowLineFa: string;
  sunrise?: string;
  sunset?: string;
  advisory: Advisory;
  source: "open-meteo" | "mock";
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
 * Danger: thunderstorm or heavy snow/blizzard. Caution: any precipitation,
 * fog or strong wind. Good: stable window — framed as a climb suggestion.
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
      title: "باد شدید",
      text: `سرعت باد تا ${toFa(Math.round(windKmh))} کیلومتر بر ساعت پیش‌بینی می‌شود؛ در گردنه‌ها و پشته‌های بادخورده احتیاط کنید.`,
    };
  return {
    level: "good",
    title: "شرایط مساعد",
    text: "پیش‌بینی ۵ روزه پایدار و بدون بارش مهم است؛ پنجرهٔ مناسبی برای برنامه‌ریزی صعود است.",
  };
}

function mockAdvisory(icon: string, windKmh: number): Advisory {
  if (icon === "wind")
    return {
      level: "caution",
      title: "باد شدید",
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

/* ── in-memory cache (20 min) to keep Open-Meteo usage friendly ── */
const CACHE_TTL = 20 * 60 * 1000;
const cache = new Map<string, { at: number; item: WeatherItem }>();

async function fetchLive(name: string, coords: { lat: number; lon: number }): Promise<WeatherItem | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,wind_speed_10m_max` +
      `&hourly=freezing_level_height&forecast_days=5&timezone=Asia%2FTehran`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      current?: { temperature_2m: number; relative_humidity_2m: number; weather_code: number; wind_speed_10m: number };
      hourly?: { time: string[]; freezing_level_height: number[] };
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
    const wind = Math.round(j.current.wind_speed_10m);
    const humidity = Math.round(j.current.relative_humidity_2m);
    const dCodes = j.daily?.weather_code ?? [];
    const dWindMax = Math.max(0, ...(j.daily?.wind_speed_10m_max ?? [wind]));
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

  const dayKey = new Date().toISOString().slice(0, 10);

  const items = await Promise.all(
    names.map(async (name) => {
      const key = `${name}|${dayKey}`;
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < CACHE_TTL) return hit.item;

      const coords = PEAK_COORDS[name];
      const item = (coords ? await fetchLive(name, coords) : null) ?? mockItem(name, dayKey);
      cache.set(key, { at: Date.now(), item });
      return item;
    })
  );

  return NextResponse.json({ items });
}
