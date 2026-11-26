/**
 * Site Identity — single source of truth for every brand/contact string.
 *
 * DEFAULTS live here (client-safe, importable from both server and client).
 * Overrides live in the DB (Setting rows) and are editable from
 * Admin > تنظیمات سایت. The public /api/settings endpoint returns the merged
 * object; components consume it via the useSettings() hook or server helpers.
 */
import { IMAGES } from "@/lib/images";
import { sanitizeSlugUniversal } from "@/lib/slug";

export interface SiteSettings {
  clubName: string;
  clubShortName: string;
  slogan: string;
  logo: string;
  favicon: string;
  supervisorName: string;
  phone: string;
  email: string;
  address: string;
  workingHours: string;
  whatsapp: string;
  telegram: string;
  instagram: string;
  /** پیام‌رسان بله — لینک کامل (https://ble.ir/…) */
  bale: string;
  otherSocials: string;
  footerDescription: string;
  copyright: string;
  /** @deprecated نسخهٔ قدیمی عنوان سئو (متن آزاد) — دیگر از پنل ویرایش نمی‌شود؛
   *  فقط برای سازگاری ردیف‌های دیتابیس قبلی نگه داشته شده. به‌جای آن از seoTitleMode استفاده کنید. */
  seoTitle: string;
  /** قالب «عنوان نمایشی سایت» — کلید یکی از SEO_TITLE_MODES (تب SEO پنل) */
  seoTitleMode: string;
  seoDescription: string;
  domain: string;
  articleHeader: string;
  /** گزارش پین‌شدهٔ صفحهٔ گزارش‌ها — اسلاگ تک‌گزارشی که ابتدای فهرست می‌آید */
  reportHeader: string;
  /** برنامه‌های پین‌شده — آرایهٔ JSON اسلاگ‌ها (حداکثر ۳) که ابتدای فهرست برنامه‌ها می‌آیند */
  pinnedPrograms: string;
  pageAbout: string;
  pageTerms: string;
  pagePrivacy: string;
  /** محتوای ویرایش‌شدنی صفحهٔ تماس (بخش پرسش‌های پرتکرار) — خالی = متن پیش‌فرض */
  pageContact: string;
  /** نشانی (اسلاگ) صفحات ایستا — قابل ویرایش از پنل؛ خالی = مقدار پیش‌فرض */
  pageAboutSlug: string;
  pageTermsSlug: string;
  pagePrivacySlug: string;
  /** نشانی صفحهٔ تماس ثابت است (/contact از روتینگ اصلی سایت می‌آید) — کلید برای هم‌خوانی ساختار */
  pageContactSlug: string;
  /** آیتم‌های منوی اصلی سایت — آرایهٔ JSON (مدیریت از پنل: صفحه اصلی ← منوی سایت)؛ خالی = پیش‌فرض */
  siteMenu: string;
  /** دکمه‌های کنار منو — JSON از MenuSideButtons (سفارشی‌سازی سایت ← منوی سایت)؛ خالی = پیش‌فرض‌ها */
  menuSideButtons: string;
  /** لاین پایانی فوتر (کنار کپی‌رایت) — خالی = نمایش داده نمی‌شود */
  footerTagline: string;
  /** آیکون کنار لاین پایانی فوتر — کلید از FOOTER_TAGLINE_ICONS؛ نامعتبر = کوه */
  footerTaglineIcon: string;
  /** پیکربندی ۴ ستون فوتر — آرایهٔ JSON (مدیریت از پنل: صفحه اصلی ← فوتر)؛ خالی = پیش‌فرض */
  footerConfig: string;
  /** ترجمه‌گر «خلاصه وضعیت هوا» — laratranslate یا google (تب هواشناسی پنل) */
  weatherTranslateProvider: string;
  /** پیکربندی هیرو صفحات — آرایهٔ JSON از {page, eyebrow, icon, title, subtitle, image, imageAlt}؛ خالی = پیش‌فرض‌ها */
  pageHeroes: string;
  /** صفحات ایستای دستی — آرایهٔ JSON از {id, title, slug, html}؛ خالی = هیچ صفحهٔ دستی‌ای نیست */
  customPages: string;
  /** شناسهٔ دسترسی ترجمه‌گر (Access Key ID) — هرگز به API عمومی نمی‌رود */
  weatherTranslateId: string;
  /** رمز ترجمه‌گر (Access Key Secret) — هرگز به API عمومی/کلاینت نمی‌رود */
  weatherTranslateSecret: string;
  /** کلیدهای ۲–۴ Lara (پشتیبان/لودبالانسر) — آرایهٔ JSON از {id, secret}؛ خالی = فقط کلید ۱ */
  weatherTranslateKeys: string;
  /** پیکربندی «نمایش آب و هوا» (تب هواشناسی پنل) — JSON از WeatherDisplayConfig */
  weatherDisplay: string;
  /** سیاست‌های عمومی سئو (تنظیمات سایت ← SEO) — JSON از SeoPolicy؛ خالی = پیش‌فرض‌ها */
  seoPolicy: string;
  /** محتوای سفارشی robots.txt — خالی = فایل پیش‌فرض خودکار (با خط Sitemap) */
  robotsTxt: string;
  /** چکیدهٔ صفحات ایستا — توضیح خلاصه و fallback توضیحات متا */
  pageAboutExcerpt: string;
  pageTermsExcerpt: string;
  pagePrivacyExcerpt: string;
  /** چکیدهٔ صفحهٔ تماس — fallback توضیحات متا */
  pageContactExcerpt: string;
  /** تنظیمات صفحهٔ عمومی گالری تصاویر (/gallery) — JSON از GalleryPageConfig */
  galleryPageConfig: string;
}

export const SITE_SETTINGS_DEFAULTS: SiteSettings = {
  clubName: "آلپ نوردان تهران",
  clubShortName: "آلپ نوردان",
  slogan: "به بلندای آرزوها صعود کن",
  logo: "/logo.svg",
  favicon: "/favicon.svg",
  supervisorName: "سید آرمین دریاباری",
  phone: "0916279454",
  email: "info@alpnavardan.ir",
  address: "تهران، سالن ورزش‌های کوهستانی آلپ نوردان",
  workingHours: "شنبه تا پنجشنبه، ۹ تا ۱۸",
  whatsapp: "https://wa.me/98916279454",
  telegram: "https://t.me/alpnavardan",
  instagram: "https://instagram.com/alpnavardan",
  bale: "",
  otherSocials: "",
  footerDescription:
    "آلپ نوردان تهران، گروه کوهنوردی و طبیعت‌گردی ایران است؛ کنار شما در مسیرها، از پای کوه تا قله.",
  copyright: "© {year} آلپ نوردان تهران — تمامی حقوق محفوظ است.",
  seoTitle: "آلپ نوردان تهران | به بلندای آرزوها صعود کن",
  // قالب عنوان نمایشی — پیش‌فرض: «{نام کامل گروه} | {عنوان صفحه}» که همان نمایش همیشگی است
  seoTitleMode: "full-first",
  seoDescription:
    "گروه کوهنوردی و طبیعت‌گردی آلپ نوردان تهران — برنامه‌های صعود قله، آموزش کوهنوردی و سفرهای طبیعت‌گردی در سراسر ایران.",
  domain: "alpnavardan.ir",
  // مقالهٔ هدر صفحهٔ مقالات — اسلاگ تک‌مقاله‌ای که بالای فهرست و بزرگ رندر می‌شود
  articleHeader: "",
  // گزارش پین‌شدهٔ صفحهٔ گزارش سفرها — ابتدای فهرست می‌آید
  reportHeader: "",
  // برنامه‌های پین‌شده — حداکثر ۳ اسلاگ (آرایهٔ JSON)؛ ابتدای فهرست برنامه‌ها + نشان پین روی کارت
  pinnedPrograms: "[]",
  // محتوای صفحات ایستا — ادیتور پنل ادمین؛ خالی = متن پیش‌فرض (PAGE_SEEDS)
  pageAbout: "",
  pageTerms: "",
  pagePrivacy: "",
  // محتوای صفحهٔ تماس (پرسش‌های پرتکرار) — خالی = متن پیش‌فرض
  pageContact: "",
  // نشانی صفحات ایستا — پیش‌فرض همان مسیرهای همیشگی سایت (تماس همیشه /contact است)
  pageAboutSlug: "about",
  pageTermsSlug: "terms",
  pagePrivacySlug: "privacy",
  pageContactSlug: "contact",
  // منوی اصلی سایت — خالی یعنی همان ۹ آیتم پیش‌فرض (DEFAULT_SITE_MENU)
  siteMenu: "",
  // دکمه‌های کنار منو — JSON؛ خالی یعنی پیش‌فرض‌ها (جستجو خاموش، تم روشن، علاقه‌مندی روشن)
  menuSideButtons: "",
  // لاین پایانی فوتر — همان شعار همیشگی؛ از پنل: صفحه اصلی ← فوتر ← متن‌های پایانی
  footerTagline: "به بلندای آرزوها صعود کن",
  // آیکون کنار لاین پایانی فوتر — پیش‌فرض کوه
  footerTaglineIcon: "mountain",
  // پیکربندی ۴ ستون فوتر — خالی یعنی همان چیدمان پیش‌فرض (DEFAULT_FOOTER_CONFIG)
  footerConfig: "",
  // سیستم ترجمهٔ «خلاصه وضعیت هوا» (تب هواشناسی پنل) — پیش‌فرض: گوگل (خودکار مرورگر).
  // مدارک واقعی در DB نشسته‌اند (اسکریپت scripts/seed-weather-translate.ts) و به‌عنوان
  // پشتیبان در .env (WEATHER_TRANSLATE_ID/SECRET) هم هستند — عمداً در سورس خالی‌اند
  // تا Secret در باندل کلاینت/API عمومی لو نرود.
  weatherTranslateProvider: "google",
  weatherTranslateId: "",
  weatherTranslateSecret: "",
  // کلیدهای ۲–۴ Lara — عمداً در سورس خالی؛ از پنل (تب هواشناسی) پر می‌شوند
  weatherTranslateKeys: "",
  // پیکربندی «نمایش آب و هوا» — JSON؛ خالی = پیش‌فرض‌ها (همه Open-Meteo + کش ۴ ساعته)
  // (تعریف DEFAULT_WEATHER_DISPLAY_CONFIG پایین‌تر است — پارسر parseWeatherDisplay خالی را پیش‌فرض می‌گیرد)
  weatherDisplay: "",
  // هیرو صفحات — خالی یعنی همهٔ صفحات با پیش‌فرض‌های PAGE_HERO_DEFS رندر می‌شوند
  pageHeroes: "",
  // صفحات ایستای دستی (مقالات/صفحات ← افزودن صفحهٔ جدید) — پیش‌فرض خالی
  customPages: "",
  // سیاست‌های عمومی سئو — خالی = همهٔ محتواهای منتشرشده ایندکس و در Sitemap (JSON از SeoPolicy)
  seoPolicy: "",
  // robots.txt سفارشی — خالی = تولید خودکار پیش‌فرض؛ ویرایش از تنظیمات سایت ← SEO ← Robots.txt
  robotsTxt: "",
  // چکیدهٔ صفحات ایستا — در فرم جدید صفحات ویرایش می‌شود؛ fallback توضیحات متا
  pageAboutExcerpt: "",
  pageTermsExcerpt: "",
  pagePrivacyExcerpt: "",
  pageContactExcerpt: "",
  // تنظیمات صفحهٔ گالری تصاویر — خالی = پیش‌فرض‌های DEFAULT_GALLERY_PAGE_CONFIG
  galleryPageConfig: "",
};

/** کلیدهای مجاز آیکون لاین پایانی فوتر — کامپوننت‌ها در footer.tsx نگه داشته می‌شوند */
export const FOOTER_TAGLINE_ICON_KEYS = [
  "mountain",
  "flag",
  "compass",
  "sunrise",
  "footprints",
  "tent",
] as const;

export type FooterTaglineIconKey = (typeof FOOTER_TAGLINE_ICON_KEYS)[number];

/** برچسب فارسی هر آیکون — برای پیکر آدمین */
export const FOOTER_TAGLINE_ICON_LABELS: Record<FooterTaglineIconKey, string> = {
  mountain: "کوه",
  flag: "پرچم قله",
  compass: "قطب‌نما",
  sunrise: "طلوع",
  footprints: "ردپا",
  tent: "چادر",
};

/** نرمال‌سازی کلید آیکون — نامعتبر/خالی = کوه */
export function footerTaglineIconKey(raw: string | undefined | null): FooterTaglineIconKey {
  const k = (raw ?? "").trim();
  return (FOOTER_TAGLINE_ICON_KEYS as readonly string[]).includes(k)
    ? (k as FooterTaglineIconKey)
    : "mountain";
}

/** Keys the admin UI may write (guards against arbitrary row injection). */
export const SITE_SETTING_KEYS = Object.keys(SITE_SETTINGS_DEFAULTS) as (keyof SiteSettings)[];

/** کلیدهای محرمانه — هرگز از API عمومی/به سمت کلاینت نمی‌روند (فقط پنل ادمین). */
const PRIVATE_SETTING_KEYS: (keyof SiteSettings)[] = [
  "weatherTranslateId",
  "weatherTranslateSecret",
  "weatherTranslateKeys",
];

/* ── کلیدهای ۲–۴ Lara (لودبالانسر ترجمه‌گر) ── */

/** یک جفت مدارک Lara — ID + Secret؛ هر دو باید پُر باشند تا کلید معتبر باشد. */
export interface WeatherTranslateKeyPair {
  id: string;
  secret: string;
}

/** حداکثر جفت مدارک Lara که لودبالانسر استفاده می‌کند (کلید ۱ در فیلدهای جدا است). */
export const WEATHER_TRANSLATE_MAX_KEYS = 4;

/**
 * پارس آرایهٔ JSON کلیدهای ۲–۴ — tolerant؛ دادهٔ خراب = فقط کلید ۱.
 * همیشه آرایه‌ای به طول ثابتِ ۳ برمی‌گرداند (جفت‌های خالی = "") تا UI پایدار بماند.
 */
export function parseWeatherTranslateKeys(raw: string | undefined | null): WeatherTranslateKeyPair[] {
  const out: WeatherTranslateKeyPair[] = [];
  try {
    const v = JSON.parse(raw ?? "");
    if (Array.isArray(v)) {
      for (const e of v.slice(0, WEATHER_TRANSLATE_MAX_KEYS - 1)) {
        const r = (e ?? {}) as Record<string, unknown>;
        out.push({
          id: typeof r.id === "string" ? r.id.trim() : "",
          secret: typeof r.secret === "string" ? r.secret.trim() : "",
        });
      }
    }
  } catch {
    /* JSON خراب → فقط کلید ۱ */
  }
  while (out.length < WEATHER_TRANSLATE_MAX_KEYS - 1) out.push({ id: "", secret: "" });
  return out;
}

/* ── نمایش آب و هوا (تب هواشناسی پنل) — ارائه‌دهندهٔ واحد بر اساس مخاطب ──
 * سرویس‌دهنده فقط یکبار و در باکس «نوع نمایش آب و هوا» انتخاب می‌شود: یکی برای
 * میهمانان (پیش‌فرض Open-Meteo) و یکی برای اعضای وارد‌شده (پیش‌فرض کرولر
 * mountain-forecast). همهٔ باکس‌های سایت (پنجرهٔ صعود صفحهٔ اصلی، باکس وضعیت
 * هوای صفحهٔ قله/برنامه، کارت‌های جدولی، کرول خودکار و گیت سرور) از همین
 * انتخاب پیروی می‌کنند. «mountain-forecast» یعنی کرولر مستقیم همان سایت —
 * با کش خودکار زمان‌بندی‌شده و بدون ترجمهٔ حین کرول (ترجمه فقط هنگام نمایش
 * برای کاربر انجام می‌شود). */

export type WeatherDisplayProvider = "open-meteo" | "openweathermap" | "meteosource" | "mountain-forecast";

/** گزینه‌های ارائه‌دهنده — به همان ترتیب نمایش در پنل. */
export const WEATHER_DISPLAY_PROVIDERS: { value: WeatherDisplayProvider; label: string; hint: string }[] = [
  { value: "open-meteo", label: "Open-Meteo — API رایگان (بدون کلید)", hint: "پیش‌فرض؛ پیش‌بینی زندهٔ نقطه‌ای" },
  { value: "openweathermap", label: "OpenWeatherMap — API (نیازمند کلید)", hint: "کلید از «تنظیمات ← هواشناسی ← کلیدهای API»" },
  { value: "meteosource", label: "MeteoSource — API (نیازمند کلید)", hint: "کلید از «تنظیمات ← هواشناسی ← کلیدهای API»" },
  {
    value: "mountain-forecast",
    label: "mountain-forecast — کرولر مستقیم (کش خودکار)",
    hint: "جدول دقیق ۶ روزه با کرول خودکار زمان‌بندی‌شده — بدون API",
  },
];

export interface WeatherDisplayConfig {
  /** مرجع واحدِ انتخاب سرویس‌دهنده — بر اساس وضعیت ورود کاربر */
  audience: {
    /** میهمان (بدون حساب کاربری) — پیش‌فرض Open-Meteo */
    guest: WeatherDisplayProvider;
    /** عضو وارد‌شده — پیش‌فرض کرولر mountain-forecast */
    member: WeatherDisplayProvider;
  };
  /** پنجرهٔ صعود (صفحهٔ اصلی) — قله‌ها از بخش‌های صفحهٔ اصلی؛ فقط بازهٔ کش کرولر */
  home: { cacheHours: number };
  /** باکس وضعیت آب و هوا (صفحهٔ قله و برنامه) — نمای پیش‌فرض تب‌ها */
  detail: { defaultView: "precise" | "general" };
}

export const DEFAULT_WEATHER_DISPLAY_CONFIG: WeatherDisplayConfig = {
  audience: { guest: "open-meteo", member: "mountain-forecast" },
  home: { cacheHours: 4 },
  detail: { defaultView: "precise" },
};

/** بازهٔ کش معتبر — ۱ تا ۱۶۸ ساعت */
export function clampWeatherDisplayCacheHours(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 168) return 4;
  return n;
}

function parseDisplayProvider(raw: unknown): WeatherDisplayProvider {
  return raw === "openweathermap" || raw === "meteosource" || raw === "mountain-forecast"
    ? raw
    : "open-meteo";
}

/** ارائه‌دهندهٔ مؤثر — تنها مرجعِ انتخاب سرویس‌دهنده در کل سایت (کلاینت و سرور). */
export function effectiveWeatherProvider(cfg: WeatherDisplayConfig, isMember: boolean): WeatherDisplayProvider {
  return isMember ? cfg.audience.member : cfg.audience.guest;
}

/** میهمان اجازهٔ دیدن دادهٔ دقیق (کش mountain-forecast) را دارد؟ */
export function guestMaySeePrecise(cfg: WeatherDisplayConfig): boolean {
  return cfg.audience.guest === "mountain-forecast";
}

/** نگاشت به پارامتر `provider` در /api/weather — کرولر به Open-Meteo برمی‌گردد. */
export function weatherApiProvider(p: WeatherDisplayProvider): "open-meteo" | "openweathermap" | "meteosource" {
  return p === "openweathermap" || p === "meteosource" ? p : "open-meteo";
}

/** پارس tolerant پیکربندی «نمایش آب و هوا» — دادهٔ خراب/قدیمی = پیش‌فرضها. */
export function parseWeatherDisplay(raw: string | undefined | null): WeatherDisplayConfig {
  let o: Record<string, unknown> = {};
  try {
    const v = JSON.parse(raw ?? "");
    if (v && typeof v === "object") o = v as Record<string, unknown>;
  } catch {
    /* JSON خراب → پیش‌فرض */
  }
  const au = (o.audience && typeof o.audience === "object" ? o.audience : null) as Record<string, unknown> | null;
  const home = (o.home && typeof o.home === "object" ? o.home : {}) as Record<string, unknown>;
  const detail = (o.detail && typeof o.detail === "object" ? o.detail : {}) as Record<string, unknown>;
  // «precise.defaultView» در نسخهٔ قدیمی اینجا ذخیره می‌شد — برای سازگاری خوانده می‌شود
  const precise = (o.precise && typeof o.precise === "object" ? o.precise : {}) as Record<string, unknown>;
  const legacyView = detail.defaultView ?? precise.defaultView;
  return {
    // تنظیمات قدیمی (بدون audience) همان رفتار قبلی را حفظ می‌کنند:
    // میهمان Open-Meteo / عضو کرولر mountain-forecast
    audience: au
      ? { guest: parseDisplayProvider(au.guest), member: parseDisplayProvider(au.member) }
      : { ...DEFAULT_WEATHER_DISPLAY_CONFIG.audience },
    home: { cacheHours: clampWeatherDisplayCacheHours(home.cacheHours) },
    detail: { defaultView: legacyView === "general" ? "general" : "precise" },
  };
}

/** نسخهٔ امن تنظیمات برای API عمومی — مدارک ترجمه‌گر حذف می‌شود. */
export function publicSiteSettings(s: SiteSettings): SiteSettings {
  const out = { ...s };
  for (const k of PRIVATE_SETTING_KEYS) delete (out as Record<string, unknown>)[k];
  return out;
}

/* ── عنوان نمایشی سایت (تب SEO) — قالب‌های آمادهٔ عنوان صفحات ──
 * نام کامل گروه و نام کوتاه از تب «هویت برند» همان تنظیمات می‌آیند و
 * پیش‌نمایش هر گزینه با همین مقادیر زنده در لیست کشویی پنل رندر می‌شود. */

export type SeoTitleMode =
  /** {نام کامل گروه} | {عنوان صفحه} — نمایش همیشگی */
  | "full-first"
  /** {عنوان صفحه} | {نام کامل گروه} */
  | "page-first-full"
  /** {عنوان صفحه} — بدون نام گروه */
  | "page-only"
  /** {نام کوتاه گروه} | {عنوان صفحه} */
  | "short-first"
  /** {عنوان صفحه} | {نام کوتاه گروه} */
  | "page-first-short";

/** گزینه‌های منوی آبشاری «عنوان نمایشی سایت» — به همان ترتیب نمایش در پنل. */
export const SEO_TITLE_MODES: { key: SeoTitleMode; label: string }[] = [
  { key: "full-first", label: "{نام کامل گروه} | {عنوان صفحه}" },
  { key: "page-first-full", label: "{عنوان صفحه} | {نام کامل گروه}" },
  { key: "page-only", label: "{عنوان صفحه}" },
  { key: "short-first", label: "{نام کوتاه گروه} | {عنوان صفحه}" },
  { key: "page-first-short", label: "{عنوان صفحه} | {نام کوتاه گروه}" },
];

const SEO_TITLE_MODE_KEYS: readonly string[] = SEO_TITLE_MODES.map((m) => m.key);

/** نرمال‌سازی قالب انتخابی — نامعتبر/خالی = حالت پیش‌فرض «نام کامل | صفحه». */
export function seoTitleModeKey(raw: string | undefined | null): SeoTitleMode {
  const k = (raw ?? "").trim();
  return (SEO_TITLE_MODE_KEYS.includes(k) ? k : "full-first") as SeoTitleMode;
}

/**
 * عنوان نمایشی هر صفحه بر اساس قالب انتخاب‌شده در پنل (خواستهٔ کاربر:
 * «از اینجا بشه تغییرش داد و اثر داشته باشه»).
 *  - عنوان صفحهٔ خالی (صفحهٔ اصلی) → جای «عنوان صفحه» شعار گروه می‌نشیند تا
 *    عنوان خانه مثل همیشه «آلپ نوردان تهران | به بلندای آرزوها صعود کن» بماند
 *    (و در حالت «فقط عنوان صفحه»، نام گروه نمایش داده شود).
 */
export function formatSeoTitle(
  s: Pick<SiteSettings, "clubName" | "clubShortName" | "slogan" | "seoTitleMode">,
  pageTitle: string
): string {
  const brand = s.clubName.trim() || SITE_SETTINGS_DEFAULTS.clubName;
  const short = s.clubShortName.trim() || brand;
  const slogan = s.slogan.trim() || SITE_SETTINGS_DEFAULTS.slogan;
  const page = pageTitle.trim();
  const mode = seoTitleModeKey(s.seoTitleMode);
  if (!page) {
    switch (mode) {
      case "page-first-full":
        return `${slogan} | ${brand}`;
      case "page-first-short":
        return `${slogan} | ${short}`;
      case "page-only":
        return brand;
      case "short-first":
        return `${short} | ${slogan}`;
      case "full-first":
      default:
        return `${brand} | ${slogan}`;
    }
  }
  switch (mode) {
    case "page-first-full":
      return `${page} | ${brand}`;
    case "page-first-short":
      return `${page} | ${short}`;
    case "page-only":
      return page;
    case "short-first":
      return `${short} | ${page}`;
    case "full-first":
    default:
      return `${brand} | ${page}`;
  }
}

/** آیتم منوی اصلی سایت — حداکثر یک سطح زیرمنو (زیرمنو خودش فرزند ندارد). */
export interface SiteMenuChild {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
}

export interface SiteMenuItem extends SiteMenuChild {
  children: SiteMenuChild[];
}

/** ۸ آیتم پیش‌فرض منو — ناوبری اصلی سایت. */
export const DEFAULT_SITE_MENU: SiteMenuItem[] = [
  { id: "home", label: "صفحه اصلی", href: "/", enabled: true, children: [] },
  { id: "programs", label: "برنامه‌ها", href: "/programs", enabled: true, children: [] },
  { id: "peaks", label: "قله‌ها", href: "/peaks", enabled: true, children: [] },
  { id: "reports", label: "گزارش سفرها", href: "/reports", enabled: true, children: [] },
  { id: "articles", label: "مقالات", href: "/articles", enabled: true, children: [] },
  { id: "gallery", label: "گالری تصاویر", href: "/gallery", enabled: true, children: [] },
  { id: "about", label: "درباره ما", href: "/about", enabled: true, children: [] },
  { id: "contact", label: "تماس", href: "/contact", enabled: true, children: [] },
];

function sanitizeMenuChild(raw: unknown): { id: string; label: string; href: string; enabled: boolean } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const label = String(r.label ?? "").trim();
  if (!label) return null;
  return {
    id: String(r.id ?? "").trim() || `m-${Math.random().toString(36).slice(2, 10)}`,
    label,
    href: String(r.href ?? "").trim() || "/",
    enabled: r.enabled !== false,
  };
}

/** Parse the site-menu setting — tolerant of bad data; empty/invalid = defaults. */
export function parseSiteMenu(raw: string | undefined | null): SiteMenuItem[] {
  try {
    const v = JSON.parse(raw ?? "");
    if (!Array.isArray(v) || v.length === 0) return DEFAULT_SITE_MENU;
    const items: SiteMenuItem[] = [];
    for (const entry of v) {
      const base = sanitizeMenuChild(entry);
      if (!base) continue;
      const kids: SiteMenuChild[] = [];
      const rawKids = (entry as Record<string, unknown>)?.children;
      if (Array.isArray(rawKids)) {
        for (const k of rawKids.slice(0, 20)) {
          const child = sanitizeMenuChild(k);
          if (child) kids.push(child);
        }
      }
      items.push({ ...base, children: kids });
    }
    return items.length > 0 ? items : DEFAULT_SITE_MENU;
  } catch {
    return DEFAULT_SITE_MENU;
  }
}

/* ── دکمه‌های کنار منو (سفارشی‌سازی سایت ← منوی سایت) ── */

/** سه دکمهٔ آیکنی کنار نوار منو — هرکدام از پنل قابل خاموش‌کردن است. */
export interface MenuSideButtons {
  /** آیکون جستجو در نوار منو — پیش‌فرض غیرفعال */
  search: boolean;
  /** آیکون تم روز/شب — پیش‌فرض فعال */
  theme: boolean;
  /** آیکون علاقه‌مندی‌ها — پیش‌فرض فعال؛ خاموش = نشان قلب همهٔ کارت‌های سایت هم مخفی می‌شود */
  favorites: boolean;
}

/** پیش‌فرض‌های دکمه‌های کنار منو — خواستهٔ کاربر: جستجو خاموش، تم و علاقه‌مندی روشن. */
export const DEFAULT_MENU_SIDE_BUTTONS: MenuSideButtons = {
  search: false,
  theme: true,
  favorites: true,
};

/** پارس تنظیم دکمه‌های کنار منو — tolerant؛ خالی/خراب = پیش‌فرض‌ها. */
export function parseMenuSideButtons(raw: string | undefined | null): MenuSideButtons {
  try {
    const v = JSON.parse(raw ?? "") as Record<string, unknown>;
    if (!v || typeof v !== "object") return { ...DEFAULT_MENU_SIDE_BUTTONS };
    return {
      search: typeof v.search === "boolean" ? v.search : DEFAULT_MENU_SIDE_BUTTONS.search,
      theme: typeof v.theme === "boolean" ? v.theme : DEFAULT_MENU_SIDE_BUTTONS.theme,
      favorites: typeof v.favorites === "boolean" ? v.favorites : DEFAULT_MENU_SIDE_BUTTONS.favorites,
    };
  } catch {
    return { ...DEFAULT_MENU_SIDE_BUTTONS };
  }
}

/* ── فوتر — پیکربندی ۴ ستون (مدیریت از پنل: صفحه اصلی ← فوتر) ── */

/** کلید شبکه‌های اجتماعی فوتر — لینک‌ها از تنظیمات سایت ← شبکه‌های اجتماعی خوانده می‌شوند */
export type FooterSocialKey = "instagram" | "telegram" | "whatsapp" | "bale" | "other";

export const FOOTER_SOCIAL_KEYS: FooterSocialKey[] = ["instagram", "telegram", "whatsapp", "bale", "other"];

/** ستون اول — لوگو، عنوان، متن معرفی (مشترک با تنظیمات سایت) و آیکون شبکه‌های اجتماعی */
export interface FooterAboutColumn {
  id: "about";
  enabled: boolean;
  /** نمایش لوگوی سایت (لوگو از تنظیمات سایت ← هویت برند) */
  showLogo: boolean;
  /** نمایش عنوان کنار لوگو */
  showTitle: boolean;
  /** عنوان کنار لوگو — خالی = نام گروه از تنظیمات سایت */
  title: string;
  /** کلید شبکه‌هایی که آیکونشان در فوتر نمایش داده می‌شود */
  socials: FooterSocialKey[];
}

/** یک لینک ستون‌های فهرستی فوتر */
export interface FooterLinkItem {
  id: string;
  label: string;
  href: string;
}

/** ستون دوم (دسترسی سریع) و سوم (خدمات ما) — فهرست لینک با عنوان قابل ویرایش */
export interface FooterLinksColumn {
  id: "quick" | "services";
  enabled: boolean;
  title: string;
  links: FooterLinkItem[];
}

/** کلیدهای سطرهای تماس — مقدار خالی = همان مقدار تنظیمات سایت */
export type FooterContactKey = "address" | "phone" | "email" | "domain" | "hours";

export const FOOTER_CONTACT_KEYS: FooterContactKey[] = ["address", "phone", "email", "domain", "hours"];

/* ── اعتبارسنجی شمارهٔ تماس ایران ──
 * شمارهٔ ناقص (مثلاً ۱۰ رقمی به‌جای ۱۱) قبلاً بی‌هشدار ذخیره می‌شد و در
 * فوتر هم لینک tel: و واتس‌اپِ خراب می‌ساخت. */

/** شمارهٔ تماس معتبر ایران؟ — موبایل ۰۹XXXXXXXXX یا ثابت ۰ + کد شهر + ۸ رقم */
export function isValidIranPhone(raw: string | undefined | null): boolean {
  const v = (raw ?? "").replace(/[\s()\u2013\u2014-]/g, "");
  if (!v) return false;
  return /^09\d{9}$/.test(v) || /^0[1-8]\d{9}$/.test(v);
}

/** پیام خطای فارسیِ شمارهٔ نامعتبر — برای هشدار فیلد شماره در پنل */
export function iranPhoneProblem(raw: string | undefined | null): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  if (isValidIranPhone(v)) return "";
  const digits = v.replace(/\D/g, "");
  if (digits.length < 11) {
    return `شماره ناقص است — ${toFaDigits(digits.length)} رقم وارد شده؛ موبایل ایران ۱۱ رقم است (مثل ۰۹۱۲۳۴۵۶۷۸۹).`;
  }
  if (digits.length > 11) {
    return `شماره طولانی است — ${toFaDigits(digits.length)} رقم وارد شده؛ موبایل ایران ۱۱ رقم است.`;
  }
  return "شماره با فرمت درست ایران شروع نمی‌شود — موبایل با ۰۹ و ثابت با کد شهر (مثل ۰۲۱) شروع می‌شود.";
}

/** شمارهٔ واتس‌اپ را از لینک بیرون می‌کشد — https://wa.me/989123456789 → 09123456789
 *  شمارهٔ ناقص هم بیرون می‌آید (تا در اعتبارسنجی رد شود): wa.me/98916279454 → 0916279454 */
export function waNumberFrom(raw: string | undefined | null): string {
  const v = (raw ?? "").trim();
  const m = v.match(/(?:wa\.me|api\.whatsapp\.com)\/(?:send\/?\?)?(?:phone=)?\+?(\d{6,15})/);
  if (!m) return "";
  let digits = m[1];
  if (digits.startsWith("98")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  return `0${digits}`;
}

/**
 * لینک واتس‌اپ قابل نمایش است؟ — لینک‌های شماره‌دار فقط وقتی معتبرند که
 * شماره‌شان کامل باشد (لینک ناقص به چتِ شمارهٔ ناموجود می‌رود). لینک‌های
 * بی‌شماره (دعوت گروهی chat.whatsapp.com و…) قابل بررسی نیستند → معتبر.
 */
export function whatsappHrefUsable(raw: string | undefined | null): boolean {
  const v = (raw ?? "").trim();
  if (!/^https?:\/\//.test(v)) return false;
  if (!/(?:wa\.me|api\.whatsapp\.com)/.test(v)) return true; // لینک گروهی/کнула
  const num = waNumberFrom(v);
  return num ? isValidIranPhone(num) : true;
}

/** تبدیل ارقام لاتین به فارسی برای پیام‌های هشدار پنل */
function toFaDigits(n: number | string): string {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

/** ستون چهارم — تماس با ما؛ هر سطر جداگانه قابل مخفی‌شدن است */
export interface FooterContactColumn {
  id: "contact";
  enabled: boolean;
  title: string;
  rows: { key: FooterContactKey; enabled: boolean; value: string }[];
}

export type FooterColumn = FooterAboutColumn | FooterLinksColumn | FooterContactColumn;

export interface FooterConfig {
  columns: FooterColumn[];
}

/** لینک‌های پیش‌فرض ستون «دسترسی سریع» — همان فهرست همیشگی فوتر */
export const DEFAULT_FOOTER_QUICK_LINKS: FooterLinkItem[] = [
  { id: "home", label: "صفحه اصلی", href: "/" },
  { id: "programs", label: "برنامه‌ها", href: "/programs" },
  { id: "calendar", label: "تقویم برنامه سفر", href: "/programs/calendar" },
  { id: "peaks", label: "قله‌ها", href: "/peaks" },
  { id: "articles", label: "مقالات", href: "/articles" },
  { id: "gallery", label: "گالری تصاویر", href: "/gallery" },
  { id: "about", label: "درباره ما", href: "/about" },
];

/** لینک‌های پیش‌فرض ستون «خدمات ما» */
export const DEFAULT_FOOTER_SERVICES: FooterLinkItem[] = [
  { id: "service-programs", label: "برنامه‌های صعود", href: "/programs" },
  { id: "service-school", label: "مدرسه کوهنوردی", href: "/programs" },
  { id: "service-rental", label: "اجاره تجهیزات", href: "/programs" },
  { id: "service-guide", label: "مشاوره مسیر", href: "/programs" },
];

/** چیدمان پیش‌فرض فوتر — همان نمایش قدیمی، پیش از هر ذخیرهٔ دستی */
export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  columns: [
    { id: "about", enabled: true, showLogo: true, showTitle: true, title: "", socials: [...FOOTER_SOCIAL_KEYS] },
    { id: "quick", enabled: true, title: "دسترسی سریع", links: DEFAULT_FOOTER_QUICK_LINKS.map((l) => ({ ...l })) },
    { id: "services", enabled: true, title: "خدمات ما", links: DEFAULT_FOOTER_SERVICES.map((l) => ({ ...l })) },
    {
      id: "contact",
      enabled: true,
      title: "تماس با ما",
      rows: FOOTER_CONTACT_KEYS.map((key) => ({ key, enabled: true, value: "" })),
    },
  ],
};

/** بازسازی کامل از پیش‌فرض (کپی جدا تا تغییر state به پیش‌فرض برنگردد) */
function cloneFooterColumn(id: FooterColumn["id"]): FooterColumn {
  const base = DEFAULT_FOOTER_CONFIG.columns.find((c) => c.id === id) as FooterColumn;
  return JSON.parse(JSON.stringify(base)) as FooterColumn;
}

const FOOTER_COLUMN_IDS: FooterColumn["id"][] = ["about", "quick", "services", "contact"];

const newFooterId = () =>
  typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `f-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function sanitizeFooterLinks(rawLinks: unknown): FooterLinkItem[] {
  const out: FooterLinkItem[] = [];
  if (!Array.isArray(rawLinks)) return out;
  for (const e of rawLinks.slice(0, 30)) {
    if (!e || typeof e !== "object") continue;
    const label = String((e as Record<string, unknown>).label ?? "").trim();
    if (!label) continue;
    const id = String((e as Record<string, unknown>).id ?? "").trim();
    out.push({
      id: id || newFooterId(),
      label,
      href: String((e as Record<string, unknown>).href ?? "").trim(),
    });
  }
  return out;
}

/**
 * Parse the footer-columns setting — tolerant of bad data; empty/invalid = defaults.
 * ترتیب ذخیره‌شدهٔ ستون‌ها حفظ می‌شود؛ ستون گمشده از پیش‌فرض جایش را پر می‌کند.
 */
export function parseFooterConfig(raw: string | undefined | null): FooterConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "");
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_FOOTER_CONFIG)) as FooterConfig;
  }
  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as Record<string, unknown> | null)?.columns)
      ? ((parsed as { columns: unknown[] }).columns)
      : null;
  if (!arr) return JSON.parse(JSON.stringify(DEFAULT_FOOTER_CONFIG)) as FooterConfig;

  const columns: FooterColumn[] = [];
  const seen = new Set<string>();
  for (const entry of arr) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    const id = r.id;
    if (typeof id !== "string" || seen.has(id) || !FOOTER_COLUMN_IDS.includes(id as FooterColumn["id"])) continue;
    seen.add(id);
    if (id === "about") {
      const col = cloneFooterColumn("about") as FooterAboutColumn;
      col.enabled = r.enabled !== false;
      col.showLogo = r.showLogo !== false;
      col.showTitle = r.showTitle !== false;
      col.title = typeof r.title === "string" ? r.title : "";
      const socialsRaw: unknown = r.socials;
      col.socials = Array.isArray(socialsRaw)
        ? FOOTER_SOCIAL_KEYS.filter((k) => (socialsRaw as unknown[]).includes(k))
        : [...FOOTER_SOCIAL_KEYS];
      columns.push(col);
    } else if (id === "quick" || id === "services") {
      const col = cloneFooterColumn(id) as FooterLinksColumn;
      const fallbackTitle = id === "quick" ? "دسترسی سریع" : "خدمات ما";
      col.enabled = r.enabled !== false;
      col.title = typeof r.title === "string" && r.title.trim() ? r.title.trim() : fallbackTitle;
      col.links = sanitizeFooterLinks(r.links);
      columns.push(col);
    } else {
      const col = cloneFooterColumn("contact") as FooterContactColumn;
      col.enabled = r.enabled !== false;
      col.title = typeof r.title === "string" && r.title.trim() ? r.title.trim() : "تماس با ما";
      const rowsRaw = Array.isArray(r.rows) ? r.rows : [];
      const rowMap = new Map<string, Record<string, unknown>>();
      for (const row of rowsRaw) {
        if (row && typeof row === "object" && typeof (row as Record<string, unknown>).key === "string") {
          rowMap.set((row as Record<string, unknown>).key as string, row as Record<string, unknown>);
        }
      }
      col.rows = FOOTER_CONTACT_KEYS.map((key) => {
        const row = rowMap.get(key);
        if (!row) return { key, enabled: true, value: "" };
        return {
          key,
          enabled: row.enabled !== false,
          value: typeof row.value === "string" ? row.value : "",
        };
      });
      columns.push(col);
    }
  }
  // ستون‌های غایب در دادهٔ ذخیره‌شده — از پیش‌فرض
  for (const id of FOOTER_COLUMN_IDS) {
    if (!seen.has(id)) columns.push(cloneFooterColumn(id));
  }
  return { columns };
}

/** حداکثر برنامه‌های پین‌شدنی */
export const MAX_PINNED_PROGRAMS = 3;

/** Parse the pinned-programs setting (JSON slug array, capped) — tolerant of bad data. */
export function parsePinnedPrograms(raw: string | undefined | null): string[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((s): s is string => typeof s === "string" && s.length > 0).slice(0, MAX_PINNED_PROGRAMS);
  } catch {
    return [];
  }
}

/** مسیرهای رزروشدهٔ سطح اول سایت — اسلاگ صفحات ایستا نباید با آن‌ها تداخل کند (هماهنگ با روتینگ page.tsx نگه داشته شود) */
export const RESERVED_TOP_SLUGS = [
  "programs",
  "peaks",
  "reports",
  "articles",
  "gallery",
  "profile",
  "favorites",
  "contact",
  "admin",
  "cgpanel",
  "api",
] as const;

/** اسلاگ فعال صفحهٔ ایستا — خالی/نامعتبر = اسلاگ پیش‌فرض (about/terms/privacy) */
export function staticPageSlug(
  settings: Pick<SiteSettings, "pageAboutSlug" | "pageTermsSlug" | "pagePrivacySlug">,
  page: "about" | "terms" | "privacy"
): string {
  const key =
    page === "about" ? "pageAboutSlug" : page === "terms" ? "pageTermsSlug" : "pagePrivacySlug";
  const slug = (settings[key] ?? "").trim().replace(/^\/+|\/+$/g, "");
  // استاندارد اسلاگ سایت — فارسی و لاتین هر دو مجاز (sanitizeSlugUniversal)
  return sanitizeSlugUniversal(slug) || page;
}

/* ── هیرو صفحات — ساختار یکسان با هیرو «تقویم برنامه سفر» (خواستهٔ کاربر) ──
 * هر صفحهٔ اصلی یک آیتم اختیاری دارد: آیکون بالای عنوان، عنوان، زیرعنوان،
 * تصویر پس‌زمینه و Alt — هر فیلد خالی یعنی همان پیش‌فرض تعریف صفحه. */

/** یک پیکربندی هیرو برای یک صفحه (همهٔ فیلدها اختیاری — خالی = پیش‌فرض). */
export interface PageHeroItem {
  /** متن کوتاه بالای عنوان — داخل لیبل نیمه‌شفاف (مثلاً «بانک اطلاعات کوهستان») */
  eyebrow: string;
  icon: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  /** محدودهٔ برداشت تصویر برای نمایش هیرو — «X% Y%» (object-position)؛ خالی = پیش‌فرض سایت */
  imageFocus: string;
}

/** تعریف یک صفحهٔ صاحب‌هیرو — برچسب پنل + مسیر + مقادیر پیش‌فرض هیرو. */
export interface PageHeroDef {
  /** کلید ذخیره‌سازی — برای صفحات دستی «custom:{id}» است */
  key: string;
  label: string;
  href: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  icon: string;
  image: string;
  imageAlt: string;
}

/** تعریف صفحاتی که در پنل «هیرو صفحات» ویرایش می‌شوند — به همان ترتیب پنل. */
export function pageHeroDefs(
  settings: Pick<SiteSettings, "pageAboutSlug" | "pageTermsSlug" | "pagePrivacySlug">
): PageHeroDef[] {
  const about = staticPageSlug(settings, "about");
  const terms = staticPageSlug(settings, "terms");
  const privacy = staticPageSlug(settings, "privacy");
  return [
    {
      key: "programs",
      label: "برنامه‌ها",
      href: "/programs",
      eyebrow: "برنامه‌های صعود",
      title: "برنامه‌های صعود",
      subtitle: "با ما قله‌های ایران را فتح کنید",
      icon: "mountain",
      image: IMAGES.programs.sabalan,
      imageAlt: "کوهنوردان در مسیر صعود",
    },
    {
      key: "calendar",
      label: "تقویم سفرها",
      href: "/programs/calendar",
      eyebrow: "تقویم اعزام‌های گروه",
      title: "تقویم برنامه سفر",
      subtitle: "نگاهی ماهانه به اعزام‌های گروه — برنامه‌ریزی کنید و جای خود را رزرو کنید",
      icon: "calendar",
      image: IMAGES.calendarHero,
      imageAlt: "قله دماوند در سپیده‌دم",
    },
    {
      key: "reports",
      label: "گزارش سفرها",
      href: "/reports",
      eyebrow: "روایت‌های کوهستان",
      title: "گزارش سفرها",
      subtitle: "روایت‌های واقعی از کوهنوردی و طبیعت‌گردی، از قلم همراهان و سرپرستان",
      icon: "book-open",
      image: IMAGES.reports.alamkuhWinter,
      imageAlt: "گزارش صعود کوهستان",
    },
    {
      key: "peaks",
      label: "قله‌ها",
      href: "/peaks",
      eyebrow: "بانک اطلاعات کوهستان",
      title: "قله‌های ایران",
      subtitle: "شناسنامه، مسیرها و فصل مناسب صعود به بلندترین قله‌های کشور، در یک نگاه.",
      icon: "compass",
      image: IMAGES.peaks.damavand,
      imageAlt: "قله دماوند",
    },
    {
      key: "articles",
      label: "مقالات",
      href: "/articles",
      eyebrow: "دانش کوهستان",
      title: "مقالات آموزشی",
      subtitle: "دانش کوهستان، پیش از پا گذاشتن بر مسیر",
      icon: "newspaper",
      image: IMAGES.articles.layers,
      imageAlt: "آموزش کوهنوردی",
    },
    {
      key: "gallery",
      label: "گالری تصاویر",
      href: "/gallery",
      eyebrow: "قاب‌هایی از ارتفاع",
      title: "گالری تصاویر",
      subtitle: "لحظه‌هایی از ارتفاع، ثبت‌شده توسط همراهان",
      icon: "images",
      image: IMAGES.galleryHero,
      imageAlt: "گالری تصاویر کوهستان",
    },
    {
      key: "about",
      label: "درباره ما",
      href: `/${about}`,
      eyebrow: "معرفی گروه",
      title: "درباره ما",
      subtitle: "پانزده سال هم‌قدم، از پای کوه تا قله.",
      icon: "info",
      image: IMAGES.aboutHero,
      imageAlt: "اعضای گروه آلپ نوردان در مسیر",
    },
    {
      key: "contact",
      label: "تماس",
      href: "/contact",
      eyebrow: "ارتباط با ما",
      title: "تماس با ما",
      subtitle: "پاسخ‌گوی شما هستیم",
      icon: "phone",
      image: IMAGES.aboutHero,
      imageAlt: "تماس با گروه آلپ نوردان",
    },
    {
      key: "terms",
      label: "شرایط استفاده",
      href: `/${terms}`,
      eyebrow: "قوانین و مقررات",
      title: "شرایط استفاده",
      subtitle: "مقررات حاکم بر استفاده از وب‌سایت، عضویت و ثبت‌نام در برنامه‌های گروه",
      icon: "file-text",
      image: IMAGES.reports.damavandGroup,
      imageAlt: "قوانین و مقررات گروه",
    },
    {
      key: "privacy",
      label: "حریم خصوصی",
      href: `/${privacy}`,
      eyebrow: "اعتماد شما",
      title: "حریم خصوصی",
      subtitle: "شفافیت کامل دربارهٔ اطلاعاتی که جمع‌آوری می‌کنیم و چگونگی نگهداری آن‌ها",
      icon: "shield-check",
      image: IMAGES.reports.varzin,
      imageAlt: "حریم خصوصی کاربران",
    },
  ];
}

/** کلیدهای مجاز آیکون هیرو صفحات — برچسب فارسی برای پنل ادمین. */
export const PAGE_HERO_ICON_KEYS = [
  "mountain",
  "mountain-snow",
  "calendar",
  "book-open",
  "newspaper",
  "images",
  "info",
  "phone",
  "file-text",
  "shield-check",
  "flag",
  "compass",
  "tent",
  "sunrise",
  "footprints",
  "users",
] as const;

export type PageHeroIconKey = (typeof PAGE_HERO_ICON_KEYS)[number];

export const PAGE_HERO_ICON_LABELS: Record<PageHeroIconKey, string> = {
  mountain: "کوه",
  "mountain-snow": "قلهٔ برفی",
  calendar: "تقویم",
  "book-open": "کتاب باز",
  newspaper: "روزنامه",
  images: "تصاویر",
  info: "اطلاعات",
  phone: "تلفن",
  "file-text": "سند",
  "shield-check": "سپر",
  flag: "پرچم قله",
  compass: "قطب‌نما",
  tent: "چادر",
  sunrise: "طلوع",
  footprints: "ردپا",
  users: "اعضا",
};

/** نرمال‌سازی کلید آیکون هیرو — نامعتبر/خالی = کوه */
export function pageHeroIconKey(raw: string | undefined | null): PageHeroIconKey {
  const k = (raw ?? "").trim();
  return (PAGE_HERO_ICON_KEYS as readonly string[]).includes(k) ? (k as PageHeroIconKey) : "mountain";
}

/** حداکثر طول مجاز فیلدهای متنی هیرو */
const HERO_FIELD_MAX = 200;

/**
 * پارس پیکربندی هیرو صفحات (آرایهٔ JSON از {page, ...}) — tolerant؛
 * خروجی: نگاشت کلید صفحه → آیتم پاک‌سازی‌شده. دادهٔ خراب نادیده گرفته می‌شود.
 */
export function parsePageHeroes(raw: string | undefined | null): Record<string, PageHeroItem> {
  const out: Record<string, PageHeroItem> = {};
  try {
    const v = JSON.parse(raw ?? "");
    if (Array.isArray(v)) {
      for (const e of v.slice(0, 40)) {
        const r = (e ?? {}) as Record<string, unknown>;
        const page = typeof r.page === "string" ? r.page.trim() : "";
        if (!page || out[page]) continue;
        const str = (k: string): string => {
          const s = r[k];
          return typeof s === "string" ? s.trim().slice(0, HERO_FIELD_MAX) : "";
        };
        out[page] = {
          eyebrow: str("eyebrow"),
          icon: str("icon"),
          title: str("title"),
          subtitle: str("subtitle"),
          image: typeof r.image === "string" ? r.image.trim().slice(0, 500) : "",
          imageAlt: str("imageAlt"),
          imageFocus: typeof r.imageFocus === "string" ? r.imageFocus.trim().slice(0, 24) : "",
        };
      }
    }
  } catch {
    /* JSON خراب → همه پیش‌فرض */
  }
  return out;
}

/** تبدیل نگاشت هیرو به رشتهٔ JSON قابل ذخیره در تنظیمات (آرایهٔ {page, ...}) */
export function serializePageHeroesMap(map: Record<string, PageHeroItem>): string {
  return JSON.stringify(Object.entries(map).map(([page, item]) => ({ page, ...item })));
}

/* ── وصلهٔ امن هیرو از فرم صفحات (رفع باگ پاک‌شدن pageHeroes) ──
 * باگ: فرم «صفحات» کل نگاشت pageHeroes را از state کلاینت می‌فرستاد؛ اگر
 * تنظیمات هنوز بارگذاری نشده بود (یا کهنه بود)، ذخیرهٔ یک صفحه، هیروی
 * بقیهٔ صفحات را بی‌صدا پاک می‌کرد. راه‌حل: فرم فقط فیلدهای تصویر «همین
 * صفحه» را می‌فرستد و سرور با مقدار ذخیره‌شده ادغام می‌کند — فیلدهای متنی
 * (عنوان/زیرعنوان/آیکون از «سفارشی‌سازی سایت») و هیروی صفحات دیگر
 * هرگز از دست نمی‌روند. */
export interface PageHeroPatch {
  /** کلید صفحه — مثل «contact» یا «custom:{id}» */
  page: string;
  image: string;
  imageAlt: string;
  imageFocus: string;
  /** حذف کامل ورودی همین صفحه (حذف صفحهٔ دستی) */
  remove?: boolean;
}

/** اعتبارسنجی و نرمال‌سازی وصلهٔ هیرو — خروجی null یعنی بدنهٔ نامعتبر */
export function normalizePageHeroPatch(raw: unknown): PageHeroPatch | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const page = typeof r.page === "string" ? r.page.trim() : "";
  // کلیدهای مجاز: انگلیسی/عدد/خط تیره/کولن — مثل contact یا custom:uuid
  if (!/^[a-zA-Z0-9][a-zA-Z0-9:-]{0,59}$/.test(page)) return null;
  const image = typeof r.image === "string" ? r.image.trim().slice(0, 500) : "";
  if (image && !(/^(https?:\/\/|\/)/.test(image))) return null;
  return {
    page,
    image,
    imageAlt: typeof r.imageAlt === "string" ? r.imageAlt.trim().slice(0, HERO_FIELD_MAX) : "",
    imageFocus: typeof r.imageFocus === "string" ? r.imageFocus.trim().slice(0, 24) : "",
    remove: r.remove === true,
  };
}

/**
 * ادغام وصلهٔ هیروی یک صفحه در مقدار ذخیره‌شدهٔ pageHeroes — سمت سرور.
 * فیلدهای متنی ورودی موجود حفظ می‌شوند؛ اگر نتیجه برای همان صفحه کاملاً
 * خالی بود ورودی‌اش حذف می‌شود (بازگشت به پیش‌فرض صفحه).
 */
export function applyPageHeroPatch(storedRaw: string | undefined | null, patch: PageHeroPatch): string {
  const map = parsePageHeroes(storedRaw);
  if (patch.remove) {
    delete map[patch.page];
  } else {
    const prev = map[patch.page];
    const merged: PageHeroItem = {
      eyebrow: prev?.eyebrow ?? "",
      icon: prev?.icon ?? "",
      title: prev?.title ?? "",
      subtitle: prev?.subtitle ?? "",
      image: patch.image,
      imageAlt: patch.imageAlt,
      imageFocus: patch.imageFocus,
    };
    const empty =
      !merged.eyebrow && !merged.icon && !merged.title && !merged.subtitle && !merged.image && !merged.imageAlt && !merged.imageFocus;
    if (empty) delete map[patch.page];
    else map[patch.page] = merged;
  }
  return serializePageHeroesMap(map);
}

/* ── صفحات ایستای دستی — «مقالات/صفحات ← افزودن صفحهٔ جدید» با اسلاگ دستی ── */

/** یک صفحهٔ دستی ساختهٔ ادمین — محتوای HTML + نشانی اختصاصی.
 *  فیلدهای excerpt/published/updatedAt در بازطراحی فرم صفحات (SEO Manager)
 *  اضافه شدند؛ دادهٔ قدیمی این فیلدها را ندارد → پیش‌فرض‌ها استفاده می‌شود. */
export interface CustomPage {
  id: string;
  title: string;
  slug: string;
  html: string;
  /** چکیدهٔ صفحه — خلاصهٔ کوتاه و fallback توضیحات متا */
  excerpt?: string;
  /** وضعیت انتشار — خاموش = پیش‌نویس؛ در سایت عمومی و Sitemap نمایش داده نمی‌شود */
  published?: boolean;
  /** تاریخ آخرین بروزرسانی مهم صفحه (ISO) — به‌هنگام ذخیره به‌روز می‌شود */
  updatedAt?: string;
}

/** حداکثر تعداد صفحات دستی (محافظ حجم Setting) */
export const MAX_CUSTOM_PAGES = 30;

/**
 * پاک‌سازی اسلاگ صفحات دستی — فارسی و لاتین هر دو مجاز (استاندارد سایت).
 * نیم‌فاصله → خط تیره؛ کاراکترهای نامعتبر حذف؛ idempotent برای اسلاگ‌های ذخیره‌شده.
 */
export function sanitizeSlug(raw: string): string {
  return sanitizeSlugUniversal(raw);
}

/**
 * پارس فهرست صفحات دستی (آرایهٔ JSON) — tolerant؛ آیتم‌های بی‌عنوان/بی‌اسلاگ
 * و تکراری‌ها حذف می‌شوند. ترتیب ذخیره‌شده حفظ می‌شود. فیلدهای جدید
 * (excerpt/published/updatedAt) در دادهٔ قدیمی نیستند → پیش‌فرض منطقی.
 */
export function parseCustomPages(raw: string | undefined | null): CustomPage[] {
  const out: CustomPage[] = [];
  try {
    const v = JSON.parse(raw ?? "");
    if (!Array.isArray(v)) return out;
    for (const e of v.slice(0, MAX_CUSTOM_PAGES)) {
      const r = (e ?? {}) as Record<string, unknown>;
      const id = typeof r.id === "string" ? r.id.trim().slice(0, 40) : "";
      const title = typeof r.title === "string" ? r.title.trim().slice(0, 120) : "";
      const slug = sanitizeSlug(typeof r.slug === "string" ? r.slug : "");
      const html = typeof r.html === "string" ? r.html.slice(0, 200_000) : "";
      if (!id || !title || !slug) continue;
      if (out.some((p) => p.slug === slug || p.id === id)) continue;
      out.push({
        id,
        title,
        slug,
        html,
        // دادهٔ قدیمی این فیلدها را ندارد — چکیدهٔ خالی، منتشرشده و بدون تاریخ
        excerpt: typeof r.excerpt === "string" ? r.excerpt.slice(0, 1000) : "",
        published: r.published !== false,
        updatedAt: typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 30) : "",
      });
    }
  } catch {
    /* JSON خراب → فهرست خالی */
  }
  return out;
}

/** Replace the {year} placeholder in copyright-like strings. */
export function renderTemplate(tpl: string, year: string): string {
  return tpl.replaceAll("{year}", year);
}
