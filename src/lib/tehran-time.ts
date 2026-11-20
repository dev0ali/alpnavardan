/**
 * tehran-time — ابزارهای مشترک «روز تقویمی تهران» برای آمار بازدید.
 *
 * همهٔ گزارش‌های بازدید بر اساس روز تقویمی تهران (Asia/Tehran) بسته‌بندی
 * می‌شوند نه UTC — تا نیمه‌شب، آخر هفته و روزهای تعطیل دقیق بیفتند.
 *
 * چون آفست تهران ممکن است با تغییر قوانین DST عوض شود، هیچ آفست ثابتی
 * هاردکد نشده؛ همهٔ تبدیل‌ها از Intl (دیتابیس تایم‌زون سیستم) انجام
 * می‌شود و همیشه با ICU به‌روز سازگار می‌ماند.
 *
 * قرارداد ورودی/خروجی:
 *  - «روز تهران» همیشه رشتهٔ yyyy-mm-dd تقویمی میلادی است (مثل 2026-11-04)
 *  - «لحظه» همیشه Date/عدد UTC است (epoch-ms)
 */

const TZ = "Asia/Tehran";

const dayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** آفست میلی‌ثانیه‌ای تایم‌زون در یک لحظهٔ مشخص — مثبت = جلوتر از UTC. */
export function tzOffsetMs(at: Date, timeZone: string = TZ): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = dtf.formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second")
  );
  return asUtc - at.getTime();
}

/** تاریخ تهران «امروز» به شکل yyyy-mm-dd. */
export function tehranToday(at: Date = new Date()): string {
  return dayFmt.format(at);
}

/** کلید روز تهران یک لحظهٔ UTC — yyyy-mm-dd (مبنای بسته‌بندی روزانه). */
export function tehranDayOf(at: Date): string {
  return dayFmt.format(at);
}

/**
 * لحظهٔ UTCِ نیمه‌شب تهرانِ یک روز yyyy-mm-dd.
 * با تکرار جبرانی همگرا می‌شود (روش استاندارد بدون کتابخانهٔ خارجی) —
 * حتی اگر دقیقاً در نیمه‌شب تغییر DST رخ دهد نتیجه سازگار می‌ماند.
 */
export function tehranMidnightUtc(day: string): Date {
  const wall = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(wall)) return new Date(NaN);
  let guess = wall;
  for (let i = 0; i < 3; i++) {
    guess = wall - tzOffsetMs(new Date(guess));
  }
  return new Date(guess);
}

/**
 * جابه‌جایی روز تقویمی تهران — ±N روز با ایمنی DST.
 * از ظهر تهران به‌عنوان لنگر استفاده می‌شود (≥۱۱ ساعت فاصله از دو مرز
 * روز؛ رانش حداکثر یک‌ساعته DST نمی‌تواند روز را جابه‌جا کند).
 */
export function tehranDayShift(day: string, deltaDays: number): string {
  const noonUtc = tehranMidnightUtc(day).getTime() + 12 * 3600_000;
  if (!Number.isFinite(noonUtc)) return day;
  return tehranDayOf(new Date(noonUtc + deltaDays * 86_400_000));
}

/** اعتبارسنجی روز تهران — دقیقاً yyyy-mm-dd منطقی. */
export function isTehranDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = tehranMidnightUtc(s);
  return Number.isFinite(d.getTime());
}
