import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getForecast } from "@/lib/mountain-forecast";
import { effectiveWeatherProvider, parseWeatherDisplay } from "@/lib/site-settings";
import { HOME_SECTIONS_SETTING_KEY, sanitizeSections } from "@/lib/home-config";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";
import type { MfForecast } from "@/lib/mountain-forecast-shared";

export const dynamic = "force-dynamic";

/**
 * GET /api/weather-display — دادهٔ باکس نمایشی «پنجرهٔ صعود» صفحهٔ اصلی
 * وقتی سرویس‌دهندهٔ مؤثر همان مخاطب (میهمان / عضو) mountain-forecast باشد.
 *
 * اصول:
 * - سرویس‌دهنده از «مرجع واحد» تنظیمات (audience.guest / audience.member) و
 *   نشست واقعی سرور خوانده می‌شود — نه از پارامتر کلاینت؛ پس قابل دور زدن نیست.
 * - داده از همان کش مشترک getForecast میآید؛ کرول خودکار (weather-cron) کش را
 *   گرم نگه میدارد. بازهٔ کش از home.cacheHours پنل خوانده می‌شود.
 * - ترجمهٔ خلاصهها در همین «نمایش برای کاربر» انجام می‌شود (translate:true).
 * - محدودساز نرخ IP (۳۰/دقیقه)؛ چون پاسخ به نشست وابسته است private/no-store است.
 * - قله‌های بدون لینک mountain-forecast اصلاً در خروجی نمی‌آیند.
 * - هر فراخوانی در WeatherLog ثبت می‌شود.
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
  r: { ok: boolean; cached?: boolean; merged?: boolean; stale?: boolean; error?: string },
  startedAt: number,
  requestedBy: string
) {
  const status = !r.ok ? "error" : r.stale ? "stale" : r.cached ? "cache" : "ok";
  const detail = !r.ok
    ? (r.error ?? "کرال ناموفق بود")
    : r.stale
      ? "تازه‌سازی ناموفق — آخرین دادهٔ سالم سرو شد"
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

  const user = await getSessionUser(req);
  const row = await db.setting.findUnique({ where: { key: "weatherDisplay" } });
  const cfg = parseWeatherDisplay(row?.value);
  // مرجع واحد: سرویس‌دهندهٔ همان مخاطب تصمیم میگیرد (نشست سرور، نه پارامتر کلاینت)
  const provider = effectiveWeatherProvider(cfg, !!user);
  if (provider !== "mountain-forecast") {
    // باکس روی API عمومی است — کلاینت خودش /api/weather را صدا میزند
    return NextResponse.json({ ok: false, error: "provider-not-mountain-forecast" }, { status: 400 });
  }

  const names = await homePeaks();
  const items: DisplayItem[] = [];
  const requestedBy = user ? "باکس نمایشی صفحهٔ اصلی (عضو)" : "باکس نمایشی صفحهٔ اصلی (میهمان)";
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
      const r = await getForecast(url, cfg.home.cacheHours);
      logDisplay(name, url, r, startedAt, requestedBy);
      // دادهٔ کهنه هم پذیرفته می‌شود — قله نباید فقط به‌خاطر یک خطای موقتِ
      // تازه‌سازی از باکسِ صفحهٔ اصلی حذف شود (getForecast در حالت خطا،
      // «آخرین دادهٔ خوب» را با ok:true برمی‌گرداند).
      if (r.data) {
        items.push({ peak: name, height: peak?.height ?? null, forecast: r.data });
      }
    } catch {
      /* قلهٔ مشکل‌دار — از خروجی حذف می‌شود تا بقیهٔ باکس سالم بماند */
    }
  }

  return NextResponse.json(
    { ok: true, items },
    // پاسخ وابسته به نشست است — حتماً private و بدون کش مرورگر
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
