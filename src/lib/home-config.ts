/**
 * Home page configuration — hero content + ordered, toggleable sections.
 * Client-safe: pure data and pure functions only (no db / no server imports),
 * so both the public site and the admin editor can import it.
 *
 * Persisted in the Setting table under the keys «homeHero» and «homeSections»
 * as JSON strings; every reader merges over these defaults so a missing or
 * corrupt row can never break the homepage.
 */

import { CTA_BOX_IMG, HERO_IMG } from "@/lib/images";

export interface HomeHeroConfig {
  /** Big display headline. */
  title: string;
  /** Line right under the headline. */
  subtitle: string;
  /** Small pill/badge text above the headline (e.g. «گروه کوهنوردی، از ۱۳۸۸»). */
  description: string;
  /** Background image URL. */
  image: string;
  imageAlt: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  /** رنگ تاکیدی هیرو (دکمه اصلی، آیکون‌ها و واژه‌های $...$) — خالی = طلایی پیش‌فرض */
  accentColor: string;
  /** محدودهٔ برداشت تصویر برای نمایش هیرو — «X% Y%» (object-position)؛ خالی = مرکز */
  imageFocus: string;
  /** سه متن نوار دلایل زیر دکمه‌ها */
  facts: string[];
}

/** سه متن پیش‌فرض نوار دلایل هیرو. */
export const DEFAULT_HERO_FACTS = ["اعلام برگزاری برنامه هفتگی", "صعود به قلل مرتفع ایران", "ترک‌های معتبر GPS"];

/** بخش‌بندی عنوان هیرو بر اساس نشانهٔ $...$ — بخش‌های accent رنگ تاکیدی می‌گیرند. */
export interface HeroTitlePart {
  text: string;
  accent: boolean;
}

export function parseHeroTitle(title: string): HeroTitlePart[] {
  const parts: HeroTitlePart[] = [];
  const re = /\$([^$]+)\$/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(title)) !== null) {
    if (m.index > last) parts.push({ text: title.slice(last, m.index), accent: false });
    parts.push({ text: m[1], accent: true });
    last = m.index + m[0].length;
  }
  if (last < title.length) parts.push({ text: title.slice(last), accent: false });
  return parts.filter((p) => p.text.length > 0);
}

export type HomeSectionKey =
  | "weather"
  | "programs"
  | "peaks"
  | "reports"
  | "articles"
  | "gallery"
  | "team"
  | "testimonials"
  | "newsletter";

export interface HomeSectionItem {
  key: HomeSectionKey;
  label: string;
  enabled: boolean;
  /** تنظیمات اختصاصی بخش (آب‌وهوا / برنامه‌ها / گزارش‌ها / مقالات / قله‌ها / تیم / نظرات / دعوت به عضویت) — در Setting خانه ذخیره می‌شود */
  config?: WeatherSectionConfig | ProgramsSectionConfig | ReportsSectionConfig | ArticlesSectionConfig | PeaksSectionConfig | TeamSectionConfig | TestimonialsSectionConfig | NewsletterSectionConfig;
}

/** ارائه‌دهندهٔ پیش‌بینی هوای «پنجرهٔ صعود». */
export type WeatherProvider = "open-meteo" | "openweathermap" | "meteosource";

export const WEATHER_PROVIDERS: { value: WeatherProvider; label: string; hint: string }[] = [
  { value: "open-meteo", label: "Open-Meteo", hint: "رایگان، بدون کلید" },
  { value: "openweathermap", label: "OpenWeatherMap", hint: "نیازمند API Key" },
  { value: "meteosource", label: "MeteoSource", hint: "نیازمند API Key" },
];

/** تنظیمات بخش «پنجرهٔ صعود»: ارائه‌دهنده + قله‌های نمایشی. */
export interface WeatherSectionConfig {
  provider: WeatherProvider;
  peaks: string[];
}

export const DEFAULT_WEATHER_CONFIG: WeatherSectionConfig = {
  provider: "open-meteo",
  peaks: ["دماوند", "علم‌کوه", "سبلان", "توچال"],
};

/** Coerce arbitrary stored weather config — tolerant; invalid = defaults. */
export function sanitizeWeatherConfig(raw: unknown): WeatherSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const provider: WeatherProvider =
    o.provider === "openweathermap" || o.provider === "meteosource" ? o.provider : "open-meteo";
  const peaksRaw = Array.isArray(o.peaks) ? o.peaks : [];
  const peaks = peaksRaw
    .filter((p): p is string => typeof p === "string")
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .slice(0, 6);
  return { provider, peaks: peaks.length > 0 ? peaks : [...DEFAULT_WEATHER_CONFIG.peaks] };
}

/** محدودهٔ دسته‌بندی سه کارت «برنامه‌های پیش‌رو» صفحه اصلی. */
export type ProgramsCategoryScope = "all" | "mountaineering";
/** ترتیب نمایش سه کارت «برنامه‌های پیش‌رو» صفحه اصلی. */
export type ProgramsSort = "date" | "altitude";

/** تنظیمات بخش «برنامه‌های پیش‌رو»: فیلتر دسته + ترتیب + حذف پایان‌یافته/لغوشده. */
export interface ProgramsSectionConfig {
  categoryScope: ProgramsCategoryScope;
  sort: ProgramsSort;
  hideEndedCancelled: boolean;
}

export const DEFAULT_PROGRAMS_CONFIG: ProgramsSectionConfig = {
  categoryScope: "all",
  sort: "date",
  hideEndedCancelled: true,
};

/** Coerce arbitrary stored programs config — tolerant; invalid = defaults. */
export function sanitizeProgramsConfig(raw: unknown): ProgramsSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    categoryScope: o.categoryScope === "mountaineering" ? "mountaineering" : "all",
    sort: o.sort === "altitude" ? "altitude" : "date",
    hideEndedCancelled: o.hideEndedCancelled !== false,
  };
}

/** حداکثر قله‌های قابل انتخاب برای «قله‌های قابل صعود» صفحه اصلی. */
export const MAX_HOME_PEAKS = 4;

/** تنظیمات بخش «قله‌های قابل صعود»: نام ۴ قلهٔ نمایشی (خالی = خودکار، ۴ قلهٔ اول). */
export interface PeaksSectionConfig {
  peaks: string[];
}

export const DEFAULT_PEAKS_CONFIG: PeaksSectionConfig = { peaks: [] };

/** Coerce arbitrary stored peaks config — tolerant; invalid = defaults. */
export function sanitizePeaksConfig(raw: unknown): PeaksSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(o.peaks) ? o.peaks : [];
  const peaks: string[] = [];
  for (const p of list) {
    if (typeof p !== "string") continue;
    const name = p.trim();
    if (!name || peaks.includes(name)) continue;
    peaks.push(name);
  }
  return { peaks: peaks.slice(0, MAX_HOME_PEAKS) };
}

/** محدودهٔ دسته‌بندی کارت‌های «آخرین گزارش‌های صعود» صفحه اصلی. */
export type ReportsCategoryScope = "all" | "mountaineering";
/** ترتیب نمایش کارت‌های «آخرین گزارش‌های صعود» صفحه اصلی. */
export type ReportsSort = "date" | "altitude";

/** تنظیمات بخش «آخرین گزارش‌های صعود»: فیلتر دسته + ترتیب. */
export interface ReportsSectionConfig {
  categoryScope: ReportsCategoryScope;
  sort: ReportsSort;
}

export const DEFAULT_REPORTS_CONFIG: ReportsSectionConfig = {
  categoryScope: "all",
  sort: "date",
};

/** Coerce arbitrary stored reports config — tolerant; invalid = defaults. */
export function sanitizeReportsConfig(raw: unknown): ReportsSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    categoryScope: o.categoryScope === "mountaineering" ? "mountaineering" : "all",
    sort: o.sort === "altitude" ? "altitude" : "date",
  };
}

/** ترتیب نمایش کارت‌های «مقالات آموزشی» صفحه اصلی. */
export type ArticlesSort = "newest" | "popular";
/** تنظیمات بخش «مقالات آموزشی»: ترتیب نمایش. */
export interface ArticlesSectionConfig {
  sort: ArticlesSort;
}

export const DEFAULT_ARTICLES_CONFIG: ArticlesSectionConfig = { sort: "newest" };

/** Coerce arbitrary stored articles config — tolerant; invalid = defaults. */
export function sanitizeArticlesConfig(raw: unknown): ArticlesSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { sort: o.sort === "popular" ? "popular" : "newest" };
}

/** یک آیتم نوار شمارندهٔ صفحه اصلی — متن، شماره و کلید آیکون. */
export interface HomeStatsItem {
  value: number;
  label: string;
  icon: string;
}

/** تنظیمات «نوار شمارنده»: ۴ آیتم + رنگ متن + رنگ پس‌زمینه (خالی = پیش‌فرض قالب). */
export interface HomeStatsConfig {
  items: HomeStatsItem[];
  textColor: string;
  background: string;
}

/** آیتم‌های پیش‌فرض نوار شمارنده (مقادیر با آمار زنده پر می‌شوند). */
export const DEFAULT_STATS_ITEMS: { label: string; icon: string }[] = [
  { label: "صعود موفق", icon: "flag" },
  { label: "قله صعودشده", icon: "mountain" },
  { label: "عضو فعال", icon: "users" },
  { label: "سال تجربه", icon: "award" },
];

/** Coerce arbitrary stored stats config — null یعنی «تنظیم نشده» (نمایش زندهٔ فعلی). */
export function sanitizeHomeStats(raw: unknown): HomeStatsConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.items) || o.items.length === 0) return null;
  const items: HomeStatsItem[] = [];
  for (let i = 0; i < 4; i++) {
    const r = (o.items[i] ?? {}) as Record<string, unknown>;
    const n = Number(r.value);
    items.push({
      value: Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0,
      label: typeof r.label === "string" && r.label.trim() ? r.label.trim() : DEFAULT_STATS_ITEMS[i].label,
      icon: typeof r.icon === "string" && r.icon.trim() ? r.icon.trim() : DEFAULT_STATS_ITEMS[i].icon,
    });
  }
  const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
  return { items, textColor: str(o.textColor), background: str(o.background) };
}

/** تعداد اعضای «تیم حرفه‌ای ما» صفحه اصلی — انتخاب هر ۴ عضو الزامی است */
export const MAX_HOME_TEAM = 4;

/** یک عضو «تیم حرفه‌ای ما» — کاربر انتخابی + سمت دستی + متن آزاد نشان تجربه (پایین کارت) */
export interface TeamMemberConfig {
  userId: string;
  role: string;
  /** متن آزاد نشان پایین کارت (مثل «۱۵ سال سابقهٔ صعود») — خالی = نشان مخفی */
  years: string;
}

/** تنظیمات بخش «تیم حرفه‌ای ما»: دقیقاً ۴ عضو از فهرست کاربران (انتخاب همهٔ اعضا الزامی است) */
export interface TeamSectionConfig {
  /** متن بالای عنوان (مثل «همراهان شما در مسیر») */
  kicker: string;
  /** عنوان اصلی بخش */
  title: string;
  /** جملهٔ زیر عنوان */
  subtitle: string;
  members: TeamMemberConfig[];
}

/** متن‌های پیش‌فرض هدر بخش تیم */
export const DEFAULT_TEAM_TEXTS = {
  kicker: "همراهان شما در مسیر",
  title: "تیم حرفه‌ای ما",
  subtitle: "مربیان دارای مدرک فدراسیون با سال‌ها تجربه صعود در ارتفاعات.",
};

export const DEFAULT_TEAM_CONFIG: TeamSectionConfig = {
  ...DEFAULT_TEAM_TEXTS,
  members: [],
};

/** Coerce arbitrary stored team config — tolerant; invalid entries dropped. */
export function sanitizeTeamConfig(raw: unknown): TeamSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(o.members) ? o.members : [];
  const members: TeamMemberConfig[] = [];
  for (const m of list) {
    if (!m || typeof m !== "object") continue;
    const r = m as Record<string, unknown>;
    const userId = typeof r.userId === "string" ? r.userId.trim() : "";
    if (!userId) continue;
    if (members.some((x) => x.userId === userId)) continue;
    const role = typeof r.role === "string" ? r.role.trim().slice(0, 60) : "";
    // متن نشان عیناً ذخیره می‌شود — هیچ پسوندی (مثل «سال صعود») خودکار اضافه نمی‌شود
    const years = typeof r.years === "string" ? r.years.trim().slice(0, 40) : "";
    members.push({ userId, role, years });
  }
  const str = (k: keyof typeof DEFAULT_TEAM_TEXTS): string => {
    const v = o[k];
    const s = typeof v === "string" ? v.trim().slice(0, 120) : "";
    return s || DEFAULT_TEAM_TEXTS[k];
  };
  return { kicker: str("kicker"), title: str("title"), subtitle: str("subtitle"), members: members.slice(0, MAX_HOME_TEAM) };
}

/**
 * متن آزاد نشان تجربهٔ عضو تیم (ورودی فرم) — هر متنی (مثل «۱۵ سال سابقهٔ صعود»
 * یا «مدرس فدراسیون») عیناً پذیرفته و ذخیره می‌شود؛ هیچ تکمیل/پسوند خودکاری ندارد.
 */
export function normalizeYearsInput(v: unknown): string {
  const s = typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
  return s.slice(0, 40);
}

/**
 * تنظیمات بخش «صدای همراهان ما»: سه خط عنوان + نظرات منتخب.
 * ids خالی = همهٔ نظرات (سازگاری با قبل)؛ با انتخاب، دقیقاً همان‌ها به همان ترتیب نمایش داده می‌شوند.
 */
export interface TestimonialsSectionConfig {
  /** متن بالای عنوان (مثل «حرف دل») */
  kicker: string;
  /** عنوان اصلی بخش */
  title: string;
  /** جملهٔ زیر عنوان */
  subtitle: string;
  /** شناسهٔ نظرات منتخب — به همان ترتیب نمایش داده می‌شوند */
  ids: string[];
}

/** حداکثر نظرات منتخب قابل انتخاب برای صفحهٔ اصلی */
export const MAX_HOME_TESTIMONIALS = 8;

/** متن‌های پیش‌فرض هدر بخش «صدای همراهان ما» */
export const DEFAULT_TESTIMONIALS_TEXTS = {
  kicker: "حرف دل",
  title: "صدای همراهان ما",
  subtitle: "تجربه‌های واقعی همراهان در صعودها",
};

export const DEFAULT_TESTIMONIALS_CONFIG: TestimonialsSectionConfig = {
  ...DEFAULT_TESTIMONIALS_TEXTS,
  ids: [],
};

/** Coerce arbitrary stored testimonials config — tolerant; invalid ids dropped. */
export function sanitizeTestimonialsConfig(raw: unknown): TestimonialsSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const idsRaw = Array.isArray(o.ids) ? o.ids : [];
  const ids: string[] = [];
  for (const id of idsRaw) {
    if (typeof id !== "string") continue;
    const v = id.trim();
    if (!v || ids.includes(v)) continue;
    ids.push(v);
  }
  const str = (k: keyof typeof DEFAULT_TESTIMONIALS_TEXTS): string => {
    const v = o[k];
    const s = typeof v === "string" ? v.trim().slice(0, 120) : "";
    return s || DEFAULT_TESTIMONIALS_TEXTS[k];
  };
  return {
    kicker: str("kicker"),
    title: str("title"),
    subtitle: str("subtitle"),
    ids: ids.slice(0, MAX_HOME_TESTIMONIALS),
  };
}

/** تنظیمات «جعبهٔ دعوت به عضویت»: سه خط متن + تصویر پس‌زمینه (لایهٔ کدرکننده همیشه هست) */
export interface NewsletterSectionConfig {
  /** متن بالای عنوان (کنار آیکون کوه) */
  kicker: string;
  /** عنوان اصلی جعبه */
  title: string;
  /** متن توضیح جعبه */
  text: string;
  /** تصویر پس‌زمینه — خالی = پیش‌فرض کوهستانی */
  image: string;
}

/** متن‌ها و تصویر پیش‌فرض جعبهٔ دعوت به عضویت */
export const DEFAULT_NEWSLETTER_CONFIG: NewsletterSectionConfig = {
  kicker: "عضویت در خانواده بزرگ آلپ نوردان",
  title: "آماده‌اید برای صعود به قله بعدی زندگی‌تان؟",
  text: "به بیش از ۱۲۰۰ کوهنورد و طبیعت‌گرد فعال ملحق شوید. از تخفیف‌های ویژه برنامه‌ها، دوره‌های آموزشی و مشاوره‌های اختصاصی تجهیزات بهره‌مند شوید.",
  image: CTA_BOX_IMG,
};

/** Coerce arbitrary stored newsletter config — tolerant. */
export function sanitizeNewsletterConfig(raw: unknown): NewsletterSectionConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (k: keyof NewsletterSectionConfig, max: number): string => {
    const v = o[k];
    return typeof v === "string" ? v.trim().slice(0, max) : "";
  };
  return {
    kicker: str("kicker", 120) || DEFAULT_NEWSLETTER_CONFIG.kicker,
    title: str("title", 160) || DEFAULT_NEWSLETTER_CONFIG.title,
    text: str("text", 400) || DEFAULT_NEWSLETTER_CONFIG.text,
    image: str("image", 300) || DEFAULT_NEWSLETTER_CONFIG.image,
  };
}

/** نحوهٔ نمایش یک قاب در گالری صفحه اصلی */
export type HomeGalleryLayout = "auto" | "normal" | "tall" | "wide" | "featured";
/** موقعیت برش عمودی تصویر درون قاب */
export type HomeGalleryCrop = "center" | "top" | "bottom";

/** تنظیم جایگاه و اندازهٔ یک تصویر در گالری صفحه اصلی (ذخیره‌شده در homeGallery) */
export interface HomeGallerySlot {
  url: string;
  layout: HomeGalleryLayout;
  crop: HomeGalleryCrop;
}

/** یک تصویر گالری صفحه اصلی — حداقل دادهٔ لازم برای نمایش (کامل‌ترش از دیتابیس می‌آید) */
export interface HomeGalleryItem {
  id: string;
  url: string;
  title: string;
  alt: string;
  /** توضیح تصویر — زیر عکس در لایت‌باکس نمایش داده می‌شود */
  caption: string;
  /** تیک «تصویر کشیده (Tall)» از کتابخانه رسانه */
  tall?: boolean;
  /** حالت نمایش انتخاب‌شده در پنل سفارشی‌سازی */
  layout?: HomeGalleryLayout;
  /** کادربندی برش تصویر */
  crop?: HomeGalleryCrop;
}

/**
 * گالری صفحه اصلی:
 * - curated=true → فهرست «انتخاب دستی» از کتابخانه رسانه (کلید homeGallery)؛
 * - curated=false → حالت سازگاری با دادهٔ قدیمی: تازه‌ترین تصاویر پوشهٔ «گالری».
 */
export interface HomeGalleryConfig {
  curated: boolean;
  items: HomeGalleryItem[];
}

export interface HomeConfig {
  hero: HomeHeroConfig;
  sections: HomeSectionItem[];
  /** نوار شمارنده — null یعنی تنظیم نشده (نمایش زندهٔ فعلی). */
  stats?: HomeStatsConfig | null;
  /** از /api/home-config برمی‌گردد؛ تا نبودِ پاسخ undefined می‌ماند. */
  gallery?: HomeGalleryConfig;
  /** اعضای «تیم حرفه‌ای ما» رفع‌شده از کاربران (نام + عکس پروفایل) — فقط وقتی عضوی انتخاب شده */
  team?: HomeTeamMember[];
  /** نظرات منتخب «صدای همراهان ما» رفع‌شده از دیتابیس (با عکس پروفایل دستی) — فقط وقتی نظری انتخاب شده */
  testimonials?: HomeTestimonial[];
}

/** عضو نمایش‌داده‌شدهٔ تیم صفحه اصلی — دادهٔ عمومی امن (فقط نام و عکس) */
export interface HomeTeamMember {
  userId: string;
  name: string;
  avatar: string;
  role: string;
  /** متن آزاد نشان تجربهٔ پایین کارت — خالی = نشان مخفی */
  years: string;
}

/** نظر منتخب نمایش‌داده‌شده در «صدای همراهان ما» — دادهٔ عمومی امن */
export interface HomeTestimonial {
  id: string;
  name: string;
  role: string;
  content: string;
  rating: number;
  programLabel: string;
  /** عکس پروفایل دستی — خالی = سرواژه */
  avatar: string;
}

/** Canonical Persian label per section (never stored — derived at read time). */
export const HOME_SECTION_LABELS: Record<HomeSectionKey, string> = {
  weather: "پنجرهٔ صعود (آب‌وهوا)",
  programs: "برنامه‌های پیش‌رو",
  peaks: "قله‌های قابل صعود",
  reports: "آخرین گزارش‌های صعود",
  articles: "مقالات آموزشی",
  gallery: "گالری تصاویر",
  team: "تیم حرفه‌ای ما",
  testimonials: "صدای همراهان ما",
  /** کلید برای سازگاری با پیکربندی ذخیره‌شده — محتوا «جعبهٔ دعوت به عضویت» است (خبرنامه حذف شد) */
  newsletter: "دعوت به عضویت",
};

/** Hero copy migrated verbatim from views/home.tsx — the out-of-box look. */
export const DEFAULT_HOME_HERO: HomeHeroConfig = {
  title: "به بلندای آرزوها $صعود کن$",
  subtitle: "همراهی حرفه‌ای برای صعودهای ایمن و به‌یادماندنی",
  description: "گروه کوهنوردی و طبیعت‌گردی آلپ نوردان تهران",
  image: HERO_IMG,
  imageAlt: "قله دماوند در سپیده‌دم",
  primaryLabel: "مشاهده برنامه‌های در حال اجرا",
  primaryHref: "/programs",
  secondaryLabel: "گزارش‌های صعود",
  secondaryHref: "/reports",
  accentColor: "",
  imageFocus: "",
  facts: [...DEFAULT_HERO_FACTS],
};

/** Display order of homepage sections, top → bottom (matches the current page). */
export const DEFAULT_HOME_SECTIONS: HomeSectionItem[] = (
  Object.keys(HOME_SECTION_LABELS) as HomeSectionKey[]
).map((key) => ({
  key,
  label: HOME_SECTION_LABELS[key],
  enabled: true,
  ...(key === "weather" ? { config: { ...DEFAULT_WEATHER_CONFIG, peaks: [...DEFAULT_WEATHER_CONFIG.peaks] } } : {}),
  ...(key === "programs" ? { config: { ...DEFAULT_PROGRAMS_CONFIG } } : {}),
  ...(key === "reports" ? { config: { ...DEFAULT_REPORTS_CONFIG } } : {}),
  ...(key === "articles" ? { config: { ...DEFAULT_ARTICLES_CONFIG } } : {}),
  ...(key === "peaks" ? { config: { ...DEFAULT_PEAKS_CONFIG } } : {}),
  ...(key === "team" ? { config: { ...DEFAULT_TEAM_CONFIG, members: [] } } : {}),
  ...(key === "testimonials" ? { config: { ...DEFAULT_TESTIMONIALS_CONFIG, ids: [] } } : {}),
  ...(key === "newsletter" ? { config: { ...DEFAULT_NEWSLETTER_CONFIG } } : {}),
}));

/** Setting-table keys. */
export const HOME_HERO_SETTING_KEY = "homeHero";
export const HOME_SECTIONS_SETTING_KEY = "homeSections";
/** نوار شمارندهٔ صفحه اصلی — کانفیگ کامل (۴ آیتم + رنگ متن + پس‌زمینه) */
export const HOME_STATS_SETTING_KEY = "homeStats";
/** گالری صفحه اصلی — آرایهٔ مرتبِ URL تصاویر انتخابی از کتابخانه رسانه */
export const HOME_GALLERY_SETTING_KEY = "homeGallery";

/** پوشهٔ اختصاصی گالری صفحه اصلی — فقط برای حالت سازگاری (دادهٔ قدیمی قبل از انتخاب دستی) */
export const HOME_GALLERY_FOLDER = "گالری";

function cleanHomeGalleryLayout(v: unknown): HomeGalleryLayout {
  return v === "normal" || v === "tall" || v === "wide" || v === "featured" ? v : "auto";
}

function cleanHomeGalleryCrop(v: unknown): HomeGalleryCrop {
  return v === "top" || v === "bottom" ? v : "center";
}

/**
 * Coerce arbitrary stored JSON into an ordered unique list of slots.
 * Accepts both legacy string[] (URLs) and new HomeGallerySlot[] objects.
 * Returns null when the key was never saved (→ legacy folder fallback).
 */
export function sanitizeHomeGallerySlots(raw: unknown): HomeGallerySlot[] | null {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  const out: HomeGallerySlot[] = [];
  const seen = new Set<string>();
  for (const it of raw) {
    let url = "";
    let layout: HomeGalleryLayout = "auto";
    let crop: HomeGalleryCrop = "center";
    if (typeof it === "string") {
      url = it.trim();
    } else if (it && typeof it === "object") {
      const r = it as Record<string, unknown>;
      url = typeof r.url === "string" ? r.url.trim() : "";
      layout = cleanHomeGalleryLayout(r.layout);
      crop = cleanHomeGalleryCrop(r.crop);
    }
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, layout, crop });
  }
  return out.slice(0, 300);
}

/** Coerce arbitrary stored JSON into an ordered unique URL list.
 *  Returns null when the key was never saved (→ legacy folder fallback). */
export function sanitizeHomeGalleryUrls(raw: unknown): string[] | null {
  const slots = sanitizeHomeGallerySlots(raw);
  return slots ? slots.map((s) => s.url) : null;
}

/** Coerce arbitrary stored JSON into a complete hero config. */
export function sanitizeHero(raw: unknown): HomeHeroConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (k: keyof HomeHeroConfig): string => {
    const v = o[k];
    return typeof v === "string" ? v : (DEFAULT_HOME_HERO[k] as string);
  };
  const factsRaw = Array.isArray(o.facts) ? o.facts : [];
  const facts = factsRaw
    .filter((f): f is string => typeof f === "string")
    .map((f) => f.trim())
    .filter((f) => f.length > 0)
    .slice(0, 3);
  return {
    title: str("title"),
    subtitle: str("subtitle"),
    description: str("description"),
    image: str("image"),
    imageAlt: str("imageAlt"),
    imageFocus: typeof o.imageFocus === "string" ? o.imageFocus.trim().slice(0, 24) : "",
    primaryLabel: str("primaryLabel"),
    primaryHref: str("primaryHref"),
    secondaryLabel: str("secondaryLabel"),
    secondaryHref: str("secondaryHref"),
    accentColor: str("accentColor"),
    facts: facts.length > 0 ? facts : [...DEFAULT_HERO_FACTS],
  };
}

/**
 * Coerce arbitrary stored JSON into the ordered section list: unknown keys are
 * dropped, duplicates collapse, missing keys are appended (enabled) and the
 * canonical label is always re-derived.
 */
export function sanitizeSections(raw: unknown): HomeSectionItem[] {
  const known = Object.keys(HOME_SECTION_LABELS) as HomeSectionKey[];
  const ordered: HomeSectionItem[] = [];
  if (Array.isArray(raw)) {
    for (const it of raw) {
      const key = (it as HomeSectionItem | null)?.key;
      if (typeof key !== "string" || !known.includes(key as HomeSectionKey)) continue;
      if (ordered.some((s) => s.key === key)) continue;
      const entry = it as HomeSectionItem;
      ordered.push({
        key: key as HomeSectionKey,
        label: HOME_SECTION_LABELS[key as HomeSectionKey],
        enabled: entry.enabled !== false,
        // آب‌وهوا، برنامه‌ها، گزارش‌ها، مقالات، قله‌ها و تیم همیشه کانفیگ معتبر دارند (نبودش = پیش‌فرض)؛ بقیه بدون کانفیگ
        ...(key === "weather" ? { config: sanitizeWeatherConfig(entry.config) } : {}),
        ...(key === "programs" ? { config: sanitizeProgramsConfig(entry.config) } : {}),
        ...(key === "reports" ? { config: sanitizeReportsConfig(entry.config) } : {}),
        ...(key === "articles" ? { config: sanitizeArticlesConfig(entry.config) } : {}),
        ...(key === "peaks" ? { config: sanitizePeaksConfig(entry.config) } : {}),
        ...(key === "team" ? { config: sanitizeTeamConfig(entry.config) } : {}),
        ...(key === "testimonials" ? { config: sanitizeTestimonialsConfig(entry.config) } : {}),
        ...(key === "newsletter" ? { config: sanitizeNewsletterConfig(entry.config) } : {}),
      });
    }
  }
  for (const key of known) {
    if (!ordered.some((s) => s.key === key)) {
      ordered.push({
        key,
        label: HOME_SECTION_LABELS[key],
        enabled: true,
        ...(key === "weather" ? { config: { ...DEFAULT_WEATHER_CONFIG, peaks: [...DEFAULT_WEATHER_CONFIG.peaks] } } : {}),
        ...(key === "programs" ? { config: { ...DEFAULT_PROGRAMS_CONFIG } } : {}),
        ...(key === "reports" ? { config: { ...DEFAULT_REPORTS_CONFIG } } : {}),
        ...(key === "articles" ? { config: { ...DEFAULT_ARTICLES_CONFIG } } : {}),
        ...(key === "peaks" ? { config: { ...DEFAULT_PEAKS_CONFIG } } : {}),
        ...(key === "team" ? { config: { ...DEFAULT_TEAM_CONFIG, members: [] } } : {}),
        ...(key === "testimonials" ? { config: { ...DEFAULT_TESTIMONIALS_CONFIG, ids: [] } } : {}),
        ...(key === "newsletter" ? { config: { ...DEFAULT_NEWSLETTER_CONFIG } } : {}),
      });
    }
  }
  return ordered;
}

/** Quick structural check used by the admin PUT route before persisting. */
export function isSectionsPayloadValid(raw: unknown): boolean {
  if (!Array.isArray(raw)) return false;
  const known = Object.keys(HOME_SECTION_LABELS);
  const keys: string[] = [];
  for (const s of raw) {
    const k = (s as HomeSectionItem | null)?.key;
    if (typeof k === "string") keys.push(k);
  }
  return (
    keys.length === known.length &&
    keys.every((k) => known.includes(k)) &&
    new Set(keys).size === keys.length
  );
}
