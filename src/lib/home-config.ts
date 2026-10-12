/**
 * Home page configuration — hero content + ordered, toggleable sections.
 * Client-safe: pure data and pure functions only (no db / no server imports),
 * so both the public site and the admin editor can import it.
 *
 * Persisted in the Setting table under the keys «homeHero» and «homeSections»
 * as JSON strings; every reader merges over these defaults so a missing or
 * corrupt row can never break the homepage.
 */

import { HERO_IMG } from "@/lib/images";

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
}

/** یک تصویر گالری صفحه اصلی — حداقل دادهٔ لازم برای نمایش (کامل‌ترش از دیتابیس می‌آید) */
export interface HomeGalleryItem {
  id: string;
  url: string;
  title: string;
  alt: string;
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
  /** از /api/home-config برمی‌گردد؛ تا نبودِ پاسخ undefined می‌ماند. */
  gallery?: HomeGalleryConfig;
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
  /** کلید برای سازگاری با پیکربندی ذخیره‌شده — محتوا «چرا ما» است (خبرنامه حذف شد) */
  newsletter: "چرا ما",
};

/** Hero copy migrated verbatim from views/home.tsx — the out-of-box look. */
export const DEFAULT_HOME_HERO: HomeHeroConfig = {
  title: "به بلندای آرزوها صعود کن",
  subtitle: "همراهی حرفه‌ای برای صعودهای ایمن و به‌یادماندنی",
  description: "گروه کوهنوردی و طبیعت‌گردی، از ۱۳۸۸",
  image: HERO_IMG,
  imageAlt: "قله دماوند در سپیده‌دم",
  primaryLabel: "مشاهده برنامه‌های در حال اجرا",
  primaryHref: "/programs",
  secondaryLabel: "گزارش‌های صعود",
  secondaryHref: "/reports",
};

/** Display order of homepage sections, top → bottom (matches the current page). */
export const DEFAULT_HOME_SECTIONS: HomeSectionItem[] = (
  Object.keys(HOME_SECTION_LABELS) as HomeSectionKey[]
).map((key) => ({ key, label: HOME_SECTION_LABELS[key], enabled: true }));

/** Setting-table keys. */
export const HOME_HERO_SETTING_KEY = "homeHero";
export const HOME_SECTIONS_SETTING_KEY = "homeSections";
/** گالری صفحه اصلی — آرایهٔ مرتبِ URL تصاویر انتخابی از کتابخانه رسانه */
export const HOME_GALLERY_SETTING_KEY = "homeGallery";

/** پوشهٔ اختصاصی گالری صفحه اصلی — فقط برای حالت سازگاری (دادهٔ قدیمی قبل از انتخاب دستی) */
export const HOME_GALLERY_FOLDER = "گالری";

/** Coerce arbitrary stored JSON into an ordered unique URL list.
 *  Returns null when the key was never saved (→ legacy folder fallback). */
export function sanitizeHomeGalleryUrls(raw: unknown): string[] | null {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const it of raw) {
    if (typeof it !== "string") continue;
    const url = it.trim();
    if (!url || out.includes(url)) continue;
    out.push(url);
  }
  return out.slice(0, 300);
}

/** Coerce arbitrary stored JSON into a complete hero config. */
export function sanitizeHero(raw: unknown): HomeHeroConfig {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (k: keyof HomeHeroConfig): string => {
    const v = o[k];
    return typeof v === "string" ? v : DEFAULT_HOME_HERO[k];
  };
  return {
    title: str("title"),
    subtitle: str("subtitle"),
    description: str("description"),
    image: str("image"),
    imageAlt: str("imageAlt"),
    primaryLabel: str("primaryLabel"),
    primaryHref: str("primaryHref"),
    secondaryLabel: str("secondaryLabel"),
    secondaryHref: str("secondaryHref"),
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
      ordered.push({
        key: key as HomeSectionKey,
        label: HOME_SECTION_LABELS[key as HomeSectionKey],
        enabled: (it as HomeSectionItem).enabled !== false,
      });
    }
  }
  for (const key of known) {
    if (!ordered.some((s) => s.key === key)) {
      ordered.push({ key, label: HOME_SECTION_LABELS[key], enabled: true });
    }
  }
  return ordered;
}

/** Quick structural check used by the admin PUT route before persisting. */
export function isSectionsPayloadValid(raw: unknown): boolean {
  if (!Array.isArray(raw)) return false;
  const known = Object.keys(HOME_SECTION_LABELS);
  const keys = raw
    .map((s) => (s as HomeSectionItem | null)?.key)
    .filter((k): k is string => typeof k === "string");
  return (
    keys.length === known.length &&
    keys.every((k) => known.includes(k)) &&
    new Set(keys).size === keys.length
  );
}
