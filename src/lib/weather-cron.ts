/**
 * weather-cron — کرول خودکار زمان‌بندی‌شدهٔ mountain-forecast برای باکس‌های
 * «نمایش آب و هوا» (خواستهٔ کاربر):
 *
 *   «اینجا هر n ساعت که تعیین میشه بصورت cron و خودکار بارگیری و کرول از سایت
 *    mountain-forecast انجام میشه و نیازی نیست حتما کاربری وارد سایت بشه ...
 *    دیتای کش کاملا مشترکه و در همانجایی از پروفایل هر قله ذخیره میشه که توی
 *    حالت عادی ذخیره میشه»
 *
 * اصول:
 * - هر دقیقه یک تیک (همان الگوی بکاپ خودکار)؛ برای هر قلهٔ نمایشی که ارائه‌دهنده‌اش
 *   mountain-forecast است، getForecast با بازهٔ کشِ همان باکس صدا زده می‌شود.
 *   getForecast خودش قفل کش است: اگر داده هنوز تازه باشد هیچ فچی به منبع نمی‌رود —
 *   یعنی «اولویت بازهٔ باکس» به‌طور طبیعی اعمال می‌شود و کرول تکراری رخ نمی‌دهد.
 * - کش کاملاً مشترک با مسیر عادی است (همان Map درون‌حافظه‌ایِ getForecast که
 *   /api/mountain-forecast هم استفاده می‌کند) — دو کش مجزا وجود ندارد.
 * - کرول خودکار «بدون ترجمه» است (translate:false) تا سهمیهٔ ترجمه‌گر (Lara)
 *   هدر نرود؛ ترجمه هنگام نمایش واقعی برای کاربر با healMissingTranslations
 *   به‌صورت تنبل انجام می‌شود (مسیر نمایش = translate:true).
 * - با هر تیک حداکثر یک فچ به منبع برای هر قله — بودجهٔ ۲۰ کرال در دقیقهٔ
 *   getForecast هم به‌عنوان سد نهایی باقی است.
 * - فقط کرال‌های واقعی در WeatherLog ثبت می‌شوند (requestedBy=«کرول خودکار»).
 *   برخورد کش یعنی «هیچ اتفاقی نیفتاده» — ثبت ردیف «از کش» به‌ازای هر تیکِ
 *   هر دقیقه فقط نویز بود: لاگ واقعی را غرق می‌کرد، دیتابیس را با هزاران
 *   ردیف بی‌معنی پر می‌کرد و فشار نوشتن پیوسته خطای SQLite را هم می‌آورد
 *   (باگ گزارش‌شده: بعد از پاک‌کردن کش همه‌چیز «از کش» دیده می‌شد).
 */

import { db } from "@/lib/db";
import { isMaintenance } from "@/lib/maintenance";
import { getForecast, peekForecastCache } from "@/lib/mountain-forecast";
import { parseWeatherDisplay, WEATHER_DISPLAY_PEAKS_MAX } from "@/lib/site-settings";
import { HOME_SECTIONS_SETTING_KEY, sanitizeSections } from "@/lib/home-config";
import { getWeatherAlertConfig, programsInAlertWindow, checkProgramAlerts, type AlertProgram } from "@/lib/weather-alert";

const TICK_MS = 60_000;

interface WeatherCronState {
  started?: boolean;
  running?: boolean;
}

const g = globalThis as typeof globalThis & { __alpWeatherCron?: WeatherCronState };

/** بخش‌های صفحهٔ اصلی از Setting خوانده می‌شود — قله‌های بخش «پنجرهٔ صعود». */
async function homeWeatherPeaks(): Promise<string[]> {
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

/** نتیجهٔ یک کرول خودکار را در WeatherLog ثبت می‌کند — هرگز تیک را نمی‌شکند. */
function logAutoCrawl(peak: string, url: string, status: string, startedAt: number, detail = "") {
  void db.weatherLog
    .create({
      data: {
        url: url.slice(0, 400),
        peak: peak.slice(0, 120),
        status: status.slice(0, 40),
        durationMs: Date.now() - startedAt,
        detail: detail.slice(0, 400),
        requestedBy: "کرول خودکار",
      },
    })
    .catch((e: unknown) => console.error("[wx-cron] weather-log failed", e));
}

/** یک قله نمایشی را در صورت انقضای کش، خودکار کرول می‌کند. */
async function crawlPeak(peakName: string, cacheHours: number): Promise<void> {
  const startedAt = Date.now();
  try {
    const peak = await db.peak.findFirst({
      where: { name: peakName },
      select: { forecastUrl: true },
    });
    const url = peak?.forecastUrl?.trim() ?? "";
    if (!url) return; // قله بدون لینک — چیزی برای کرول نیست
    const r = await getForecast(url, cacheHours, { translate: false });
    if (!r.ok) {
      logAutoCrawl(peakName, url, "error", startedAt, r.error ?? "کرول خودکار ناموفق");
      console.log(`[wx-cron] crawl failed for ${peakName}: ${r.error}`);
      return;
    }
    // کشِ تازه = هیچ رویدادی رخ نداده — ردیف لاگ نمی‌خواهد (رفع نویز دقیقه‌ای).
    if (r.cached) return;
    // ادغام با کرالِ هم‌زمانِ در جریان (مثلاً مسیر نمایشِ کاربر) — همان فچ
    // توسط فراخوان اصلی ثبت می‌شود؛ دوباره‌نویسی نکن.
    if (r.merged) return;
    logAutoCrawl(peakName, url, "ok", startedAt, "کرول خودکار موفق");
    console.log(`[wx-cron] crawled ${peakName} (هر ${cacheHours} ساعت)`);
  } catch (e) {
    console.error("[wx-cron] unexpected error for", peakName, e);
  }
}

async function tick(state: WeatherCronState): Promise<void> {
  if (state.running) return;
  state.running = true;
  try {
    if (isMaintenance()) return;
    const row = await db.setting.findUnique({ where: { key: "weatherDisplay" } });
    const cfg = parseWeatherDisplay(row?.value);

    const jobs = new Map<string, number>(); // نام قله → کمترین بازهٔ کش
    // صفحهٔ اصلی — قله‌ها از بخش‌های صفحهٔ اصلی
    if (cfg.home.provider === "mountain-forecast") {
      for (const name of await homeWeatherPeaks()) {
        const prev = jobs.get(name);
        if (prev === undefined || cfg.home.cacheHours < prev) jobs.set(name, cfg.home.cacheHours);
      }
    }
    // صفحهٔ قله‌ها — قله‌ها از همین پنل (پیش‌فرض: اولین ۵ قلهٔ بانک مثل نوار فعلی)
    if (cfg.peaksPage.provider === "mountain-forecast") {
      let names = cfg.peaksPage.peaks;
      if (names.length === 0) {
        const top = await db.peak.findMany({
          orderBy: [{ height: "desc" }, { name: "asc" }],
          take: WEATHER_DISPLAY_PEAKS_MAX,
          select: { name: true },
        });
        names = top.map((p) => p.name);
      }
      for (const name of names) {
        const prev = jobs.get(name);
        if (prev === undefined || cfg.peaksPage.cacheHours < prev) jobs.set(name, cfg.peaksPage.cacheHours);
      }
    }
    // باکس «وضعیت آب و هوا» (صفحهٔ قله/برنامه) کرول خودکار ندارد — همان مسیر
    // عادی (کاربر وارد می‌شود و با بازهٔ کشِ خودِ قله کرول می‌شود).

    // یک قله فقط یک‌بار در هر تیک — اگر در هر دو باکس (صفحهٔ اصلی + صفحهٔ
    // قله‌ها) آمده باشد، کوچک‌ترین بازهٔ کش ملاک است تا تازه‌ترین داده
    // برقرار بماند و ردیف لاگ تکراری نوشته نشود.
    for (const [name, cacheHours] of jobs) await crawlPeak(name, cacheHours);

    // ── سامانه اعلام وضعیت هشدار — پایش برنامه‌های ۴۸ ساعته (خواستهٔ کاربر) ──
    // مستقل از باکس‌های نمایشی: حتی اگر همهٔ باکس‌ها Open-Meteo باشند، قله‌های
    // برنامه‌های در بازهٔ پایش با بازهٔ کش خودِ برنامه کرول و بررسی می‌شوند.
    await alertPass();
  } catch (e) {
    console.error("[wx-cron] tick failed", e);
  } finally {
    state.running = false;
  }
}

/* ── موتور هشدار هواشناسی ──
 * برای هر قلهٔ برنامه‌های در بازهٔ پایش (۴۸ ساعت پیش از شروع تا پایان اجرا):
 * getForecast با بازهٔ کش خودِ برنامه — اگر کش تازه باشد هیچ فچی نمی‌رود؛
 * فقط وقتی دادهٔ کش از آخرین بررسیِ ما جدیدتر شده باشد آستانه‌ها چک می‌شوند
 * (باد ≥ آستانه یا بارش ≥ آستانه → اعلان صندوق مدیران با ضدتکرار روزانه).
 * lastAlertChecked درون‌حافظه‌ای است؛ پس از ری‌استارت یک بررسی اولیه انجام
 * می‌شود و dedupeKey تکرار را می‌بندد. */
const lastAlertChecked = new Map<string, number>();

async function alertPass(): Promise<void> {
  const cfg = await getWeatherAlertConfig();
  if (!cfg.enabled) return;
  const programs = await programsInAlertWindow();
  if (programs.length === 0) return;

  // گروه‌بندی بر اساس لینک منبع — هر قله فقط یک getForecast در هر تیک
  const byUrl = new Map<string, AlertProgram[]>();
  for (const p of programs) {
    const arr = byUrl.get(p.forecastUrl) ?? [];
    arr.push(p);
    byUrl.set(p.forecastUrl, arr);
  }

  for (const [url, progs] of byUrl) {
    const startedAt = Date.now();
    try {
      const r = await getForecast(url, progs[0].forecastCacheHours, { translate: false });
      if (!r.ok || !r.data) {
        logAutoCrawl(progs[0].peakName, url, "error", startedAt, r.error ?? "کرول هشدار ناموفق");
        continue;
      }
      // فقط کرال واقعی ثبت می‌شود — برخورد کش/ادغام ردیف لاگ نمی‌خواهد (رفع نویز)
      if (!r.cached && !r.merged) {
        logAutoCrawl(progs[0].peakName, url, "ok", startedAt, "کرول هشدار موفق");
      }
      const cacheAt = peekForecastCache(url)?.at ?? 0;
      const last = lastAlertChecked.get(url) ?? 0;
      if (cacheAt > last) {
        lastAlertChecked.set(url, cacheAt);
        for (const p of progs) await checkProgramAlerts(p, r.data, cfg);
      }
    } catch (e) {
      console.error("[wx-alert] unexpected error for", progs[0].peakName, e);
    }
  }
}

/** اجرای یک‌باره در شروع سرور (instrumentation) — هر دقیقه بررسی موعد کرول. */
export function startWeatherCron(): void {
  const state = (g.__alpWeatherCron ??= {});
  if (state.started) return;
  state.started = true;
  setInterval(() => void tick(state), TICK_MS);
  console.log("[wx-cron] automatic mountain-forecast crawler started (60s tick)");
}
