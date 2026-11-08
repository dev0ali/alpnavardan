import { db } from "@/lib/db";
import { dispatchNotify } from "@/lib/notify-dispatch";
import type { MfForecast, MfPeriod } from "@/lib/mountain-forecast-shared";

/**
 * سامانه اعلام وضعیت هشدار — پایش شرایط جوی برنامه‌های نزدیک (خواستهٔ کاربر).
 *
 *  «قله های برنامه های درحال ثبتنام و تکمیل ظرفیت را رصد میکنه (۴۸ ساعت قبل
 *   از شروع برنامه تا زمان اجرای آن، به اندازه هر دفعه که کش کرول جدول برنامه
 *   آپدیت بشه، سرعت باد روی قله رو بررسی میکنه، اگه بیشتر از حدی (پیشفرض ۳۵
 *   km/h) باشه یک پیام هشدار در صندوق اعلانات ایجاد کنه؛ بارندگی هم پارامتر
 *   باشد — پیشفرض ۱۰mm)»
 *
 * اصول:
 * - پیکربندی در Setting کلید "weatherAlert" — پیش‌فرض خاموش (سوییچ پنل).
 * - بازهٔ پایش: از ۴۸ ساعت پیش از شروع برنامه تا پایان اجرای آن (endISO یا
 *   startISO + durationDays) — پوشش روزهای اجرا برای ایمنی بیشتر.
 * - بررسی فقط وقتی که کشِ کرولِ همان قله به‌روز شود (الگوی before/after در
 *   weather-cron) — هیچ فچ اضافه‌ای به منبع نمی‌رود؛ قاعدهٔ «یک فچ در هر
 *   به‌روزرسانی داده» حفظ می‌شود.
 * - گیرنده: فقط صندوق اعلانات مدیران (audience="admins") — طبق انتخاب کاربر.
 * - ضدتکرار: dedupeKey = "wxalert:<slug>:<dateIso>:<period>" — هر برنامه/روز/
 *   بازه فقط یک هشدار؛ هشدار بعدی همان بازه رد می‌شود.
 */

export interface WeatherAlertConfig {
  enabled: boolean;
  /** آستانهٔ سرعت باد km/h — پیش‌فرض ۳۵ */
  windKmh: number;
  /** بررسی بارش فعال باشد؟ — پیش‌فرض بله */
  rainEnabled: boolean;
  /** آستانهٔ بارش هر بازه mm — پیش‌فرض ۱۰ */
  rainMm: number;
}

export const DEFAULT_WEATHER_ALERT_CONFIG: WeatherAlertConfig = {
  enabled: false,
  windKmh: 35,
  rainEnabled: true,
  rainMm: 10,
};

export const WEATHER_ALERT_SETTING_KEY = "weatherAlert";

/** بازهٔ پایش — ۴۸ ساعت پیش از شروع (خواستهٔ کاربر) */
export const ALERT_LEAD_MS = 48 * 60 * 60 * 1000;

/** سقف آستانه‌ها — در پیکربندی پنل هم اعمال می‌شود */
const MAX_WIND = 150;
const MAX_RAIN = 200;

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return n;
}

/** پارس tolerant پیکربندی هشدار — دادهٔ غایب/خراب = پیش‌فرض‌ها. */
export function parseWeatherAlertConfig(raw: string | undefined | null): WeatherAlertConfig {
  let o: Record<string, unknown> = {};
  try {
    const v = JSON.parse(raw ?? "");
    if (v && typeof v === "object") o = v as Record<string, unknown>;
  } catch {
    /* JSON خراب → پیش‌فرض */
  }
  return {
    enabled: o.enabled === true,
    windKmh: clampNum(o.windKmh, 1, MAX_WIND, DEFAULT_WEATHER_ALERT_CONFIG.windKmh),
    rainEnabled: o.rainEnabled !== false,
    rainMm: clampNum(o.rainMm, 1, MAX_RAIN, DEFAULT_WEATHER_ALERT_CONFIG.rainMm),
  };
}

export async function getWeatherAlertConfig(): Promise<WeatherAlertConfig> {
  const row = await db.setting.findUnique({ where: { key: WEATHER_ALERT_SETTING_KEY } });
  return parseWeatherAlertConfig(row?.value);
}

export async function saveWeatherAlertConfig(cfg: WeatherAlertConfig): Promise<WeatherAlertConfig> {
  const normalized = parseWeatherAlertConfig(JSON.stringify(cfg));
  await db.setting.upsert({
    where: { key: WEATHER_ALERT_SETTING_KEY },
    update: { value: JSON.stringify(normalized), updatedAt: new Date() },
    create: { key: WEATHER_ALERT_SETTING_KEY, value: JSON.stringify(normalized) },
  });
  return normalized;
}

/* ── برنامه‌های در بازهٔ پایش ── */

export interface AlertProgram {
  id: string;
  slug: string;
  title: string;
  peakName: string;
  startISO: string;
  endISO: string;
  durationDays: number;
  forecastUrl: string;
  forecastCacheHours: number;
}

/** پایان اجرای برنامه — endISO معتبر یا start + (durationDays-1) روز؛
 *  فرمول واحد برای پنجرهٔ پایش و بررسی روزها تا هر دو جای سرِ یک عدد بمانند. */
export function programEndMs(startISO: string, endISO: string, durationDays?: number): number {
  const start = Date.parse(startISO);
  let end = Date.parse((endISO ?? "").trim());
  if (!Number.isFinite(end) || end < start) {
    end = start + Math.max(0, (durationDays ?? 1) - 1) * 86_400_000;
  }
  return end;
}

/**
 * برنامه‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» که شروع‌شان در بازهٔ پایش است:
 * از ۴۸ ساعت پیش از شروع تا پایان اجرا (خواستهٔ کاربر: «۴۸ ساعت قبل از شروع
 * برنامه تا زمان اجرای آن» — روزهای اجرا هم پوشش داده می‌شود).
 */
export async function programsInAlertWindow(now = Date.now()): Promise<AlertProgram[]> {
  const rows = await db.program.findMany({
    where: {
      published: true,
      status: { in: ["در حال ثبت‌نام", "تکمیل ظرفیت"] },
      startISO: { not: "" },
    },
    select: {
      id: true, slug: true, title: true, peakName: true, startISO: true, endISO: true,
      durationDays: true, forecastUrl: true, forecastCacheHours: true,
    },
  });

  const out: AlertProgram[] = [];
  for (const p of rows) {
    const start = Date.parse(p.startISO);
    if (!Number.isFinite(start)) continue;
    const end = programEndMs(p.startISO, p.endISO ?? "", p.durationDays);
    if (now < start - ALERT_LEAD_MS || now > end + 86_400_000) continue;
    // لینک پیش‌بینی — از خود برنامه یا قلهٔ هم‌نام
    let url = p.forecastUrl?.trim() ?? "";
    if (!url) {
      const peak = await db.peak.findFirst({ where: { name: p.peakName }, select: { forecastUrl: true } });
      url = peak?.forecastUrl?.trim() ?? "";
    }
    if (!url) continue;
    out.push({
      id: p.id,
      slug: p.slug,
      title: p.title,
      peakName: p.peakName,
      startISO: p.startISO,
      endISO: p.endISO ?? "",
      durationDays: p.durationDays,
      forecastUrl: url,
      forecastCacheHours: p.forecastCacheHours || 6,
    });
  }
  return out;
}

/* ── بررسی یک جدول پیش‌بینی علیه آستانه‌ها ── */

export interface WeatherBreach {
  dateIso: string;
  period: MfPeriod["period"];
  periodFa: string;
  /** km/h — فقط هنگام عبور باد */
  windSpeed: number | null;
  /** mm — فقط هنگام عبور بارش */
  rainMm: number | null;
}

/** بازه‌های عبور‌کرده از آستانه در روزهای هم‌پوشان با اجرای برنامه. */
export function findBreaches(
  forecast: MfForecast,
  program: Pick<AlertProgram, "startISO" | "endISO" | "slug" | "durationDays">,
  cfg: WeatherAlertConfig,
  now = Date.now()
): WeatherBreach[] {
  const start = Date.parse(program.startISO);
  const end = programEndMs(program.startISO, program.endISO, program.durationDays);
  const startDay = Math.floor(start / 86_400_000);
  const endDay = Math.floor(end / 86_400_000);

  const out: WeatherBreach[] = [];
  for (const day of forecast.days) {
    if (!day.dateIso) continue;
    const dayNum = Math.floor(Date.parse(day.dateIso + "T00:00:00Z") / 86_400_000);
    if (!Number.isFinite(dayNum) || dayNum < startDay || dayNum > endDay) continue;
    for (const p of day.periods) {
      // بازه‌های تزریقیِ پشتیبان صبح، جزو دادهٔ زندهٔ منبع نیستند — رد
      if (p.backfilled) continue;
      const windBreach = p.windSpeed !== null && p.windSpeed >= cfg.windKmh;
      const rainBreach = cfg.rainEnabled && p.rainMm !== null && p.rainMm >= cfg.rainMm;
      if (!windBreach && !rainBreach) continue;
      // بازهٔ گذشتهٔ امروز را هشدار نده (صبحِ ردشده) — فقط از «الان» به بعد
      if (dayNum === Math.floor(now / 86_400_000) && periodHasPassed(p.period, now)) continue;
      out.push({
        dateIso: day.dateIso,
        period: p.period,
        periodFa: p.periodFa,
        windSpeed: windBreach ? p.windSpeed : null,
        rainMm: rainBreach ? p.rainMm : null,
      });
    }
  }
  return out;
}

/** آیا بازهٔ داده‌شدهٔ امروز از گذشته است؟ (صبح بعد از ظهر می‌گذرد؛ ظهر بعد از شب) */
function periodHasPassed(period: MfPeriod["period"], now: number): boolean {
  const h = new Date(now).getHours();
  if (period === "AM") return h >= 12;
  if (period === "PM") return h >= 18;
  return false; // شب تا پایان روز می‌ماند
}

const PERIOD_FA_FULL: Record<MfPeriod["period"], string> = {
  AM: "صبح",
  PM: "ظهر",
  night: "شب",
};

/**
 * بررسی و ایجاد هشدار برای یک برنامه با دادهٔ تازهٔ کش — به‌ازای هر بازهٔ
 * عبورکرده یک اعلان برای مدیران می‌سازد (ضدتکرار با dedupeKey). هرگز throw
 * نمی‌کند تا تیک کرولر را نشکند.
 */
export async function checkProgramAlerts(
  program: AlertProgram,
  forecast: MfForecast,
  cfg: WeatherAlertConfig,
  now = Date.now()
): Promise<number> {
  try {
    const breaches = findBreaches(forecast, program, cfg, now);
    let created = 0;
    for (const b of breaches) {
      const parts: string[] = [];
      if (b.windSpeed !== null) parts.push(`باد ${b.windSpeed} km/h (آستانهٔ ${cfg.windKmh})`);
      if (b.rainMm !== null) parts.push(`بارش ${b.rainMm}mm (آستانهٔ ${cfg.rainMm})`);
      // کانال‌ها و قالب متن از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها)
      const row = await dispatchNotify({
        typeKey: "wxalert",
        audience: "admins",
        vars: {
          "نام_برنامه": program.title,
          "نام_قله": program.peakName,
          "بازه_زمانی": PERIOD_FA_FULL[b.period],
          "تاریخ_هشدار": b.dateIso,
          "شرایط_هوا": parts.join(" و "),
        },
        link: `/programs/${program.slug}`,
        icon: b.windSpeed !== null ? "wind" : "cloud-rain",
        level: "warning",
        kind: "weather-alert",
        dedupeKey: `wxalert:${program.slug}:${b.dateIso}:${b.period}`,
        actor: "سیستم خودکار",
      });
      if (row.inbox) {
        created += 1;
        console.log(
          `[wx-alert] ${program.slug} ${b.dateIso} ${b.period} — wind=${b.windSpeed ?? "-"} rain=${b.rainMm ?? "-"} → اعلان مدیران ساخته شد`
        );
      }
    }
    return created;
  } catch (e) {
    console.error("[wx-alert] checkProgramAlerts failed", e);
    return 0;
  }
}
