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
  /** پیام‌رسان بله — لینک کامل (https://ble.ir/…) */
  bale: string;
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
  /** آیتم‌های منوی اصلی سایت — آرایهٔ JSON (مدیریت از پنل: صفحه اصلی ← منوی سایت)؛ خالی = پیش‌فرض */
  siteMenu: string;
  /** پیکربندی ۴ ستون فوتر — آرایهٔ JSON (مدیریت از پنل: صفحه اصلی ← فوتر)؛ خالی = پیش‌فرض */
  footerConfig: string;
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
  bale: "",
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
  // منوی اصلی سایت — خالی یعنی همان ۹ آیتم پیش‌فرض (DEFAULT_SITE_MENU)
  siteMenu: "",
  // پیکربندی ۴ ستون فوتر — خالی یعنی همان چیدمان پیش‌فرض (DEFAULT_FOOTER_CONFIG)
  footerConfig: "",
};

/** Keys the admin UI may write (guards against arbitrary row injection). */
export const SITE_SETTING_KEYS = Object.keys(SITE_SETTINGS_DEFAULTS) as (keyof SiteSettings)[];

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

/** ۹ آیتم پیش‌فرض منو — همان ناوبری همیشگی سایت. */
export const DEFAULT_SITE_MENU: SiteMenuItem[] = [
  { id: "home", label: "صفحه اصلی", href: "/", enabled: true, children: [] },
  { id: "programs", label: "برنامه‌ها", href: "/programs", enabled: true, children: [] },
  { id: "calendar", label: "تقویم سفرها", href: "/calendar", enabled: true, children: [] },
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
  { id: "calendar", label: "تقویم برنامه سفر", href: "/calendar" },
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
  "calendar",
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
  const slug = (settings[key] ?? "").trim().replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9-]/g, "");
  return slug || page;
}

/** Replace the {year} placeholder in copyright-like strings. */
export function renderTemplate(tpl: string, year: string): string {
  return tpl.replaceAll("{year}", year);
}
