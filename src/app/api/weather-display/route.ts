import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getForecast } from "@/lib/mountain-forecast";
import { parseWeatherDisplay, WEATHER_DISPLAY_PEAKS_MAX } from "@/lib/site-settings";
import { HOME_SECTIONS_SETTING_KEY, sanitizeSections } from "@/lib/home-config";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";
import type { MfForecast } from "@/lib/mountain-forecast-shared";

export const dynamic = "force-dynamic";

/**
 * GET /api/weather-display?section=home|peaks — دادهٔ باکس‌های نمایشی
 * «mountain-forecast» برای بازدیدکنندگان (بدون عضویت — خواستهٔ کاربر: باکس
 * صفحهٔ اصلی و صفحهٔ قله‌ها دادهٔ جدول دقیق را از کش نشان می‌دهند).
 *
 * اصول:
 * - داده از همان کش مشترک getForecast می‌آید؛ کرول خودکار (weather-cron) کش را
 *   گرم نگه می‌دارد — این مسیر تقریباً همیشه cache-hit است. اگر کش منقضی باشد
 *   همین‌جا (در اولین نمایش کاربر) یک فچ به منبع می‌رود و کش مشترک دوباره پر
 *   می‌شود — همان رفتار عادی، با اولویت بازهٔ کشِ باکس.
 * - بازهٔ کشِ باکس (پنل: تنظیمات ← هواشناسی ← نمایش آب و هوا) روی مسیر عادیِ
 *   هر قله اولویت دارد — همان ttl به getForecast پاس می‌شود.
 * - ترجمهٔ خلاصه‌ها در همین «نمایش برای کاربر» انجام می‌شود (translate:true؛
 *   حالت گوگل سروری نمی‌شود، حالت Lara فقط ترجمه‌های جاافتاده را تنبل پر می‌کند).
 * - محدودساز نرخ IP (۳۰/دقیقه) — پاسخ عمومی ۱۰ دقیقه در مرورگر کش می‌شود.
 * - قله‌های بدون لینک mountain-forecast اصلاً در خروجی نمی‌آیند (UI فرومی‌ریزد).
 * - هر فراخوانی در WeatherLog ثبت می‌شود (خواستهٔ کاربر: لاگ لودهای آب‌وهوا همهٔ
 *   مسیرها را پوشش دهد) — قبلاً کرالِ این مسیر اصلاً ثبت نمی‌شد و بعد از
 *   پاک‌کردن کش، لاگ فقط ردیف‌های «از کشِ» کرول خودکار را نشان می‌داد در حالی
 *   که این مسیر واقعاً کرول می‌کرد (باگ گزارش‌شده).
 */

interface DisplayItem {
  peak: string;
  height: number | null;
  forecast: MfForecast;
}

/** ثبت یک فراخوانی باکس نمایشی در WeatherLog — هرگز پاسخ را نمی‌شکند. */
function logDisplay(
  peak: string,
  url: string,
  r: { ok: boolean; cached?: boolean; merged?: boolean; error?: string },
  startedAt: number,
  requestedBy: string
) {
  const status = !r.ok ? "error" : r.cached ? "cache" : "ok";
  const detail = !r.ok
    ? (r.error ?? "کرال ناموفق بود")
    : r.cached
      ? "پاسخ از کش"
      : r.merged
        ? "کرال موفق (ادغام با فراخوان هم‌زمان)"
        : "کرال موفق از منبع";
  void db.weatherLog
    .create({
      data: {
        url: url.slice(0, 400),
        peak: peak.slice(0, 120),
        status: status.slice(0, 40),
        durationMs: Date.now() - startedAt,
        detail: detail.slice(0, 400),
        requestedBy: requestedBy.slice(0, 80),
      },
    })
    .catch((e: unknown) => console.error("[wx-display] weather-log failed", e));
}

async function homePeaks(): Promise<string[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: HOME_SECTIONS_SETTING_KEY } });
    if (!row) return [];
    const sections = sanitizeSections(JSON.parse(row.value));
    const w = sections.find((s) => s.key === "weather");
    if (!w || w.enabled === false) return [];
    const cfg = w.config as { peaks?: string[] } | undefined;
    return (cfg?.peaks ?? []).filter((p) => typeof p === "string" && p.trim());
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const rl = rateLimit(`wxdisp:ip:${getClientIp(req)}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "درخواست‌ها بیش از حد مجاز است." }, { status: 429 });
  }

  const section = req.nextUrl.searchParams.get("section") ?? "home";
  if (section !== "home" && section !== "peaks") {
    return NextResponse.json({ ok: false, error: "بخش نامعتبر است." }, { status: 400 });
  }

  const row = await db.setting.findUnique({ where: { key: "weatherDisplay" } });
  const cfg = parseWeatherDisplay(row?.value);
  const sec = section === "home" ? cfg.home : cfg.peaksPage;
  if (sec.provider !== "mountain-forecast") {
    // باکس این بخش روی API عمومی است — کلاینت خودش /api/weather را صدا می‌زند
    return NextResponse.json({ ok: false, error: "provider-not-mountain-forecast" }, { status: 400 });
  }

  const names =
    section === "home"
      ? await homePeaks()
      : cfg.peaksPage.peaks.length > 0
        ? cfg.peaksPage.peaks
        : (
            await db.peak.findMany({
              orderBy: [{ height: "desc" }, { name: "asc" }],
              take: WEATHER_DISPLAY_PEAKS_MAX,
              select: { name: true },
            })
          ).map((p) => p.name);

  const items: DisplayItem[] = [];
  const requestedBy = section === "home" ? "باکس نمایشی صفحهٔ اصلی" : "باکس نمایشی صفحهٔ قله‌ها";
  for (const name of names) {
    try {
      const peak = await db.peak.findFirst({
        where: { name },
        select: { height: true, forecastUrl: true },
      });
      const url = peak?.forecastUrl?.trim() ?? "";
      if (!url || !isValidMountainForecastUrl(url)) continue;
      // نمایش برای کاربر → translate:true (ترجمهٔ تنبل خلاصه‌ها فقط همین‌جا)
      const startedAt = Date.now();
      const r = await getForecast(url, sec.cacheHours);
      logDisplay(name, url, r, startedAt, requestedBy);
      if (r.ok && r.data) {
        items.push({ peak: name, height: peak?.height ?? null, forecast: r.data });
      }
    } catch {
      /* قلهٔ مشکل‌دار — از خروجی حذف می‌شود تا بقیهٔ باکس سالم بماند */
    }
  }

  return NextResponse.json(
    { ok: true, items },
    { headers: { "Cache-Control": "public, max-age=600" } }
  );
}
