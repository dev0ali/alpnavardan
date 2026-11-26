/** Persian digit + formatting helpers (RTL-first). */

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

/** Convert any number/string of Latin digits to Persian digits. */
export function toFa(input: number | string): string {
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

/** Convert Persian/Arabic digits back to Latin («۰۴:۳۰» → "04:30"). */
export function toEnDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** 8500000 -> «۸٬۵۰۰٬۰۰۰» with U+066C thousands separator. */
export function faNumber(n: number): string {
  const rounded = Math.round(n);
  const grouped = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
  return toFa(grouped);
}

/** 8500000 -> «۸٬۵۰۰٬۰۰۰ تومان» — هزینهٔ صفر/ثبت‌نشده «رایگان» نمایش داده می‌شود. */
export function faPrice(n: number): string {
  if (!n) return "رایگان";
  return `${faNumber(n)} تومان`;
}

/** «+۲۵۰» style suffix with Persian digits. */
export function faPlus(n: number): string {
  return `${toFa(n)}+`;
}

/* ── درصدهای سازگار (گزارش بازدید) ── */

/**
 * روش «بزرگ‌ترین باقی‌مانده» — درصدهای صحیح که جمعشان دقیقاً ۱۰۰ می‌ماند.
 *
 * چرا لازم است؟ گرد کردن سادهٔ n/مجموع ممکن است جمع را ۹۹ یا ۱۰۱ کند و
 * در نمودارهای سهم (منابع ورود، دستگاه/مرورگر، عضو/مهمان) ناسازگاری چشمی
 * بسازد. الگوریتم: سهم پایه = floor؛ سپس باقی‌ماندهٔ ۱۰۰ − جمع پایه‌ها
 * به‌ترتیب بزرگ‌ترین باقی‌ماندهٔ اعشاری توزیع می‌شود (برابر‌ها به ترتیب ورودی).
 *
 * ورودی مقادیر خام است نه درصد — مثلاً largestRemainderPercents([962, 483, 55])
 * خروجی [64, 32, 4] می‌دهد (جمع ۱۰۰).
 */
export function largestRemainderPercents(counts: number[]): number[] {
  const total = counts.reduce((s, v) => s + Math.max(0, v), 0);
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((v) => (Math.max(0, v) / total) * 100);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = 100 - floors.reduce((s, v) => s + v, 0);
  if (remainder <= 0) return floors;
  // ترتیب توزیع: بزرگ‌ترین باقی‌ماندهٔ اعشاری؛ برابر‌ها به ترتیب ورودی
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const out = [...floors];
  // توزیع تک‌تک باقی‌مانده به بزرگ‌ترین کسرها — چرخه‌ای اگر لازم شد
  let idx = 0;
  while (remainder > 0 && order.length > 0) {
    out[order[idx % order.length].i] += 1;
    remainder -= 1;
    idx += 1;
  }
  return out;
}

/** «۳٫۸٪» از عدد اعشاری — درصد اعشاری فارسی با ممیز فارسی. */
export function faPct(n: number): string {
  return toFa(Number(n.toFixed(1))).replace(".", "٫") + "٪";
}

/** «۶۲٪» از عدد صحیح. */
export function faIntPct(n: number): string {
  return toFa(Math.round(n)) + "٪";
}

/** بزرگ‌ترین باقی‌مانده با رقم اعشار — جمع دقیقاً ۱۰۰ با n رقم اعشار (مثل ۳۱٫۸+…=۱۰۰). */
export function largestRemainderPercentsDec(counts: number[], decimals = 1): number[] {
  const total = counts.reduce((s, v) => s + Math.max(0, v), 0);
  if (total <= 0) return counts.map(() => 0);
  const scale = 10 ** decimals; // ۱۰ برای یک رقم اعشار
  const target = 100 * scale;
  const exact = counts.map((v) => (Math.max(0, v) / total) * target);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = target - floors.reduce((s, v) => s + v, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const out = [...floors];
  let idx = 0;
  while (remainder > 0 && order.length > 0) {
    out[order[idx % order.length].i] += 1;
    remainder -= 1;
    idx += 1;
  }
  return out.map((v) => Math.round(v * 10 ** 6) / 10 ** 6 / scale);
}

/** Persian month names for building labels. */
export const FA_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

/** Difficulty → color token mapping (audit P1 #7: no purple). */
export const DIFFICULTY_COLORS: Record<
  string,
  { bg: string; text: string; dot: string }
> = {
  "آسان": { bg: "bg-ok-tint", text: "text-ok", dot: "bg-ok" },
  "متوسط": { bg: "bg-sun-tint", text: "text-sun-deep", dot: "bg-sun" },
  "دشوار": { bg: "bg-warn-tint", text: "text-warn", dot: "bg-warn" },
  "دشوار-فنی": { bg: "bg-bad-tint", text: "text-bad", dot: "bg-bad" },
};

export const TRIP_DIFFICULTIES = ["آسان", "متوسط", "دشوار", "دشوار-فنی"] as const;

const LEGACY_DIFFICULTY_MAP: Record<string, string> = {
  "سخت": "دشوار",
  "متوسط رو به سخت": "دشوار",
};

/**
 * هم‌ترازسازی سطح دشواری گزارش/برنامه با گزینه‌های استاندارد پنل ادمین.
 * مقادیر قدیمی («سخت»، «متوسط رو به سخت») به «دشوار» نگاشت می‌شوند و مقدار نامعتبر/خالی «» برمی‌گرداند.
 */
export function normalizeTripDifficulty(raw: unknown): string {
  const val = String(raw ?? "").trim();
  if (!val) return "";
  if ((TRIP_DIFFICULTIES as readonly string[]).includes(val)) return val;
  return LEGACY_DIFFICULTY_MAP[val] ?? "";
}

export function difficultyColor(d: string) {
  return DIFFICULTY_COLORS[d] ?? DIFFICULTY_COLORS["متوسط"];
}

/** درجهٔ سختی «سخت» — دشوار یا دشوار-فنی.
    آیکون درجه روی کارت برنامه برای این دو سطح قرمز می‌شود و
    دیالوگ ثبت‌نام صفحهٔ جزئیات هم جعبهٔ هشدار نمایش می‌دهد. */
export function isHardDifficulty(d: string): boolean {
  const norm = normalizeTripDifficulty(d) || d;
  return norm === "دشوار" || norm === "دشوار-فنی";
}

/** Program status → badge classes. بج روی تصویر کارت هم می‌نشیند — پلیت سفید مات تا متن همیشه خوانا بماند. */
export const STATUS_COLORS: Record<string, string> = {
  "در حال ثبت‌نام": "bg-ok-tint text-ok",
  "تکمیل ظرفیت": "bg-bad-tint text-bad",
  "در حال اجرا": "bg-lake-tint text-lake",
  "به‌زودی": "bg-sand text-smoke",
  "پایان یافته": "bg-white/90 text-smoke border border-line",
  "لغو شده": "bg-bad-tint text-bad border border-bad/30",
};

export function statusColor(s: string) {
  return STATUS_COLORS[s] ?? "bg-sand text-smoke";
}

/** Validate Iranian mobile (09xxxxxxxxx). */
export function isValidPhone(v: string): boolean {
  return /^09\d{9}$/.test(v.trim());
}

/** Validate Iranian national ID (کد ملی, 10 digits). */
export function isValidNationalId(v: string): boolean {
  return /^\d{10}$/.test(v.trim());
}

/** Validate email. */
export function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

/** Latin-digit-aware digits for OTP etc. */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/* ── Jalali ⇄ Gregorian conversion — jalaali-js algorithm (break-years table,
   same family as moment-jalaali; verified against ICU fa calendar round-trip). ── */

const div = (a: number, b: number) => Math.trunc(a / b);
const mod = (a: number, b: number) => a - Math.trunc(a / b) * b;

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324,
  2394, 2456, 3178,
];

function jalCal(jy: number, withoutLeap = false): { leap: number; gy: number; march: number } {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm = 0;
  let jump = 0;
  if (jy < jp || jy >= BREAKS[bl - 1]) throw new Error("Invalid Jalali year " + jy);
  for (let i = 1; i < bl; i += 1) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  let leap = 0;
  if (!withoutLeap) {
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
  }
  return { leap, gy, march };
}

/** Jalali day number → Gregorian Y/M/D. */
function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

/** Gregorian Y/M/D → Jalali day number. */
function g2d(gy: number, gm: number, gd: number): number {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

/** Gregorian → Jalali date conversion. */
function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const jdn = g2d(gy, gm, gd);
  let jy = d2g(jdn).gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(r.gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm: number;
  let jd: number;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return [jy, jm, jd];
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return [jy, jm, jd];
}

/** «۲۶ شهریور ۱۴۰۵» — today in the Persian calendar. */
export function faToday(date: Date = new Date()): string {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return `${toFa(jd)} ${FA_MONTHS[jm - 1]} ${toFa(jy)}`;
}

/** «۱۴۰۵/۰۶/۲۶» style short label. */
export function faTodayShort(date: Date = new Date()): string {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return toFa(`${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")}`);
}

/** «۱۴۰۵/۰۷/۱۶» از تاریخ ISO «YYYY-MM-DD» — برای بازه‌های گزارش؛ نامعتبر = "". */
export function faIsoShort(iso: string): string {
  const p = isoToJalali(iso);
  if (!p) return "";
  return toFa(`${p.jy}/${String(p.jm).padStart(2, "0")}/${String(p.jd).padStart(2, "0")}`);
}

/* ── Jalali calendar grid helpers (تقویم برنامه سفر) ── */

/** Jalali → Gregorian (inverse of gregorianToJalali). */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const r = jalCal(jy, true);
  const g = d2g(g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1);
  return [g.gy, g.gm, g.gd];
}

/** Jalali leap year (jalaali-js: leap when jalCal leap === 0). */
export function isJalaliLeap(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

/** Days in a Jalali month — 1-6: 31, 7-11: 30, 12: 29/30. */
export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeap(jy) ? 30 : 29;
}

/** Iranian weekday header, Saturday-first (شنبه … جمعه). */
export const FA_WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
export const FA_WEEKDAYS_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

/**
 * Parse an ISO date «YYYY-MM-DD» into Jalali parts WITHOUT Date() —
 * avoids UTC/timezone drift on date-only strings.
 */
export function isoToJalali(iso: string): { jy: number; jm: number; jd: number } | null {
  // پسوند ساعت اختیاری است («YYYY-MM-DD» یا «YYYY-MM-DDTHH:mm») — بخش تاریخ مبناست
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(iso.trim());
  if (!m) return null;
  const [jy, jm, jd] = gregorianToJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  return { jy, jm, jd };
}

/** ISO date → { label «۲۵ مهر», yearLabel «۲۵ مهر ۱۴۰۵», jy, jm, jd, past? } */
export function faDateParts(
  iso: string,
  today: Date = new Date()
): { jy: number; jm: number; jd: number; label: string; yearLabel: string; past: boolean } | null {
  const p = isoToJalali(iso);
  if (!p) return null;
  const t = gregorianToJalali(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const todayKey = t[0] * 10000 + t[1] * 100 + t[2];
  const key = p.jy * 10000 + p.jm * 100 + p.jd;
  return {
    ...p,
    label: `${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]}`,
    yearLabel: `${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]} ${toFa(p.jy)}`,
    past: key < todayKey,
  };
}

/**
 * بازهٔ تاریخ شمسی خلاصه‌شده — قرص تاریخ زیر عنوان جزئیات برنامه.
 * مبنا تاریخ‌های ISO است (ستون‌های لیبلِ قدیمی دیتابیس ناهم‌فرمت‌اند:
 * بعضی «۱۸ دی» بدون سالند و بعضی «۲۲ آذر ۱۴۰۵»).
 *  - یک‌روزه (تاریخ رفت = برگشت): «۱۸ دی ۱۴۰۵»
 *  - هم‌ماه: «۱۸ تا ۱۹ دی ۱۴۰۵»
 *  - ماهِ متفاوت: «۲۹ دی تا ۱ بهمن ۱۴۰۵»
 *  - سالِ متفاوت: «۲۹ دی ۱۴۰۵ تا ۲ بهمن ۱۴۰۶»
 * تاریخ برگشت نامعتبر/خالی → فقط تاریخ رفت.
 */
export function faRangeLabel(startISO?: string, endISO?: string): string {
  const s = isoToJalali((startISO ?? "").trim());
  if (!s) return "";
  const sMon = FA_MONTHS[s.jm - 1];
  const sFull = `${toFa(s.jd)} ${sMon} ${toFa(s.jy)}`;
  const e = isoToJalali((endISO ?? "").trim());
  if (!e) return sFull;
  if (s.jd === e.jd && s.jm === e.jm && s.jy === e.jy) return sFull;
  if (s.jm === e.jm && s.jy === e.jy) return `${toFa(s.jd)} تا ${toFa(e.jd)} ${sMon} ${toFa(s.jy)}`;
  if (s.jy === e.jy) return `${toFa(s.jd)} ${sMon} تا ${toFa(e.jd)} ${FA_MONTHS[e.jm - 1]} ${toFa(e.jy)}`;
  return `${sFull} تا ${toFa(e.jd)} ${FA_MONTHS[e.jm - 1]} ${toFa(e.jy)}`;
}

/** Jalali (jy, jm) grid metadata: weekday index of day 1 (Sat=0) + days count. */
export function jalaliGridMeta(jy: number, jm: number): { firstWeekday: number; days: number } {
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, 1);
  const jsDay = new Date(gy, gm - 1, gd).getDay(); // 0=Sun … 6=Sat
  // NaN-proof: an invalid date must degrade to a valid grid, never crash
  const firstWeekday = Number.isFinite(jsDay) ? (jsDay + 1) % 7 : 0;
  return { firstWeekday, days: jalaliMonthLength(jy, jm) };
}

/** Today's Jalali parts (for the calendar «امروز» marker). */
export function todayJalali(date: Date = new Date()): { jy: number; jm: number; jd: number } {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return { jy, jm, jd };
}

/** «شنبه ۲۶ مهر» — weekday + day + month for compact chips. */
export function faWeekdayDate(iso: string): string {
  const p = isoToJalali(iso);
  if (!p) return "";
  const [gy, gm, gd] = jalaliToGregorian(p.jy, p.jm, p.jd);
  const jsDay = new Date(gy, gm - 1, gd).getDay();
  const wd = FA_WEEKDAYS[(jsDay + 1) % 7];
  return `${wd} ${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]}`;
}
