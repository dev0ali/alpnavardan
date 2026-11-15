/**
 * ماژول هواشناسی دقیق کوهستان — کرال on-demand از mountain-forecast.com
 *
 * اصول سخت (درخواست صریح کاربر):
 * ۱) کرال «فقط» با درخواست کاربر انجام می‌شود — مسیر API با گیت نشستِ عضو محافظت
 *    می‌شود و هیچ زمان‌بند/کرون/پیش‌بارگذاری‌ای در کار نیست.
 * ۲) نتیجهٔ هر لینک به‌صورت پیش‌فرض ۶ ساعت کش می‌شود (بازهٔ کش از پنل ادمین،
 *    زیر لینک منبع، برای هر قله/برنامه قابل تنظیم است؛ حافظهٔ درون‌پردازشی) +
 *    کش منفی هوشمند برای خطاها (403 ← یک ساعت، 429 ← طبق Retry-After با کف
 *    ۱ دقیقه و سقف ۶ ساعت، 5xx/شبکه/پارس ← ۱۰ دقیقه، صف پر ← ۳۰ ثانیه) +
 *    ادغام درخواست‌های هم‌زمان + سقف سخت ۲ فچ هم‌زمان و بودجهٔ ۲۰ کرال در
 *    دقیقه — تا IP و سرور منبع زیر فشار نرود.
 * ۲‌ب) پایش: شمارنده‌های درون‌حافظه‌ای (getForecastStats) + یک خط لاگ
 *    «[mf-forecast]» به ازای هر کرال — پس از هر Deploy از صفر.
 * ۳) ترجمهٔ روزهای هفته و وضعیت‌ها کاملاً آفلاین و با جدول داخلی است؛
 *    سرویس ترجمهٔ آنلاینی برای آن‌ها صدا زده نمی‌شود. (استثنا: ترجمهٔ «خلاصهٔ وضعیت هوا»
 *    با Lara Translate — laratranslate.com — با مدارک ID/Secret از پنل ادمین
 *    «تنظیمات سایت ← هواشناسی»؛ شکستش انگلیسی می‌گذارد — بند ۵)
 * ۴) همیشه جدول «ارتفاع قله» (بالاترین ارتفاع موجود) کرال می‌شود.
 * ۵) همهٔ داده‌های اضافه از «همان یک فچ» استخراج می‌شود — هیچ درخواست اضافه‌ای
 *    به منبع نمی‌رود:
 *    - سطرهای freezing-level و cloud-base (سطح انجماد و پایهٔ ابر)
 *    - سطرهای sunrise و sunset (طلوع در ستون صبح، غروب در ستون ظهر)
 *    - گراف دما (freezing-graph) ← دمای ارتفاع‌های میانی بین قله و Base
 *    - ردیف summary ← خلاصهٔ «روزهای ۱–۳» و «روزهای ۴–۶» + ترجمهٔ فارسی
 *
 * ساختار HTML منبع (سرور-رندر، پایدار):
 *   <table class="forecast-table__table--content groups-6">
 *     thead: [summary] [days: «Thu 29» ...] [time: AM|PM|night ...]
 *     tbody: data-row="weather|phrases|cloud-base|wind|maps|snow|rain|
 *            temperature-max|temperature-min|temperature-chill|full|
 *            freezing-level|freezing-graph|sunrise|sunset"
 */

import { weatherTranslateEnToFa, weatherTranslateMode } from "@/lib/translate";
import {
  MF_CONDITION_FA,
  MF_DAY_FA,
  MF_PERIOD_FA,
  MF_WIND_DIR_FA,
  isValidMountainForecastUrl,
  mfDayNameFa,
  type MfDay,
  type MfForecast,
  type MfLevelTemp,
  type MfPeriod,
  type MfSummaries,
} from "@/lib/mountain-forecast-shared";

export type MfScrapeResult = { ok: true; data: MfForecast } | { ok: false; error: string };


/* ── جداول ترجمهٔ آفلاین ── */

/** ایندکس weekday جاوااسکریپت (۰=یکشنبه … ۶=شنبه) از نام مخفف/کامل انگلیسی. */
const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};

/** نام انگلیسی کامل روزها به ترتیب ایندکس weekday جاوااسکریپت (۰=یکشنبه … ۶=شنبه). */
const WEEKDAY_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** جابه‌جایی تاریخ ISO «YYYY-MM-DD» به‌اندازهٔ delta روز — مستقل از منطقهٔ زمانی. */
function isoShift(iso: string, delta: number): string {
  const [y, m, dd] = iso.split("-").map(Number);
  if (!y || !m || !dd) return iso;
  const dt = new Date(y, m - 1, dd + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/**
 * تاریخ کامل میلادی «YYYY-MM-DD» از جفت (نام روز، روز ماه) با لنگرِ زمان دریافت.
 * منبع فقط «Thu 29» می‌دهد؛ جفت (روز هفته، روز ماه) در بازهٔ ‎−۷ تا ‎+۱۴ روزِ
 * الان فقط یک‌بار رخ می‌دهد (تکرار بعدی دست‌کم ۲۸ روز بعد است) و پنجرهٔ وسیع،
 * جابه‌جایی منطقهٔ زمانی سرور را هم بی‌اثر می‌کند.
 */
function resolveDayIso(weekdayEn: string, dayNum: number | null, now: Date): string | null {
  if (dayNum === null || dayNum < 1 || dayNum > 31) return null;
  const target = WEEKDAY_INDEX[weekdayEn.trim().toLowerCase().slice(0, 3)];
  if (target === undefined) return null;
  for (let off = -7; off <= 14; off++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off);
    if (d.getDay() === target && d.getDate() === dayNum) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
  }
  return null;
}

/** نام فایل آیکون منبع (مانند daypartcloud-<hash>.svg) → کلید نرمال.
 *  نکتهٔ مهم: منبع برای «some clouds» (نیمه‌ابری) آیکون daypartcloud و برای
 *  «cloudy» (ابری) آیکون daycloud می‌دهد — قبلاً هر دو به «cloudy» می‌افتادند؛
 *  پس شاخهٔ partcloud باید قبل از شاخهٔ cloud چک شود. */
function condFromIconFile(src: string): { cond: string; isNight: boolean } {
  const m = /([a-z]+)[-_][0-9a-f]{6,}\.svg/i.exec(src) ?? /([a-z]+)\.svg/i.exec(src);
  const raw = (m?.[1] ?? "").toLowerCase();
  const isNight = raw.startsWith("night");
  const stem = raw.replace(/^(day|night)/, "");
  let cond = "cloudy";
  if (stem.includes("thunder")) cond = "thunder";
  else if (stem.includes("heavyrain")) cond = "heavy-rain";
  else if (stem.includes("heavysnow")) cond = "heavy-snow";
  else if (stem.includes("snowshowers")) cond = "snow-showers";
  else if (stem.includes("sleetshowers")) cond = "sleet-showers";
  else if (stem.includes("snow")) cond = "snow";
  else if (stem.includes("sleet")) cond = "sleet";
  else if (stem.includes("rainshowers") || stem.includes("showers")) cond = "rain-showers";
  else if (stem.includes("drizzle")) cond = "drizzle";
  else if (stem.includes("rain")) cond = "rain";
  else if (stem.includes("fog") || stem.includes("mist") || stem.includes("haze")) cond = "fog";
  else if (stem.includes("overcast")) cond = "overcast";
  else if (stem.includes("partcloud") || stem.includes("partlycloudy") || stem.includes("partly")) cond = "partly-cloudy";
  else if (stem.includes("cloudy") || stem.includes("cloud")) cond = "cloudy";
  else if (stem.includes("sunny") || stem.includes("clear") || stem.includes("fair")) cond = "clear";
  return { cond, isNight };
}

/* ── ابزارهای پارس ── */

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&deg;/g, "°")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

/** سلول‌های td یک ردیف به ترتیب — th (سلول برچسب/سوییچ واحد) نادیده گرفته می‌شود. */
function rowCells(rowHtml: string): string[] {
  const out: string[] = [];
  const re = /<td\b([^>]*)>([\s\S]*?)<\/td>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rowHtml))) out.push(m[2]);
  return out;
}

function numberFromCell(cellHtml: string): number | null {
  const t = stripTags(cellHtml).replace(/\u2212/g, "-").replace(/[−–—]/g, (c) => (c === "−" ? "-" : ""));
  const m = /-?\d+(?:\.\d+)?/.exec(t);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

/** «H:MM» ۱۲ساعتهٔ منبع → «HH:MM» ۲۴ساعتهٔ نمایش — خواستهٔ کاربر:
 *  منبع غروب را مثل «5:07» (عصر) می‌دهد؛ ۱۲ ساعت به عدد ساعت اضافه می‌شود («17:07»).
 *  اگر منبع خودش ۲۴ساعته داده باشد (ساعت ≥ ۱۳) دست‌نخورده می‌ماند؛ ورودی نامعتبر = null. */
function to24h(raw: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  let h = Number(m[1]);
  if (h < 12) h += 12;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/* ── پارسر اصلی (خالص — برای تست آفلاین هم استفاده می‌شود) ── */

/** فهرست «Forecast Elevations» سایدبار — نزولی (قله اول، Base آخر) + پیشوند
 *  اختصاصی منبع: «Mountain Peak» برای قله و «Base» برای پایه. */
function sidebarElevations(html: string): { elevation: number; prefix: string }[] {
  const out: { elevation: number; prefix: string }[] = [];
  for (const m of html.matchAll(
    /<li class="forecast-table-elevation__item"><a[^>]*data-elevation-level="(\d+)"[^>]*>([\s\S]*?)<\/a><\/li>/g
  )) {
    const elevation = Number(m[1]);
    if (!Number.isFinite(elevation)) continue;
    const pre = /data-elevation-prefix="([^"]*)"/.exec(m[2]);
    out.push({ elevation, prefix: pre?.[1] ?? "" });
  }
  return out;
}

/** خوشه‌های دمای گراف دما (freezing-graph) — هر خوشه = یک خط هم‌ارزی (یک سطح
 *  ارتفاع)، مرتب از بالاترین خط (قله) به پایین‌ترین (Base)؛ داخل هر خوشه
 *  مرتب بر اساس x = تراز ستون‌های جدول (AM/PM/night × روزها). */
function graphLevelClusters(graphRowHtml: string): number[][] {
  const boxes: { x: number; y: number; v: number }[] = [];
  for (const m of graphRowHtml.matchAll(/<g[^>]*class="group-cell[^"]*temp-value[^"]*"[^>]*>/g)) {
    const tag = m[0];
    const dv = /data-value="(-?[\d.]+)"/.exec(tag);
    const tr = /transform="translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)"/.exec(tag);
    if (!dv || !tr) continue;
    const v = Number(dv[1]);
    if (!Number.isFinite(v)) continue;
    boxes.push({ x: Number(tr[1]), y: Number(tr[2]), v });
  }
  if (boxes.length === 0) return [];
  const byY = new Map<number, { x: number; v: number }[]>();
  for (const b of boxes) {
    const key = Math.round(b.y * 100) / 100;
    const arr = byY.get(key);
    if (arr) arr.push({ x: b.x, v: b.v });
    else byY.set(key, [{ x: b.x, v: b.v }]);
  }
  return [...byY.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, arr]) => arr.sort((p, q) => p.x - q.x).map((o) => o.v));
}

export function parseForecastHtml(html: string, sourceUrl: string): MfForecast | { error: string } {
  const now = new Date(); // لنگر مشترک برای fetchedAt و تاریخ‌یابی روزها
  // همهٔ جدول‌های محتوایی (برخی صفحات دو جدول دارند) — به‌ترتیب ادغام می‌شوند
  const tables = html.match(/<table class="forecast-table__table forecast-table__table--content[^"]*"[^>]*>[\s\S]*?<\/table>/g);
  if (!tables || tables.length === 0) return { error: "جدول پیش‌بینی در صفحهٔ منبع پیدا نشد." };

  const days: MfDay[] = [];

  for (const table of tables) {
    // ۱) ردیف روزها — سلول‌های «forecast-table-days__cell» با متن «Thu 29»
    const daysRow = /<tr class="forecast-table__row" data-row="days">([\s\S]*?)<\/tr>/.exec(table);
    // ۲) ردیف بازه‌ها — AM|PM|night
    const timeRow = /<tr class="forecast-table__row" data-row="time">([\s\S]*?)<\/tr>/.exec(table);
    if (!daysRow || !timeRow) continue;

    const dayCells = [...daysRow[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)]
      .filter((c) => /forecast-table-days__cell/.test(c[1]));
    const periodCells = [...timeRow[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)];
    if (dayCells.length === 0 || periodCells.length === 0) continue;

    const colSpans: number[] = dayCells.map((c) => {
      const cs = /\bcolspan="(\d+)"/.exec(c[1]);
      return cs ? Math.max(1, Number(cs[1])) : 1;
    });
    const total = colSpans.reduce((a, b) => a + b, 0);
    if (total !== periodCells.length) {
      // ناهماهنگی ساختار — بسط امن: هر روز به‌اندازهٔ colspan سلول می‌گیرد، کمبود تهی می‌ماند
      while (periodCells.length < total) periodCells.push(["", ""] as unknown as RegExpExecArray);
    }

    // ۳) ردیف‌های داده بر اساس data-row
    const tableStart = days.length; // برای بازسازی روزِ بی‌متنِ همین جدول
    const rowData = (name: string): string[] => {
      const row = new RegExp(`<tr class="forecast-table__row" data-row="${name}">([\\s\\S]*?)</tr>`).exec(table);
      if (!row) return [];
      return rowCells(row[1]);
    };
    const weatherCells = rowData("weather");
    // ردیف عبارت‌ها («some clouds» / «cloudy» / …) — ملاک نهایی تفکیک
    // نیمه‌ابری از ابری؛ از همان جدولِ همین یک فچ خوانده می‌شود.
    const phraseCells = rowData("phrases");
    const windCells = rowData("wind");
    const rainCells = rowData("rain");
    const tMaxCells = rowData("temperature-max");
    const tMinCells = rowData("temperature-min");
    const chillCells = rowData("temperature-chill");
    // ارتفاع‌ها — فقط در جدول قله معنادارند؛ پارس با همان ترازِ ستونی بقیهٔ سطرها
    const freezingCells = rowData("freezing-level");
    const cloudCells = rowData("cloud-base");
    // طلوع/غروب — مقدار فقط در ستون صبح (طلوع) و ظهر (غروب) هر روز دارد
    const sunriseCells = rowData("sunrise");
    const sunsetCells = rowData("sunset");

    let cursor = 0;
    dayCells.forEach((dc, di) => {
      const inner = dc[2];
      const text = stripTags(inner);
      const numMatch = /(\d+)\s*$/.exec(text);
      const nameEn = text.replace(/\s*\d+\s*$/, "").trim();
      const span = colSpans[di];
      const periods: MfPeriod[] = [];

      for (let k = 0; k < span; k++) {
        const idx = cursor + k;
        const pc = periodCells[idx];
        // سلول‌های پرشدهٔ امنِ «کمبود تهی» فاقد گروه [2] هستند — نباید کرش کند
        const periodEn = pc ? stripTags(pc[2] ?? "") : "";
        const period = (["AM", "PM", "night"].includes(periodEn) ? periodEn : "AM") as MfPeriod["period"];

        // وضعیت — آیکون img در سلول وضعیت
        let cond = "cloudy";
        let isNight = period === "night";
        const wCell = weatherCells[idx] ?? "";
        const img = /<img[^>]*class="weather-icon"[^>]*src="([^"]+)"/.exec(wCell)
          ?? /<img[^>]*src="([^"]+)"[^>]*class="weather-icon"/.exec(wCell);
        if (img) {
          const parsed = condFromIconFile(img[1]);
          cond = parsed.cond;
          isNight = parsed.isNight;
        }
        // ملاک نهایی عبارت متن منبع است — «some clouds» همیشه نیمه‌ابری است
        // حتی اگر آیکون در دسترس/قابل‌خواندن نباشد؛ «cloudy» واقعی هم ابری می‌ماند.
        const phrase = stripTags(phraseCells[idx] ?? "").toLowerCase();
        if (/some\s+cloud/.test(phrase)) cond = "partly-cloudy";
        else if (/^cloudy$/.test(phrase)) cond = "cloudy";

        // باد
        let windSpeed: number | null = null;
        let windDir = "";
        let windDeg: number | null = null;
        const wdCell = windCells[idx] ?? "";
        const wd = /<div class="wind-icon"[^>]*data-speed="(-?[\d.]+)"[\s\S]*?<\/div>/.exec(wdCell);
        if (wd) {
          const sp = Number(wd[1]);
          if (Number.isFinite(sp)) windSpeed = sp;
        }
        const rot = /wind-icon__arrow" transform="rotate\((-?[\d.]+)\)/.exec(wdCell);
        if (rot) {
          const deg = Number(rot[1]);
          if (Number.isFinite(deg)) windDeg = deg;
        }
        const tip = /wind-icon__tooltip">\s*([A-Za-z]+)\s*</.exec(wdCell);
        if (tip) windDir = tip[1].toUpperCase();

        // بارش و دماها
        const rainMm = numberFromCell(rainCells[idx] ?? "");
        const tMax = numberFromCell(tMaxCells[idx] ?? "");
        const tMin = numberFromCell(tMinCells[idx] ?? "");
        const chill = numberFromCell(chillCells[idx] ?? "");

        // طلوع/غروب — سلول خالی یا «—» یعنی این بازه مقدار ندارد
        // غروب: منبع ۱۲ساعته می‌دهد («5:07») → ۲۴ساعته («17:07») در ستون ظهر
        const srRaw = stripTags(sunriseCells[idx] ?? "");
        const ssRaw = stripTags(sunsetCells[idx] ?? "");
        const sunrise = /^\d{1,2}:\d{2}$/.test(srRaw) ? srRaw : null;
        const sunset = to24h(ssRaw);

        periods.push({
          period,
          periodFa: MF_PERIOD_FA[period] ?? period,
          cond,
          condFa: MF_CONDITION_FA[cond] ?? "ابری",
          isNight,
          windSpeed,
          windDir,
          windDirFa: MF_WIND_DIR_FA[windDir] ?? "",
          windDeg,
          rainMm,
          tMax,
          tMin,
          chill,
          freezingLevel: numberFromCell(freezingCells[idx] ?? ""),
          cloudBase: numberFromCell(cloudCells[idx] ?? ""),
          sunrise,
          sunset,
        });
      }
      cursor += span;

      days.push({
        label: mfDayNameFa(nameEn),
        labelEn: nameEn,
        dateNum: numMatch ? Number(numMatch[1]) : null,
        dateIso: resolveDayIso(nameEn, numMatch ? Number(numMatch[1]) : null, now),
        periods,
      });
    });

    // ── روزِ بی‌متن منبع — بازسازی نام و تاریخ از همسایه‌ها ──
    // وقتی برای روزِ اول (امروز) فقط بازهٔ «شب» مانده باشد، سلولِ آن روز در
    // منبع دیگر متن ندارد («Sat 31» حذف شده) و فقط آیکون expand دارد → پارسر
    // نام خالی می‌گیرد و عنوان ستون «—» می‌شود (گزارش کاربر). روزهای جدول
    // متوالی‌اند؛ پس نام و تاریخ از روزِ بعد (یا قبل) بازسازی می‌شود.
    for (let i = days.length - 1; i >= tableStart; i--) {
      const d = days[i];
      if (d.labelEn) continue;
      const next = i + 1 < days.length ? days[i + 1] : null;
      const prev = i - 1 >= tableStart ? days[i - 1] : null;
      const weekdayOf = (en: string | null): number | null => {
        if (!en) return null;
        return WEEKDAY_INDEX[en.trim().toLowerCase().slice(0, 3)] ?? null;
      };
      // نام روز — اولویت با روزِ بعد (حالت رایج: اولین سلولِ جدول بی‌متن است)،
      // در نبود آن از روزِ قبل جلو می‌رویم. حلقه از انتها شروع می‌شود تا اگر
      // همسایهٔ بعدی هم بی‌متن بود، پیش از رسیدن به آن بازسازی شده باشد.
      const wiNext = weekdayOf(next?.labelEn ?? null);
      const wiPrev = weekdayOf(prev?.labelEn ?? null);
      if (wiNext !== null) d.labelEn = WEEKDAY_EN[(wiNext + 6) % 7];
      else if (wiPrev !== null) d.labelEn = WEEKDAY_EN[(wiPrev + 1) % 7];
      if (d.labelEn) d.label = mfDayNameFa(d.labelEn);
      // تاریخ — از dateIso همسایه ± ۱ روز؛ dateNum هم از همان ISO
      if (next?.dateIso) d.dateIso = isoShift(next.dateIso, -1);
      else if (prev?.dateIso) d.dateIso = isoShift(prev.dateIso, 1);
      if (d.dateIso) d.dateNum = Number(d.dateIso.slice(8, 10));
    }
  }

  // ── خلاصه‌های وضعیت هوا (ردیف summary همین صفحه — بدون درخواست اضافه) ──
  // منبع بازهٔ روزهای خلاصه را پویا عوض می‌کند («Days 1–3»، «Days 1–4»، …) —
  // پس بلوک‌ها به ترتیبِ ظاهر گرفته می‌شوند: اولی = خلاصهٔ کوتاه، دومی = بلند
  const summaries: MfSummaries = { short: null, shortTitle: null, shortFa: null, long: null, longTitle: null, longFa: null };
  for (const m of html.matchAll(
    /<h3 class="forecast-table__summary-title">([\s\S]*?)<\/h3>\s*<p class="forecast-table__summary">([\s\S]*?)<\/p>/g
  )) {
    const title = stripTags(m[1]);
    const text = stripTags(m[2]);
    if (!text) continue;
    if (summaries.short === null) {
      summaries.short = text;
      summaries.shortTitle = title || null;
    } else if (summaries.long === null) {
      summaries.long = text;
      summaries.longTitle = title || null;
    }
  }

  // ── دمای ارتفاع‌های میانی از گراف دما (خودِ قله و خودِ Base حذف) ──
  const levels: MfLevelTemp[] = [];
  const graphRow = /<tr class="forecast-table__row" data-row="freezing-graph">([\s\S]*?)<\/tr>/.exec(html);
  const side = sidebarElevations(html);
  if (graphRow && side.length >= 3) {
    const clusters = graphLevelClusters(graphRow[1]);
    // هم‌ترازی سخت: تعداد خطوط گراف باید با تعداد ارتفاع‌های سایدبار یکی باشد
    if (clusters.length === side.length) {
      const keys: string[] = [];
      for (const d of days) for (const p of d.periods) keys.push(`${d.dateIso ?? d.labelEn}~${p.period}`);
      for (let i = 1; i < clusters.length - 1; i++) {
        const temps: Record<string, number | null> = {};
        clusters[i].forEach((v, bi) => {
          if (bi < keys.length) temps[keys[bi]] = v;
        });
        levels.push({ elevation: side[i].elevation, temps });
      }
    }
  }

  // نام قله از صفحه — پاکسازی پسوندها و توضیحات پرانتزی
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(html);
  let peak = h1 ? stripTags(h1[1]) : title ? stripTags(title[1]) : "";
  peak = peak
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+weather\s+forecast\s*$/i, "")
    .replace(/\s+mountain\s+information\s*$/i, "")
    .trim();

  // ارتفاع جدول — از خود لینک
  const elevMatch = /\/forecasts\/(\d+)/.exec(sourceUrl);
  const elevation = elevMatch ? Number(elevMatch[1]) : null;

  return {
    peak,
    elevation,
    days,
    levels,
    summaries,
    fetchedAt: now.toISOString(),
    sourceUrl,
  };
}

/* ── کش + کرال on-demand ── */

/** پیش‌فرض بازهٔ کش (انتخاب کاربر: ۶ ساعت) — سقف/کف امن ۱ تا ۱۶۸ ساعت. */
export const DEFAULT_CACHE_HOURS = 6;
const MIN_CACHE_HOURS = 1;
const MAX_CACHE_HOURS = 168;

/* ── آیین کار با منبع — سقف‌های سخت ── */

/** حداکثر فچ هم‌زمان به سمت منبع — منبع هرگز بیش از این هم‌زمانی نمی‌بیند. */
const MAX_CONCURRENT_FETCHES = 2;
/** بودجهٔ کرال — حداکثر کرال تازه در هر پنجرهٔ یک‌دقیقه‌ای. */
const MAX_CRAWLS_PER_WINDOW = 20;
const BUDGET_WINDOW_MS = 60_000;
/** خطای نرم «صف پر است» ۳۰ ثانیه کش منفی می‌شود — نه هنگ، نه فشار مجدد. */
const NEG_TTL_BUDGET_MS = 30_000;
/** مهلت انتظار در صف فچ — پس از آن خطای نرم به‌جای معطل نگه‌داشتن عضو. */
const SLOT_WAIT_TIMEOUT_MS = 10_000;
const FETCH_TIMEOUT_MS = 15_000;

/* ── کش منفی هوشمند به تفکیک کلاس خطا ── */

const NEG_TTL_MS = 10 * 60 * 1000; // 5xx / پارس / سایر
const NEG_TTL_403_MS = 60 * 60 * 1000; // 403 — یک ساعت
const NEG_TTL_429_MIN_MS = 60_000; // 429 — کف ۱ دقیقه
const NEG_TTL_429_MAX_MS = 6 * 60 * 60 * 1000; // 429 — سقف ۶ ساعت (طبق Retry-After)
/** خطای شبکه — کوتاه: با «آخرین دادهٔ خوب» سرو می‌شود، پس نباید زیاد بماند. */
const NEG_TTL_NET_MS = 60_000;
/** تعداد تلاش مجدد روی خطای شبکهٔ گذرا (اتصال/تایم‌اوت) — بدون اثر روی خطای HTTP. */
const FETCH_RETRY_COUNT = 1;
/** فاصلهٔ کوتاه بین دو تلاش. */
const FETCH_RETRY_DELAY_MS = 1200;

/* ── خطاهای تایپ‌دار برای دسته‌بندی کش منفی ── */

class MfHttpError extends Error {
  constructor(
    public status: number,
    public retryAfterMs: number | null = null
  ) {
    super(`منبع پاسخ ${status} داد.`);
  }
}

class MfNetError extends Error {}
class MfCapacityError extends Error {}
class MfParseError extends Error {}

/** Retry-After (ثانیه یا تاریخ HTTP) → میلی‌ثانیه؛ نامعتبر/غایب = null. */
function parseRetryAfter(h: string | null): number | null {
  if (!h) return null;
  const s = h.trim();
  if (/^\d+$/.test(s)) return Number(s) * 1000;
  const t = Date.parse(s);
  return Number.isFinite(t) ? Math.max(0, t - Date.now()) : null;
}

/** نمایش کوتاه TTL برای لاگ — 30s / 10m / 1h / 6h. */
function fmtTtl(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m`;
  return `${Math.round((ms / 3_600_000) * 10) / 10}h`;
}

/** ساعت کش معتبر — خروجی نامعتبر/خارج از بازه به پیش‌فرض برمی‌گردد. */
export function clampCacheHours(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < MIN_CACHE_HOURS || n > MAX_CACHE_HOURS) return DEFAULT_CACHE_HOURS;
  return n;
}

interface CacheEntry {
  at: number;
  ok: boolean;
  data?: MfForecast;
  error?: string;
  /** TTL اختصاصی این ورودی منفی (بر اساس کلاس خطا) */
  ttlMs?: number;
}

/* ── وضعیت مشترک روی globalThis (رفع باگ پاک‌کردن کش) ──
 * در Next.js هر بستر اجرا (instrumentation برای کرول خودکار و چانک‌های
 * مسیرهای API) «نسخهٔ خودش» از این ماژول را می‌سازد. تا وقتی کش/بودجه/صف در
 * سطح ماژول بمانند، دکمهٔ «پاک‌کردن کش» پنل فقط کشِ نمونهٔ مسیرها را خالی
 * می‌کند و کرول خودکار همچنان کشِ گرمِ نمونهٔ خودش را می‌بیند — یعنی بعد از
 * پاک‌کردن کش، لاگ همه‌چیز را «از کش» نشان می‌داد در حالی که مسیر نمایش
 * واقعاً کرول می‌کرد (باگ گزارش‌شده). با نگهداری وضعیت روی globalThis همهٔ
 * نمونه‌ها یک کش/بودجه/صف/شمارندهٔ مشترک دارند و سقف ۲۰ کرال در دقیقه هم
 * به‌طور سراسری اعمال می‌شود (همان الگوی singleton پرایسما). */
interface MfSharedState {
  cache: Map<string, CacheEntry>;
  inflight: Map<string, Promise<MfScrapeResult>>;
  activeFetches: number;
  slotWaiters: Array<() => void>;
  budgetWindowStart: number;
  budgetUsed: number;
  budgetMax: number;
  budgetWindowMs: number;
  fetchTimeoutMs: number;
  stats: {
    crawls: number;
    fetches: number;
    hits: number;
    merged: number;
    budgetRej: number;
    errors: Record<MfErrorClass, number>;
  };
}

const __mfGlobal = globalThis as typeof globalThis & { __alpMfShared?: MfSharedState };
const SH: MfSharedState = (__mfGlobal.__alpMfShared ??= {
  cache: new Map(),
  inflight: new Map(),
  activeFetches: 0,
  slotWaiters: [],
  budgetWindowStart: 0,
  budgetUsed: 0,
  budgetMax: MAX_CRAWLS_PER_WINDOW,
  budgetWindowMs: BUDGET_WINDOW_MS,
  fetchTimeoutMs: FETCH_TIMEOUT_MS,
  stats: { crawls: 0, fetches: 0, hits: 0, merged: 0, budgetRej: 0, errors: { "403": 0, "429": 0, "5xx": 0, other: 0, net: 0, parse: 0 } },
});

// نام‌های آشنای قبلی — اشاره‌گر به همان اشیای مشترک (نه کپی)
const cache = SH.cache;
const inflight = SH.inflight;
const stats = SH.stats;

async function acquireSlot(): Promise<void> {
  if (SH.activeFetches < MAX_CONCURRENT_FETCHES) {
    SH.activeFetches++;
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      const i = SH.slotWaiters.indexOf(wake);
      if (i >= 0) SH.slotWaiters.splice(i, 1);
      reject(new MfCapacityError());
    }, SLOT_WAIT_TIMEOUT_MS);
    const wake = () => {
      clearTimeout(timer);
      SH.activeFetches++;
      resolve();
    };
    SH.slotWaiters.push(wake);
  });
}

function releaseSlot(): void {
  SH.activeFetches--;
  SH.slotWaiters.shift()?.();
}

/** گرفتن سهمیهٔ کرال — false یعنی «صف پر است» و باید خطای نرم ۳۰ ثانیه‌ای داد. */
function acquireCrawlBudget(): boolean {
  const now = Date.now();
  if (now - SH.budgetWindowStart >= SH.budgetWindowMs) {
    SH.budgetWindowStart = now;
    SH.budgetUsed = 0;
  }
  if (SH.budgetUsed >= SH.budgetMax) return false;
  SH.budgetUsed++;
  return true;
}

/* ── پایش سبک درون‌حافظه‌ای (تصمیم P1) ──
 * شمارنده‌ها فقط با getForecastStats() خوانده می‌شوند و پس از هر Deploy از
 * صفر شروع می‌شوند تا سهم همان استقرار دقیق اندازه‌گیری شود. یک خط لاگ
 * «[mf-forecast]» به ازای هر کرال — حجم ناچیز، بدون هیچ نوشتنی در دیتابیس. */

export type MfErrorClass = "403" | "429" | "5xx" | "other" | "net" | "parse";


export interface MfForecastStats {
  crawls: number;
  fetches: number;
  hits: number;
  merged: number;
  budgetRej: number;
  errors: Record<MfErrorClass, number>;
  /** کرال‌های هم‌زمان در جریان */
  inflight: number;
  /** فچ‌های فعال در این لحظه (سقف = MAX_CONCURRENT_FETCHES) */
  activeFetches: number;
  /** عمر نمونه بر حسب دقیقه — پس از هر Deploy از صفر */
  upMinutes: number;
}

export function getForecastStats(): MfForecastStats {
  return {
    crawls: stats.crawls,
    fetches: stats.fetches,
    hits: stats.hits,
    merged: stats.merged,
    budgetRej: stats.budgetRej,
    errors: { ...stats.errors },
    inflight: inflight.size,
    activeFetches: SH.activeFetches,
    upMinutes: Math.floor(process.uptime() / 60),
  };
}

function upMin(): number {
  return Math.floor(process.uptime() / 60);
}

/** نگاهِ فقط‌خواندنی به متادیتای کش — موتور هشدار (weather-alert) با آن
 *  می‌فهمد دادهٔ کشِ یک قله از آخرین بررسیش تازه‌تر شده یا نه؛ هیچ فچی
 *  انجام نمی‌شود و قواعد کرال لمس نمی‌شوند. */
export function peekForecastCache(url: string): { at: number; ok: boolean } | null {
  const hit = cache.get(url.trim());
  return hit ? { at: hit.at, ok: hit.ok } : null;
}

/** پاک‌کردن دستی همهٔ کش‌های کرولر — دکمهٔ پنل (تنظیمات ← هواشناسی ← نمایش
 *  آب و هوا). کش روی globalThis نگهداری می‌شود تا کرول خودکار
 *  (instrumentation) و مسیرهای نمایش (API routes) واقعاً یک کش واحد را
 *  ببینند — پس این پاک‌کردن برای همهٔ آن‌ها یکسان اعمال می‌شود. درخواست‌های
 *  در جریان دست نمی‌خورند؛ فراخوانِ بعدیِ هر قله با کرول تازه پاسخ می‌گیرد.
 *  شمار ورودی‌های پاک‌شده را برمی‌گرداند. */
export function clearForecastCaches(): number {
  const n = cache.size;
  cache.clear();
  // کش منفی هم بخشی از همان Map است — با clear بالا پاک شده؛ نوبت‌دهی/بودجه
  // دست نمی‌خورند تا فچ‌های در جریان سالم بمانند.
  console.log(`[mf-forecast] manual cache clear — ${n} entries dropped (shared store)`);
  return n;
}

function errorsLine(): string {
  const e = stats.errors;
  return `errors={403:${e["403"]},429:${e["429"]},5xx:${e["5xx"]},other:${e.other},net:${e.net},parse:${e.parse}}`;
}

function logCrawlOk(url: string): void {
  console.log(
    `[mf-forecast] ok ${url} | crawls=${stats.crawls} fetches=${stats.fetches} hits=${stats.hits} merged=${stats.merged} ${errorsLine()} budgetRej=${stats.budgetRej} up=${upMin()}m`
  );
}

function logCrawlErr(cls: string, url: string, durMs: number, negTtlMs: number, detail?: string): void {
  console.log(
    `[mf-forecast] err ${cls} ${url} | dur=${durMs}ms neg=${fmtTtl(negTtlMs)} ${errorsLine()} budgetRej=${stats.budgetRej} up=${upMin()}m${
      detail ? ` cause=${detail}` : ""
    }`
  );
}

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en;q=0.9",
};

async function fetchHtml(url: string): Promise<string> {
  // خطای شبکهٔ گذرا (اتصالِ قطع‌شده، تایم‌اوت) گاهی یک قله را کاملاً از
  // باکس حذف می‌کرد. یک تلاش مجدد با فاصلهٔ کوتاه، بیشترِ این نوسان‌ها را
  // می‌گیرد. خطای HTTP (۴۰۳/۴۲۹/۵xx) تلاش مجدد نمی‌شود — بی‌فایده است.
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= FETCH_RETRY_COUNT; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, FETCH_RETRY_DELAY_MS));
    // هر فچ خروجی از صف ۲تایی می‌گذرد — انتظار بیش از حد مهلت = خطای نرم ظرفیت
    await acquireSlot();
    try {
      stats.fetches++;
      const res = await fetch(url, {
        headers: BROWSER_HEADERS,
        redirect: "follow",
        signal: AbortSignal.timeout(SH.fetchTimeoutMs),
        cache: "no-store",
      });
      if (!res.ok) {
        throw new MfHttpError(res.status, parseRetryAfter(res.headers.get("retry-after")));
      }
      return res.text();
    } catch (e) {
      if (e instanceof MfHttpError) throw e; // تلاش مجدد بی‌فایده است
      lastErr = e;
    } finally {
      releaseSlot();
    }
  }
  throw new MfNetError(lastErr instanceof Error ? lastErr.message : "network");
}

/** لینک ارتفاعِ قله (بالاترین ارتفاع موجود در صفحه) — انتخاب کاربر: «همیشه ارتفاع قله». */
function summitUrlFrom(html: string, currentUrl: string): string {
  const elevs = new Map<number, string>();
  const base = "https://www.mountain-forecast.com";
  for (const m of html.matchAll(/href="(\/peaks\/[^"']*?\/forecasts\/(\d+)[^"']*)"/g)) {
    const elev = Number(m[2]);
    if (Number.isFinite(elev) && !elevs.has(elev)) elevs.set(elev, base + m[1]);
  }
  const currentElev = /\/forecasts\/(\d+)/.exec(currentUrl);
  const currentNum = currentElev ? Number(currentElev[1]) : null;
  let maxElev: number | null = null;
  let maxUrl = "";
  for (const [e, u] of elevs) {
    if (maxElev === null || e > maxElev) {
      maxElev = e;
      maxUrl = u;
    }
  }
  if (maxElev !== null && maxUrl && maxElev !== currentNum) return maxUrl;
  return currentUrl;
}

/* ── ترجمهٔ خلاصه‌ها — با Lara Translate (تنظیمات سایت ← هواشناسی) ──
 * خواستهٔ کاربر: مکانیسم قبلی (MyMemory) کامل حذف شد؛ ترجمه‌گر از پنل انتخاب
 * می‌شود (فعلاً فقط «laratranslate») و مدارک ID/Secret همان‌جا تنظیم است.
 * شکست ترجمه هرگز کرال را نمی‌شکند؛ متن انگلیسی می‌ماند.
 * در تست‌های آفلاین با MF_DISABLE_TRANSLATE=1 کل مسیر غیرفعال می‌شود. */

/** مدارشکن ترجمه — خطای پایدار (مثل مدارک غلط یا اتمام سهمیهٔ Lara) را
 *  ۳۰ دقیقه قطع می‌کند تا هر کرال هزینهٔ یک فراخوانی شکست‌خورده را نپردازد. */
const TRANSLATE_BREAKER_TRIP_AFTER = 3;
const TRANSLATE_BREAKER_COOLDOWN_MS = 30 * 60 * 1000;
let translateFailStreak = 0;
let translateDisabledUntil = 0;

function translateAvailable(): boolean {
  return Date.now() >= translateDisabledUntil;
}

function noteTranslateSuccess(): void {
  translateFailStreak = 0;
}

function noteTranslateFailure(): void {
  translateFailStreak++;
  if (translateFailStreak >= TRANSLATE_BREAKER_TRIP_AFTER) {
    translateDisabledUntil = Date.now() + TRANSLATE_BREAKER_COOLDOWN_MS;
    translateFailStreak = 0;
    console.log("[mf-forecast] translate disabled for 30m after repeated failures");
  }
}

/** ان→فارسی با ترجمه‌گر تنظیمات (Lara لودبالانسر) — مدارشکن باز = null (انگلیسی می‌ماند).
 *  یک تلاشِ تکرار برای خطاهای گذرا (تایم‌اوت/شبکه)؛ خطاهای پیکربندی/مدارک/سهمیه
 *  دائمی‌اند و همان‌جا برمی‌گردند.
 *  حالت «google» (خواستهٔ کاربر): ترجمه اصلاً سمت سرور انجام نمی‌شود —
 *  خلاصهٔ انگلیسی می‌ماند و مرورگرِ بازدیدکننده بدون دکمه و بدون API خودکار ترجمه می‌کند.
 *  علت شکست با پیشوند [mf-forecast] لاگ می‌شود تا ردیابی آسان باشد. */
let googleModeLogged = false;
async function translateEnToFa(text: string): Promise<string | null> {
  const trimmed = text.slice(0, 2000);
  if (!translateAvailable()) return null;
  if ((await weatherTranslateMode()) === "google") {
    if (!googleModeLogged) {
      googleModeLogged = true;
      console.log("[mf-forecast] google translate selected — server-side translation skipped (auto-translate in visitor's browser)");
    }
    return null;
  }
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    try {
      const r = await weatherTranslateEnToFa(trimmed, 15_000);
      if (r.ok && r.text) {
        noteTranslateSuccess();
        return r.text;
      }
      lastError = r.error ?? "unknown";
      // خطای پیکربندی/مدارک/سهمیه — تکرار بی‌فایده است
      if (/پیکربندی|مدارک|سهمیه/.test(lastError)) break;
    } catch {
      lastError = "network/timeout";
    }
  }
  noteTranslateFailure();
  console.log(`[mf-forecast] translate failed: ${lastError}`);
  return null;
}

/** ترمیم ترجمهٔ جاافتادهٔ خلاصه‌ها در پاسخ‌های کش‌شده — اگر کرالِ قبلی با
 *  ترجمهٔ شکسته انجام شده بود (مثلاً مدارک/سهمیهٔ سرویس ترجمه مشکل داشت)،
 *  همین‌جا و بدون هیچ درخواستی به منبع، فقط متن از سرویس ترجمه می‌رود و
 *  نتیجه در کش به‌روز می‌شود. ترتیبی (نه موازی) و هرگز پاسخ را نمی‌شکند. */
async function healMissingTranslations(d: MfForecast): Promise<MfForecast> {
  if (!translateAvailable() || process.env.MF_DISABLE_TRANSLATE === "1") return d;
  const s = d.summaries;
  if (!s) return d;
  const needShort = !!s.short && !s.shortFa;
  const needLong = !!s.long && !s.longFa;
  if (!needShort && !needLong) return d;
  console.log(`[mf-forecast] healing missing translation(s): ${[needShort && "short", needLong && "long"].filter(Boolean).join(", ")}`);
  try {
    if (needShort) s.shortFa = await translateEnToFa(s.short!);
    if (needLong) s.longFa = await translateEnToFa(s.long!);
  } catch {
    /* ترمیم اختیاری است — خلاصهٔ بدون ترجمه انگلیسی می‌ماند */
  }
  return d;
}

/**
 * بازبرچسب‌گذاریِ دادهٔ کش‌شده — برچسب‌های فارسی از روی دادهٔ خام دوباره ساخته
 * می‌شوند، نه از روی مقدارِ ذخیره‌شده در کش.
 *
 * چرا لازم است: کش کرولر ۴–۶ ساعت زنده می‌ماند و هر برچسب فارسی (نام روز،
 * صبح/ظهر/شب) همان لحظهٔ کرال ساخته و داخل کش منجمد می‌شود. اگر بعداً ثابتِ
 * برچسب در کد عوض شود — یا فایل به‌خاطر اینکدینگ خراب شود — دادهٔ کش‌شده تا
 * پایانِ عمرش برچسبِ کهنه (یا خراب) نشان می‌دهد. با این تابع، برچسب همیشه از
 * منبعِ واحد (`MF_DAY_FA` / `MF_PERIOD_FA` در ماژول مشترک) ساخته می‌شود.
 *
 * خالص و idempotent است: اگر چیزی عوض نشود همان شیء قبلی برگردانده می‌شود
 * (مقایسهٔ مرجعی در مسیر کش حفظ می‌شود).
 */
function relabelForecast(d: MfForecast): MfForecast {
  let changed = false;
  const days = d.days.map((day) => {
    let dayChanged = false;
    const periods = day.periods.map((p) => {
      const periodFa = MF_PERIOD_FA[p.period] ?? p.period;
      if (periodFa === p.periodFa) return p;
      dayChanged = true;
      return { ...p, periodFa };
    });
    const label = mfDayNameFa(day.labelEn);
    if (label === day.label && !dayChanged) return day;
    changed = true;
    return { ...day, label, periods };
  });
  return changed ? { ...d, days } : d;
}

async function scrapeUncached(rawUrl: string, translate = true): Promise<MfScrapeResult> {
  const url = rawUrl.trim();
  try {
    let html = await fetchHtml(url);
    // ارتفاع قله — حداکثر یک fetch اضافه (خطایش نادیده: جدول همین صفحه استفاده می‌شود)
    const summit = summitUrlFrom(html, url);
    if (summit !== url) {
      try {
        html = await fetchHtml(summit);
      } catch {
        /* جدولِ همین صفحه استفاده می‌شود */
      }
    }
    const parsed = parseForecastHtml(html, summit === url ? url : summit);
    if ("error" in parsed) throw new MfParseError(parsed.error);
    // ترجمهٔ خلاصه‌ها — با ترجمه‌گر تنظیمات سایت (Lara لودبالانسر ۴ کلیدی؛ مدارک از
    // پنل: تنظیمات سایت ← هواشناسی). صفر درخواست به منبع اصلی.
    // حالت «google» همین‌جا داخل translateEnToFa رد می‌شود (ترجمهٔ خودکار مرورگر).
    // (در تست‌های آفلاین با MF_DISABLE_TRANSLATE=1 غیرفعال می‌شود)
    // عمداً «ترتیبی» — دو خلاصه پشت هم ترجمه می‌شوند تا نرخ سرویس محترم بماند.
    if (translate && process.env.MF_DISABLE_TRANSLATE !== "1") {
      // کرول خودکار (translate=false) از این مسیر رد می‌شود — ترجمه هنگام نمایش کاربر
      // با healMissingTranslations به‌صورت تنبل انجام می‌شود تا سهمیهٔ ترجمه‌گر هدر نرود.
      const s = parsed.summaries;
      if (s.short) s.shortFa = await translateEnToFa(s.short);
      if (s.long) s.longFa = await translateEnToFa(s.long);
    }
    return { ok: true, data: parsed };
  } catch (e) {
    if (e instanceof MfHttpError || e instanceof MfNetError || e instanceof MfParseError || e instanceof MfCapacityError) throw e;
    throw new MfNetError(e instanceof Error ? e.message : "network");
  }
}

/* ── دسته‌بندی خطا → پیام فارسی + TTL کش منفی ── */

interface FailureInfo {
  cls: MfErrorClass | "budget";
  message: string;
  negTtlMs: number;
  isBudget: boolean;
  /** جزئیات فنی خطا (کد سوکت و…) — فقط برای لاگ و پنل، نه برای کاربر. */
  detail?: string;
}

const QUEUE_FA = "صف کرال پیش‌بینی فعلاً پر است؛ چند دقیقه بعد دوباره تلاش کنید.";

function classifyFailure(e: unknown): FailureInfo {
  if (e instanceof MfCapacityError) {
    return { cls: "budget", message: QUEUE_FA, negTtlMs: NEG_TTL_BUDGET_MS, isBudget: true };
  }
  if (e instanceof MfHttpError) {
    if (e.status === 403) {
      return {
        cls: "403",
        message: "دسترسی به منبع mountain-forecast مسدود شده است (۴۰۳). بعداً تلاش کنید.",
        negTtlMs: NEG_TTL_403_MS,
        isBudget: false,
      };
    }
    if (e.status === 429) {
      // طبق Retry-After منبع — کف ۱ دقیقه، سقف ۶ ساعت
      const ttl = Math.min(NEG_TTL_429_MAX_MS, Math.max(NEG_TTL_429_MIN_MS, e.retryAfterMs ?? NEG_TTL_429_MIN_MS));
      return {
        cls: "429",
        message: "منبع mountain-forecast موقتاً محدود کرده است (۴۲۹). بعداً تلاش کنید.",
        negTtlMs: ttl,
        isBudget: false,
      };
    }
    if (e.status >= 500) {
      return {
        cls: "5xx",
        message: "منبع mountain-forecast خطای سرور داد. بعداً تلاش کنید.",
        negTtlMs: NEG_TTL_MS,
        isBudget: false,
      };
    }
    return { cls: "other", message: "دریافت پیش‌بینی از منبع ناموفق بود.", negTtlMs: NEG_TTL_MS, isBudget: false };
  }
  if (e instanceof MfParseError) {
    return { cls: "parse", message: e.message, negTtlMs: NEG_TTL_MS, isBudget: false };
  }
  return {
    cls: "net",
    message: "اتصال به منبع mountain-forecast برقرار نشد. بعداً تلاش کنید.",
    // کش منفیِ کوتاه: با «آخرین دادهٔ خوب» سرو می‌شود، پس نباید زیاد بماند
    negTtlMs: NEG_TTL_NET_MS,
    isBudget: false,
    detail: e instanceof Error ? e.message : String(e),
  };
}

export interface GetForecastOptions {
  /** ترجمهٔ خلاصه‌ها انجام شود؟ پیش‌فرض true (نمایش برای کاربر).
   *  کرول خودکار زمان‌بندی‌شده (weather-cron) با false صدا زده می‌شود تا
   *  سهمیهٔ ترجمه‌گر (Lara) فقط در نمایش واقعی مصرف شود — خواستهٔ کاربر:
   *  «فقط دیتا کرول بشه و ترجمه فقط در صورت نمایش باکس‌های خلاصه». */
  translate?: boolean;
}

export interface GetForecastResult {
  ok: boolean;
  data?: MfForecast;
  error?: string;
  cached: boolean;
  /** دادهٔ سرو‌شده کهنه است: تازه‌سازی شکست خورده و «آخرین دادهٔ خوب» سرو می‌شود.
   *  قله از باکس حذف نمی‌شود — ولی داده‌اش به‌روز نیست. */
  stale?: boolean;
  /** این فراخوان به کرالِ هم‌زمانِ در جریان ادغام شد — خودش فچی به منبع
   *  نبرد؛ داده تازه است اما ثبت لاگ باید با فراخوانِ اصلی (کرال‌کننده) باشد
   *  تا برای یک فچ، دو ردیف لاگ نوشته نشود. */
  merged?: boolean;
}

/**
 * دریافت پیش‌بینی — فقط از مسیر درخواست کاربرِ عضو صدا زده می‌شود.
 * کش مثبت با بازهٔ قابل‌تنظیم (پیش‌فرض ۶ ساعت، از پنل هر قله/برنامه) +
 * کش منفی هوشمند به تفکیک کلاس خطا + ادغام درخواست‌های هم‌زمان +
 * بودجهٔ ۲۰ کرال در دقیقه و سقف ۲ فچ هم‌زمان به سمت منبع.
 * ترجمهٔ خلاصه‌ها با ترجمه‌گر تنظیمات سایت (تب هواشناسی) انجام می‌شود — فعلاً Lara Translate.
 */
export async function getForecast(
  url: string,
  cacheHours: unknown = DEFAULT_CACHE_HOURS,
  opts: GetForecastOptions = {}
): Promise<GetForecastResult> {
  const translate = opts.translate !== false;
  const key = url.trim();
  // لینک نامعتبر — بدون هیچ فچ، بدون شمارش، خطای فوری
  if (!isValidMountainForecastUrl(key)) {
    return { ok: false, error: "لینک mountain-forecast نامعتبر است.", cached: false };
  }
  const ttl = clampCacheHours(cacheHours) * 60 * 60 * 1000;
  const hit = cache.get(key);
  const liveTtl = hit?.ok ? ttl : hit?.ttlMs ?? NEG_TTL_MS;
  if (hit && Date.now() - hit.at < liveTtl) {
    stats.hits++;
    // ترمیم ترجمهٔ جاافتاده در پاسخ‌های کش‌شده (مثلاً کرول قبلی خودکار بدون
    // ترجمه انجام شده باشد) — صفر درخواست به منبع، فقط سرویس ترجمه؛
    // فقط در مسیر «نمایش برای کاربر» (translate=true).
    if (hit.data) {
      // دادهٔ موجود سرو می‌شود — چه تازه باشد، چه «آخرین دادهٔ خوب» پس از یک
      // خطای تازه‌سازی. قله به‌خاطر یک تایم‌اوتِ گذرا از باکس حذف نمی‌شود.
      // برچسب‌های فارسی از دادهٔ خام بازساخته می‌شوند تا دادهٔ کهنهٔ کش
      // (با برچسبِ قدیمی یا خرابِ اینکدینگ) هرگز به کاربر نشان داده نشود.
      const relabeled = relabelForecast(hit.data);
      const healed = translate ? await healMissingTranslations(relabeled) : relabeled;
      // نوشتنِ دوباره فقط داده را عوض می‌کند — وضعیت/TTL ورودی دست‌نخورده می‌ماند
      // تا «کشِ منفیِ» خطای تازه‌سازی زمان‌بندیِ تلاشِ بعدی را نشکند.
      if (healed !== hit.data) cache.set(key, { ...hit, data: healed });
      return { ok: true, data: healed, cached: true, stale: !hit.ok };
    }
    return { ok: hit.ok, data: hit.data, error: hit.error, cached: true };
  }
  const running = inflight.get(key);
  if (running) {
    stats.merged++;
    const r = await running;
    return { ...r, cached: false, merged: true };
  }

  const startedAt = Date.now();
  const task = (async (): Promise<MfScrapeResult & { negTtlMs?: number }> => {
    // دروازهٔ ظرفیت — رد شدن یعنی خطای نرم «صف پر است» با کش منفی ۳۰ ثانیه‌ای
    if (!acquireCrawlBudget()) throw new MfCapacityError();
    stats.crawls++;
    return scrapeUncached(key, translate);
  })()
    .catch((e: unknown): MfScrapeResult & { negTtlMs?: number } => {
      const f = classifyFailure(e);
      if (f.isBudget) stats.budgetRej++;
      else stats.errors[f.cls as MfErrorClass]++;
      logCrawlErr(f.cls, key, Date.now() - startedAt, f.negTtlMs, f.detail);
      return { ok: false, error: f.message, negTtlMs: f.negTtlMs };
    })
    .then(async (r): Promise<MfScrapeResult & { negTtlMs?: number }> => {
      if (r.ok) {
        // دادهٔ کرول عیناً ذخیره می‌شود — چیدمانِ ستون‌ها (مثلاً حذفِ ستونِ «صبح»
        // امروز بعد از گذشت صبح) همانِ منبع است و چیزی تزریق یا بازسازی نمی‌شود.
        // فقط برچسب‌های فارسی از منبعِ واحد بازساخته می‌شوند (relabelForecast).
        cache.set(key, { at: Date.now(), ok: true, data: relabelForecast(r.data) });
        logCrawlOk(key);
      } else {
        // خطای تازه‌سازی نباید «آخرین دادهٔ خوب» را پاک کند. پیش از این، یک
        // تایم‌اوتِ گذرا کلِ دادهٔ کش‌شده را می‌انداخت و قله از باکسِ صفحهٔ
        // اصلی ناپدید می‌شد. حالا دادهٔ قبلی نگه داشته می‌شود و تا پایان
        // کشِ منفی سرو می‌شود (کهنه، ولی کامل) — قله هیچ‌وقت از صفحه حذف نمی‌شود.
        const prev = cache.get(key);
        cache.set(key, {
          at: Date.now(),
          ok: false,
          error: r.error,
          ttlMs: r.negTtlMs,
          data: prev?.data,
        });
      }
      // پاسخِ فوریِ همان کرول هم دادهٔ همان کرال را بدهد — نه فقط کش برای فراخوانِ بعدی
      return r.ok ? { ...r, data: relabelForecast(r.data) } : r;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, task);
  const r = await task;
  return { ...r, cached: false };
}

/** فقط برای تست‌ها — بازگرداندن همهٔ سقف‌ها/شمارنده‌ها به حالت اول (شبیه‌سازی Restart). */
export const __mfTestHooks = {
  reset(): void {
    SH.cache.clear();
    SH.inflight.clear();
    SH.stats.crawls = 0;
    SH.stats.fetches = 0;
    SH.stats.hits = 0;
    SH.stats.merged = 0;
    SH.stats.budgetRej = 0;
    (Object.keys(SH.stats.errors) as MfErrorClass[]).forEach((k) => (SH.stats.errors[k] = 0));
    SH.budgetMax = MAX_CRAWLS_PER_WINDOW;
    SH.budgetWindowMs = BUDGET_WINDOW_MS;
    SH.budgetWindowStart = 0;
    SH.budgetUsed = 0;
    SH.fetchTimeoutMs = FETCH_TIMEOUT_MS;
  },
  setFetchTimeoutMs(ms: number): void {
    SH.fetchTimeoutMs = ms;
  },
  /** فقط برای تست — عقب‌بردن زمانِ ورودی‌های کش تا همه کهنه شوند (اجبار کرال دوباره). */
  expireCache(): void {
    for (const [k, v] of cache) cache.set(k, { ...v, at: v.at - 10 * 60 * 60 * 1000 });
  },
  setBudget(maxPerMinute: number, windowMs: number): void {
    SH.budgetMax = maxPerMinute;
    SH.budgetWindowMs = windowMs;
    SH.budgetWindowStart = 0;
    SH.budgetUsed = 0;
  },
};

