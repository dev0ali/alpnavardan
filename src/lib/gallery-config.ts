/**
 * Gallery page configuration — client-safe types, defaults and sanitizers.
 *
 * Persisted in Setting («galleryPageConfig») and edited from:
 * Admin → سفارشی‌سازی سایت → «صفحه گالری تصاویر».
 */

import type { ManagedCategory } from "@/lib/category-registry";

export const GALLERY_PAGE_CONFIG_KEY = "galleryPageConfig";

export type GalleryLayoutMode = "masonry" | "grid" | "categorized";
export type GalleryCardTitleMode = "hover" | "always" | "hidden";

export interface GalleryPageConfig {
  /** چیدمان اصلی صفحهٔ گالری: masonry (بنتو متغیر با tall) | grid (هم‌اندازه ۴:۳) | categorized (بخش‌بندی‌شده به تفکیک دسته) */
  layoutMode: GalleryLayoutMode;
  /** تعداد ستون در نمایش دسکتاپ */
  columns: 3 | 4;
  /** نمایش ردیف تب‌های دسته‌بندی بالای صفحه */
  showCategoryTabs: boolean;
  /** نمایش نوار جست‌وجو بالای گالری */
  showSearch: boolean;
  /** دسته‌بندی پیش‌فرض هنگام باز شدن /gallery («همه» یا نام دسته) */
  defaultCategory: string;
  /** دسته‌هایی که از تب‌های فیلتر عمومی پنهان می‌شوند (خالی = همهٔ دسته‌ها) */
  hiddenCategories: string[];
  /** نمایش اسلایدر برگزیده در بالای صفحهٔ گالری */
  showSlider: boolean;
  /** عنوان بخش اسلایدر */
  sliderTitle: string;
  /** زیرعنوان بخش اسلایدر */
  sliderSubtitle: string;
  /** آدرس تصاویر منتخب اسلایدر (خالی = انتخاب خودکار از تصاویر ویژه/تازه) */
  sliderUrls: string[];
  /** آدرس تصاویر منتخب برای نمایش در صفحهٔ /gallery (انتخاب‌شده از کتابخانه رسانه) */
  selectedUrls: string[];
  /** آیا مدیر فهرست تصاویر را دستی انتخاب/ویرایش کرده است؟ false = همگام با پیش‌فرض زندهٔ صفحه */
  curatedSelection?: boolean;
  /** نحوهٔ نمایش عنوان تصویر روی کارت‌های گالری */
  cardTitleMode: GalleryCardTitleMode;
  /** اعمال وضعیت «تصویر کشیده (Tall)» روی کارت‌های شبکه */
  respectTall: boolean;
}

export const DEFAULT_GALLERY_PAGE_CONFIG: GalleryPageConfig = {
  layoutMode: "masonry",
  columns: 4,
  showCategoryTabs: true,
  showSearch: true,
  defaultCategory: "همه",
  hiddenCategories: [],
  showSlider: true,
  sliderTitle: "قاب‌های برگزیده",
  sliderSubtitle: "مروری بر زیباترین لحظات و چشم‌اندازهای کوهستان",
  sliderUrls: [],
  selectedUrls: [],
  curatedSelection: false,
  cardTitleMode: "hover",
  respectTall: true,
};

/** دسته‌بندی‌های پیش‌فرض تصاویر گالری (با آیکون‌های استاندارد lucide). */
export const GALLERY_CATEGORY_DEFAULTS: ManagedCategory[] = [
  { name: "کوهنوردی", icon: "Mountain" },
  { name: "طبیعت و کمپ", icon: "Tent" },
  { name: "اردو های آموزشی", icon: "GraduationCap" },
];

export function sanitizeGalleryPageConfig(raw: unknown): GalleryPageConfig {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      obj = null;
    }
  }
  const o = (obj && typeof obj === "object" ? obj : {}) as Record<string, unknown>;

  const layoutMode: GalleryLayoutMode =
    o.layoutMode === "grid" || o.layoutMode === "categorized" || o.layoutMode === "masonry"
      ? o.layoutMode
      : DEFAULT_GALLERY_PAGE_CONFIG.layoutMode;

  const columns: 3 | 4 = Number(o.columns) === 3 ? 3 : 4;

  const cardTitleMode: GalleryCardTitleMode =
    o.cardTitleMode === "always" || o.cardTitleMode === "hidden" || o.cardTitleMode === "hover"
      ? o.cardTitleMode
      : DEFAULT_GALLERY_PAGE_CONFIG.cardTitleMode;

  const hiddenRaw = Array.isArray(o.hiddenCategories) ? o.hiddenCategories : [];
  const hiddenCategories: string[] = [];
  for (const h of hiddenRaw) {
    if (typeof h !== "string") continue;
    const v = h.trim();
    if (!v || hiddenCategories.includes(v)) continue;
    hiddenCategories.push(v);
  }

  const cleanUrls = (input: unknown, max: number): string[] => {
    const arr = Array.isArray(input) ? input : [];
    const out: string[] = [];
    for (const u of arr) {
      if (typeof u !== "string") continue;
      const v = u.trim();
      if (!v || out.includes(v)) continue;
      out.push(v);
      if (out.length >= max) break;
    }
    return out;
  };

  const str = (v: unknown, max: number, fallback: string): string => {
    const s = typeof v === "string" ? v.trim().slice(0, max) : "";
    return s || fallback;
  };

  const selectedUrls = cleanUrls(o.selectedUrls, 60);

  return {
    layoutMode,
    columns,
    showCategoryTabs: o.showCategoryTabs !== false,
    showSearch: o.showSearch !== false,
    defaultCategory:
      typeof o.defaultCategory === "string" && o.defaultCategory.trim()
        ? o.defaultCategory.trim().slice(0, 40)
        : "همه",
    hiddenCategories: hiddenCategories.slice(0, 50),
    showSlider: o.showSlider !== false,
    sliderTitle: str(o.sliderTitle, 100, DEFAULT_GALLERY_PAGE_CONFIG.sliderTitle),
    sliderSubtitle: str(o.sliderSubtitle, 200, DEFAULT_GALLERY_PAGE_CONFIG.sliderSubtitle),
    sliderUrls: cleanUrls(o.sliderUrls, 24),
    selectedUrls,
    curatedSelection: o.curatedSelection === true || selectedUrls.length > 0,
    cardTitleMode,
    respectTall: o.respectTall !== false,
  };
}
