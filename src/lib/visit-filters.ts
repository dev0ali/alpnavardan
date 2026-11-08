import { isTehranDay, tehranDayShift, tehranMidnightUtc, tehranToday } from "@/lib/tehran-time";

/**
 * visit-filters — ماژول فیلتر مشترک همهٔ کوئری‌های گزارش بازدید.
 *
 * یک‌جا تولید می‌شود و همهٔ خروجی‌ها (کارت‌ها، نمودار، جدول بازدیدکنندگان،
 * دستگاه/مرورگر، صفحات، منابع، CSV و APIهای online/visitors) از همان
 * استفاده می‌کنند تا هیچ شاخصی با بقیه نامنطبق نشود.
 *
 *  - ربات: exclude (پیش‌فرض) | include | only
 *  - مدیران همیشه کنار گذاشته می‌شوند (تصمیم صاحب سایت ۲۰۲۶-۱۱-۰۵):
 *    «مدیر» = هر کاربری که به پنل ادمین دسترسی دارد (admin/editor طبق
 *    src/lib/roles.ts). فیلتر در زمان خواندن با نقش فعلی کاربر اعمال
 *    می‌شود تا ردیف‌های قبلی مدیران هم پوشش داده شوند؛ از این پس
 *    track-visit هم برای مدیران ردیفی ثبت نمی‌کند. پارامتر/UI حذف شد.
 *  - مسیرهای مستثنا: پنل‌ها (admin/cgpanel) + صفحات مخصوص کاربر واردشده
 *    (notifications/profile/favorites) — در ثبت هم از این پس ذخیره نمی‌شوند
 *    و ردیف‌های قدیمی هنگام خواندن فیلتر می‌شوند.
 *  - دامنه‌های خودی برای «منابع ورود» (بند منابع) — ارجاع از این دامنه‌ها
 *    «ناوبری داخلی» حساب می‌شود، هم در ثبت و هم هنگام خواندن ردیف‌های قدیمی.
 *
 * رشته‌های SQL اینجا ثابت‌اند و هیچ ورودی کاربری ندارند؛ فقط از طریق
 * Prisma.raw وارد کوئری تگ‌شده می‌شوند.
 */

/** حالت ربات در فیلتر گزارش. */
export type VisitBotMode = "exclude" | "include" | "only";

export const VISIT_BOT_MODES: VisitBotMode[] = ["exclude", "include", "only"];

/** صفحات مخصوص کاربر واردشده — جزء آمار عمومی بازدید سایت نیستند. */
export const EXCLUDED_MEMBER_PATHS: readonly string[] = ["notifications", "profile", "favorites"];

/** دامنه‌ی پیش‌نمایش استقرار فعلی — referrer آن باید «internal» شود. */
const DEFAULT_OWN_DOMAINS = ["t1p5u9vaajg-d1.space-z.ai", "localhost"];

/**
 * فهرست دامنه‌های خودی — دامنه‌ی پیش‌نمایش + localhost به‌علاوهٔ دامنه‌های
 * دلخواه از env «ALP_OWN_DOMAINS» (جدا با کاما؛ مثال:
 * ALP_OWN_DOMAINS=alpnavardan.ir,www.alpnavardan.ir).
 */
export function ownReferrerDomains(): string[] {
  const extra = (process.env.ALP_OWN_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^www\./, ""))
    .filter(Boolean);
  return [...new Set([...DEFAULT_OWN_DOMAINS, ...extra])];
}

/** گزینه‌های فیلتر مشترک — مدیران همیشه کنار گذاشته می‌شوند. */
export interface VisitFilterOptions {
  bots: VisitBotMode;
}

/** خواندن گزینه‌های فیلتر از query string — پارامتر excludeAdmins حذف شده است. */
export function parseVisitFilterOptions(sp: URLSearchParams): VisitFilterOptions {
  const raw = sp.get("bots");
  const bots = (VISIT_BOT_MODES as string[]).includes(raw ?? "") ? (raw as VisitBotMode) : "exclude";
  return { bots };
}

/* ─── شرط‌های SQL (بدون ورودی کاربر — امن برای Prisma.raw) ─── */

/** پنل‌های مدیریت هرگز جزء آمار بازدید سایت نیستند — سد دفاعی در SQL. */
const NOT_PANEL_SQL = `
    AND path <> 'admin' AND path NOT LIKE 'admin/%'
    AND path <> 'cgpanel' AND path NOT LIKE 'cgpanel/%'
    AND path NOT LIKE '%#/cgpanel%'`;

/** صفحات مخصوص کاربر واردشده — آمار «بازدید سایت» نیستند. */
const NOT_MEMBER_PAGE_SQL = EXCLUDED_MEMBER_PATHS.map(
  (p) => `AND path <> '${p}' AND path NOT LIKE '${p}/%'`
).join("\n    ");

/**
 * بازدید مدیران/ویرایشگرها — از نقش واقعی کاربر در جدول Member.
 * نقش‌های پنلی (admin/editor) همیشه کنار گذاشته می‌شوند؛ کاربر عادی
 * واردشده می‌ماند. (سوئیچ/پارامتر excludeAdmins حذف شده — سیاست ثابت.)
 */
const NOT_ADMIN_VISIT_SQL = `
    AND NOT EXISTS (
      SELECT 1 FROM Member
      WHERE Member.id = PageVisit.userId AND Member.role IN ('admin', 'editor')
    )`;

/** شرط ربات بر اساس حالت فیلتر. */
function botCondition(mode: VisitBotMode): string {
  if (mode === "only") return "AND isBot = 1";
  if (mode === "include") return "";
  return "AND isBot = 0"; // exclude — پیش‌فرض
}

/**
 * فیلتر پایهٔ مستقل از حالت ربات — پنل‌ها/صفحات کاربر/مدیران کنار.
 * برای شاخص‌هایی که «همیشه» همین شرط را می‌خواهند (ترافیک ربات‌ها).
 */
export function visitBaseFilterSql(): string {
  return [NOT_PANEL_SQL, NOT_MEMBER_PAGE_SQL, NOT_ADMIN_VISIT_SQL].filter(Boolean).join("\n    ");
}

/**
 * زنجیرهٔ کامل شرط‌های مشترک — خروجی با «AND» شروع می‌شود تا مستقیم بعد از
 * شرط بازهٔ زمانی در کوئری بنشیند. همهٔ کوئری‌های بازدید باید فقط از همین
 * تابع شرط فیلتر بگیرند. مدیران همیشه (در هر حالتی) کنار گذاشته می‌شوند.
 */
export function visitFilterSql(opts: VisitBotMode | VisitFilterOptions): string {
  const mode: VisitBotMode = typeof opts === "string" ? opts : opts.bots;
  return [
    NOT_PANEL_SQL,
    NOT_MEMBER_PAGE_SQL,
    NOT_ADMIN_VISIT_SQL,
    botCondition(mode),
  ]
    .filter(Boolean)
    .join("\n    ");
}

/* ─── بازهٔ زمانی مشترک — روز تقویمی تهران ─── */

export interface VisitRange {
  from: string;
  to: string;
  days: number;
  startMs: number;
  endMs: number;
  /** بازهٔ هم‌طولِ بلافاصله قبل — برای مقایسهٔ KPIها */
  prevStartMs: number;
  prevEndMs: number;
}

/** سقف بازهٔ دلخواه — ۳۶۶ روز تقویمی. */
const MAX_RANGE_DAYS = 366;
const QUICK_DAYS = [1, 7, 30, 90];

/**
 * حل بازهٔ زمانی از query string:
 *  - from & to (yyyy-mm-dd روز تهران) → بازهٔ دلخواه (سقف ۳۶۶ روز)
 *  - days (۱|۷|۳۰|۹۰) → بازهٔ سریع رو به عقب از امروز تهران
 * بازهٔ قبلی هم‌طول هم همین‌جا حل می‌شود (برای شاخص‌های مقایسه‌ای).
 */
export function parseVisitRange(sp: URLSearchParams): VisitRange {
  const today = tehranToday();
  let from = sp.get("from") ?? "";
  let to = sp.get("to") ?? "";
  let days: number;

  if (isTehranDay(from) && isTehranDay(to)) {
    if (from > to) [from, to] = [to, from];
    if (tehranMidnightUtc(to).getTime() - tehranMidnightUtc(from).getTime() > MAX_RANGE_DAYS * 86_400_000) {
      from = tehranDayShift(to, -(MAX_RANGE_DAYS - 1));
    }
    days = Math.round((tehranMidnightUtc(to).getTime() - tehranMidnightUtc(from).getTime()) / 86_400_000) + 1;
  } else {
    const rawDays = Number(sp.get("days"));
    days = QUICK_DAYS.includes(rawDays) ? rawDays : 30;
    to = today;
    from = tehranDayShift(today, -(days - 1));
  }

  const startMs = tehranMidnightUtc(from).getTime();
  const endMs = tehranMidnightUtc(tehranDayShift(to, 1)).getTime(); // انحصاری
  const prevEndMs = startMs;
  const prevStartMs = tehranMidnightUtc(tehranDayShift(from, -(days - 1))).getTime();

  return { from, to, days, startMs, endMs, prevStartMs, prevEndMs };
}
