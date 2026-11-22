/**
 * تایپ‌ها و ثابت‌های مشترک هواشناسی دقیق کوهستان — «بدون هیچ وابستگی سرور».
 *
 * چرا جدا است؟ کامپوننت‌های کلاینت (weather-panel، پنل قله‌ها/برنامه‌ها) به
 * این تایپ‌ها/جدول‌ها نیاز دارند اما نباید ماژول کرال (mountain-forecast.ts —
 * وابسته به SDK ترجمه و DB) وارد باندل مرورگر شود. هر چیزی که کلاینت لازم
 * دارد اینجاست؛ کرال/کش/ترجمه در «mountain-forecast.ts» سرور-تنها می‌ماند.
 */

export interface MfPeriod {
  period: "AM" | "PM" | "night";
  /** صبح | ظهر | شب */
  periodFa: string;
  /** کلید وضعیت نرمال‌شده — کلید آیکون در UI */
  cond: string;
  /** برچسب فارسی وضعیت (فقط tooltip؛ در جدول آیکون می‌نشیند) */
  condFa: string;
  /** بازهٔ شبانه — آیکون ماه به‌جای خورشید */
  isNight: boolean;
  /** سرعت باد km/h */
  windSpeed: number | null;
  /** جهت انگلیسی («SW») */
  windDir: string;
  /** جهت فارسی («جنوب‌غربی») */
  windDirFa: string;
  /** زاویهٔ فلش باد (همان چرخش SVG منبع) */
  windDeg: number | null;
  /** بارش mm */
  rainMm: number | null;
  /** دمای بیشینه °C */
  tMax: number | null;
  /** دمای کمینه °C */
  tMin: number | null;
  /** دمای حسی (chill) °C */
  chill: number | null;
  /** ارتفاع سطح انجماد (متر) — از سطر freezing-level جدول قله */
  freezingLevel: number | null;
  /** ارتفاع پایهٔ ابر (متر) — از سطر cloud-base جدول قله */
  cloudBase: number | null;
  /** ساعت طلوع «H:MM» — فقط ستون صبحِ هر روز مقدار دارد */
  sunrise: string | null;
  /** ساعت غروب «HH:MM» ۲۴ساعته (تبدیل‌شده از ۱۲ساعتهٔ منبع) — فقط ستون ظهرِ هر روز مقدار دارد */
  sunset: string | null;
}

export interface MfDay {
  /** «شنبه» — ترجمهٔ آفلاین از نام انگلیسی */
  label: string;
  labelEn: string;
  /** روز ماه (میلادی) */
  dateNum: number | null;
  /** تاریخ کامل میلادی «YYYY-MM-DD» — از تطبیق (نام روز، روز ماه) با زمان دریافت؛
   *  مبنای تبدیل شمسی در UI (مثل «۰۷ آبان ماه») — در زمان کرال قفل می‌شود
   *  تا با کش طولانی‌مدت هم تاریخ‌ها ثابت و درست بمانند. */
  dateIso: string | null;
  periods: MfPeriod[];
}

export interface MfForecast {
  peak: string;
  elevation: number | null;
  days: MfDay[];
  /** دمای ارتفاع‌های میانی (بین قله و Base؛ خودِ قله و خودِ Base حذف) —
   *  نزولی، از گراف دمای همان صفحه؛ در نبود داده خالی */
  levels: MfLevelTemp[];
  /** خلاصهٔ وضعیت هوا (روزهای ۱–۳ و ۴–۶) از همان صفحه + ترجمهٔ فارسی */
  summaries: MfSummaries;
  fetchedAt: string;
  sourceUrl: string;
}

/** یک ارتفاع میانی — دمای هر بازه از گراف دمای همان صفحه (یک عدد؛
 *  میانگین مدلِ منبع). کلید temps «dateIso~period» است؛ اگر تاریخ resolve
 *  نشده بود «labelEn~period» — همان قاعدهٔ هم‌ترازی با ستون‌های جدول. */
export interface MfLevelTemp {
  /** ارتفاع سطح (متر) — مثل ۵۰۰۰ یا ۲۰۰۰ */
  elevation: number;
  temps: Record<string, number | null>;
}

/** خلاصه‌های وضعیت هوا از ردیف summary جدول — انگلیسی + ترجمهٔ فارسی.
 *  ترجمه در لحظهٔ کرال با Lara Translate (تنظیمات سایت ← هواشناسی) انجام می‌شود؛
 *  با شکست ترجمه، متن انگلیسی می‌ماند — کرال هرگز نمی‌شکند. */
export interface MfSummaries {
  /** خلاصهٔ اول («Days 1–3» یا هر بازه‌ای که منبع امروز داده — مثلاً «Days 1–4») */
  short: string | null;
  /** عنوان انگلیسی خلاصهٔ اول — مبنای برچسب فارسی داینامیک در UI */
  shortTitle: string | null;
  /** ترجمهٔ فارسی short — null = ترجمه نشده (UI انگلیسی نشان می‌دهد) */
  shortFa: string | null;
  /** خلاصهٔ دوم («Days 4–6» یا مثلاً «Days 5–7») */
  long: string | null;
  /** عنوان انگلیسی خلاصهٔ دوم */
  longTitle: string | null;
  /** ترجمهٔ فارسی long */
  longFa: string | null;
}

/** برچسب فارسی وضعیت‌ها (tooltip آیکون‌ها) — مشترک UI/سرور. */
export const MF_CONDITION_FA: Record<string, string> = {
  clear: "صاف",
  "partly-cloudy": "نیمه‌ابری",
  cloudy: "ابری",
  overcast: "کاملاً ابری",
  fog: "مه‌آلود",
  drizzle: "نم‌نم باران",
  "rain-showers": "رگبار باران",
  rain: "بارانی",
  "heavy-rain": "باران شدید",
  "sleet-showers": "رگبار باران و برف",
  sleet: "باران و برف",
  "snow-showers": "رگبار برف",
  snow: "برفی",
  "heavy-snow": "برف سنگین",
  thunder: "رعد و برق",
};

/** جهت باد → فارسی (قطب‌نمای ۱۶گانه) — مشترک UI/سرور. */
export const MF_WIND_DIR_FA: Record<string, string> = {
  N: "شمال", NNE: "شمال‌شمال‌شرقی", NE: "شمال‌شرقی", ENE: "شرق‌شمال‌شرقی",
  E: "شرق", ESE: "شرق‌جنوب‌شرقی", SE: "جنوب‌شرقی", SSE: "جنوب‌جنوب‌شرقی",
  S: "جنوب", SSW: "جنوب‌جنوب‌غربی", SW: "جنوب‌غربی", WSW: "غرب‌جنوب‌غربی",
  W: "غرب", WNW: "غرب‌شمال‌غربی", NW: "شمال‌غربی", NNW: "شمال‌شمال‌غربی",
  VAR: "متغیر",
};

/** نام روزهای هفته به فارسی — منبعِ واحد (کرولر + UI). */
export const MF_DAY_FA: Record<string, string> = {
  saturday: "شنبه",
  sunday: "یکشنبه",
  monday: "دوشنبه",
  tuesday: "سه‌شنبه",
  wednesday: "چهارشنبه",
  thursday: "پنجشنبه",
  friday: "جمعه",
};

/** برچسب فارسی بازهٔ روز — «صبح | ظهر | شب». */
export const MF_PERIOD_FA: Record<string, string> = { AM: "صبح", PM: "ظهر", night: "شب" };

/** برچسب فارسی وضعیتِ یک بازه — شبِ صاف هم فقط «صاف» است (خواستهٔ کاربر:
 *  آیکون شب مهتاب است اما متن همان «صاف» می‌ماند — چون لزوماً آن شب مهتاب
 *  در آسمان نیست و قولِ مهتاب نمی‌توان داد). */
export function mfCondFa(p: { cond: string; isNight: boolean; condFa?: string }): string {
  if (p.isNight && p.cond === "clear") return "صاف";
  return MF_CONDITION_FA[p.cond] ?? p.condFa ?? "";
}

/** ساعت فعلی تهران به‌صورت اعشاری (مثلاً ۲۱:۵۴ → ۲۱٫۹) — مرجع واحد انتخاب بازهٔ «اکنون». */
export function mfTehranHourNow(): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tehran",
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
    const [h, m] = parts.split(":").map(Number);
    return (h % 24) + (m || 0) / 60;
  } catch {
    return 12; // Intl در دسترس نبود → ظهرِ بی‌طرف
  }
}

/**
 * بازهٔ «اکنون» (صبح/ظهر/شب) بر پایهٔ ساعت تهران — برای باکس‌های «الان» مثل
 * کارت‌های صفحهٔ اصلی (خواستهٔ کاربر: نیمه‌شب دیگر آفتاب دیده نشود).
 * مرزها از خودِ داده می‌آیند (طلوع از بازهٔ صبح، غروب از بازهٔ ظهر)؛ در نبودشان
 * حدود امن (۶:۳۰ / ۱۸:۰۰). بازهٔ دلخواه اگر در داده نباشد (کش کهنه که صبح/ظهرِ
 * گذشته را هنوز دارد) نزدیک‌ترین بازه برمی‌گردد.
 */
export function mfCurrentPeriod(periods: MfPeriod[]): MfPeriod | undefined {
  if (periods.length === 0) return undefined;
  const toHour = (s: string | null | undefined): number | null => {
    if (!s) return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
    return m ? Number(m[1]) + Number(m[2]) / 60 : null;
  };
  const sunrise = toHour(periods.find((p) => p.sunrise)?.sunrise);
  const sunset = toHour(periods.find((p) => p.sunset)?.sunset);
  const sr = sunrise ?? 6.5;
  const ss = sunset ?? 18;
  const t = mfTehranHourNow();
  const key: MfPeriod["period"] = t < sr || t >= ss ? "night" : t < 12 ? "AM" : "PM";
  const exact = periods.find((p) => p.period === key);
  if (exact) return exact;
  // بازهٔ «اکنون» در داده نیست (کش کهنه) — نزدیک‌ترین بازه از نظر ترتیب روز
  const order: MfPeriod["period"][] = ["AM", "PM", "night"];
  const target = order.indexOf(key);
  return [...periods].sort(
    (a, b) =>
      Math.abs(order.indexOf(a.period) - target) - Math.abs(order.indexOf(b.period) - target) ||
      order.indexOf(a.period) - order.indexOf(b.period)
  )[0];
}

/**
 * نام روز انگلیسی → فارسی (با پشتیبانی از شکل مخففِ منبع: «Sun» / «Sunday»).
 *
 * نام نامعلوم اما غیرخالی → خودِ متن منبع؛ نام خالی → رشتهٔ خالی (بعداً از
 * همسایه‌ها بازسازی می‌شود — «—» برنمی‌گردانیم چون عنوان ستون را خراب می‌کند).
 */
export function mfDayNameFa(en: string): string {
  const k = en.trim().toLowerCase();
  if (MF_DAY_FA[k]) return MF_DAY_FA[k];
  // صورت‌های مخفف رایج
  if (k.startsWith("sat")) return MF_DAY_FA.saturday;
  if (k.startsWith("sun")) return MF_DAY_FA.sunday;
  if (k.startsWith("mon")) return MF_DAY_FA.monday;
  if (k.startsWith("tue")) return MF_DAY_FA.tuesday;
  if (k.startsWith("wed")) return MF_DAY_FA.wednesday;
  if (k.startsWith("thu")) return MF_DAY_FA.thursday;
  if (k.startsWith("fri")) return MF_DAY_FA.friday;
  return en.trim();
}


/** فقط لینک‌های صفحهٔ قلهٔ mountain-forecast.com معتبرند — اعتبارسنجی سمت
 *  فرم‌های پنل (کلاینت) و سمت سرور با یک منطق. */
export function isValidMountainForecastUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    if (host !== "mountain-forecast.com" && host !== "www.mountain-forecast.com") return false;
    const p = u.pathname.toLowerCase();
    return p.startsWith("/peaks/") && p.includes("/forecasts/");
  } catch {
    return false;
  }
}
