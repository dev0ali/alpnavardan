/**
 * Site Identity — single source of truth for every brand/contact string.
 *
 * DEFAULTS live here (client-safe, importable from both server and client).
 * Overrides live in the DB (Setting rows) and are editable from
 * Admin > تنظیمات سایت. The public /api/settings endpoint returns the merged
 * object; components consume it via the useSettings() hook or server helpers.
 */
export interface SiteSettings {
  clubName: string;
  clubShortName: string;
  slogan: string;
  logo: string;
  favicon: string;
  shortDescription: string;
  fullDescription: string;
  supervisorName: string;
  phone: string;
  email: string;
  address: string;
  workingHours: string;
  whatsapp: string;
  telegram: string;
  instagram: string;
  otherSocials: string;
  footerDescription: string;
  copyright: string;
  seoTitle: string;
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
  /** نشانی (اسلاگ) صفحات ایستا — قابل ویرایش از پنل؛ خالی = مقدار پیش‌فرض */
  pageAboutSlug: string;
  pageTermsSlug: string;
  pagePrivacySlug: string;
}

export const SITE_SETTINGS_DEFAULTS: SiteSettings = {
  clubName: "آلپ نوردان تهران",
  clubShortName: "آلپ نوردان",
  slogan: "به بلندای آرزوها صعود کن",
  logo: "/logo.svg",
  favicon: "/favicon.svg",
  shortDescription:
    "گروه کوهنوردی و طبیعت‌گردی آلپ نوردان تهران — برگزارکننده برنامه‌های صعود قله، اردوهای آموزشی و سفرهای طبیعت‌گردی در سراسر ایران.",
  fullDescription:
    "گروه کوهنوردی آلپ نوردان تهران با سرپرستی سید آرمین دریاباری، از سال ۱۳۸۸ برنامه‌های صعود قله‌های ایران، اردوهای آموزشی کوهنوردی و سفرهای طبیعت‌گردی را با راهنمایان مجرب فدراسیون برگزار می‌کند. امنیت، آموزش اصولی و احترام به طبیعت، سه ستون اصلی فعالیت ماست.",
  supervisorName: "سید آرمین دریاباری",
  phone: "0916279454",
  email: "info@alpnavardan.ir",
  address: "تهران، سالن ورزش‌های کوهستانی آلپ نوردان",
  workingHours: "شنبه تا پنجشنبه، ۹ تا ۱۸",
  whatsapp: "https://wa.me/98916279454",
  telegram: "https://t.me/alpnavardan",
  instagram: "https://instagram.com/alpnavardan",
  otherSocials: "",
  footerDescription:
    "آلپ نوردان تهران، گروه کوهنوردی و طبیعت‌گردی ایران است؛ کنار شما در مسیرها، از پای کوه تا قله.",
  copyright: "© {year} آلپ نوردان تهران — تمامی حقوق محفوظ است.",
  seoTitle: "آلپ نوردان تهران | به بلندای آرزوها صعود کن",
  seoDescription:
    "گروه کوهنوردی و طبیعت‌گردی آلپ نوردان تهران — برنامه‌های صعود قله، آموزش کوهنوردی و سفرهای طبیعت‌گردی در سراسر ایران.",
  domain: "alpnavardan.ir",
  // مقالهٔ هدر صفحهٔ مقالات — اسلاگ تک‌مقاله‌ای که بالای فهرست و بزرگ رندر می‌شود
  articleHeader: "",
  // گزارش پین‌شدهٔ صفحهٔ گزارش سفرها — ابتدای فهرست می‌آید
  reportHeader: "",
  // برنامه‌های پین‌شده — حداکثر ۳ اسلاگ (آرایهٔ JSON)؛ ابتدای فهرست برنامه‌ها + نشان پین روی کارت
  pinnedPrograms: "[]",
  // محتوای صفحات ایستا — ادیتور پنل ادمین؛ خالی = محتوای پیش‌فرض کامپوننت
  pageAbout: "",
  pageTerms: "",
  pagePrivacy: "",
  // نشانی صفحات ایستا — پیش‌فرض همان مسیرهای همیشگی سایت
  pageAboutSlug: "about",
  pageTermsSlug: "terms",
  pagePrivacySlug: "privacy",
};

/** Keys the admin UI may write (guards against arbitrary row injection). */
export const SITE_SETTING_KEYS = Object.keys(SITE_SETTINGS_DEFAULTS) as (keyof SiteSettings)[];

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
  "calendar",
  "peaks",
  "reports",
  "articles",
  "gallery",
  "membership",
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
  const slug = (settings[key] ?? "").trim().replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9-]/g, "");
  return slug || page;
}

/** Replace the {year} placeholder in copyright-like strings. */
export function renderTemplate(tpl: string, year: string): string {
  return tpl.replaceAll("{year}", year);
}
