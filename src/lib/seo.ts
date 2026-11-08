/**
 * SEO Manager — کتابخانهٔ مشترک سئو (الهام‌گرفته از Yoast SEO).
 *
 * این فایل client-safe است (بدون وابستگی سروری) و همهٔ بخش‌های سیستم سئو از
 * همین‌جا تغذیه می‌شوند: تب SEO فرم‌های محتوا (مقاله/گزارش/برنامه/صفحه)،
 * پیش‌نمایش گوگل، تحلیل سئو، سیاست‌های ایندکس، نقشهٔ سایت، robots.txt و
 * اسکیمای JSON-LD. مدل دیتابیتی مشترک: Prisma «SeoMeta» با contentType +
 * contentId — برای مقالات و گزارش‌های سفر هیچ مدل جداگانه‌ای ساخته نمی‌شود.
 */

/* ─────────────────────────── انواع محتوا ─────────────────────────── */

export type SeoContentType = "article" | "report" | "program" | "page";

/** برچسب فارسی انواع محتوا — برای پنل و تنظیمات عمومی سئو */
export const SEO_CONTENT_TYPE_LABELS: Record<SeoContentType, string> = {
  article: "مقالات",
  report: "گزارش‌های سفر",
  program: "برنامه‌های سفر",
  page: "صفحات",
};

export const SEO_CONTENT_TYPES = Object.keys(SEO_CONTENT_TYPE_LABELS) as SeoContentType[];

/** کلیدهای آرشیو (دسته/برچسب) — کنترل مستقل ایندکس؛ در حال حاضر URL مستقل ندارند */
export type SeoArchiveType = "category" | "tag";

export const SEO_ARCHIVE_TYPE_LABELS: Record<SeoArchiveType, string> = {
  category: "دسته‌بندی‌ها",
  tag: "برچسب‌ها",
};

/* ─────────────────────────── دادهٔ سئو (فرم) ─────────────────────────── */

/** وضعیت سئوی یک محتوا — همان فیلدهایی که در تب SEO فرم ویرایش می‌شوند. */
export interface SeoData {
  seoTitle: string;
  metaDescription: string;
  focusKeyphrase: string;
  canonicalUrl: string;
  indexable: boolean;
  followLinks: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
}

/** مقدار خالی/پیش‌فرض — همهٔ فیلدها خالی؛ index/follow پیش‌فرض روشن. */
export const EMPTY_SEO: SeoData = {
  seoTitle: "",
  metaDescription: "",
  focusKeyphrase: "",
  canonicalUrl: "",
  indexable: true,
  followLinks: true,
  ogTitle: "",
  ogDescription: "",
  ogImage: "",
};

/** نرمال‌سازی ورودی فرم → SeoData (تحمل ورودی ناقص/غیررشته‌ای). */
export function sanitizeSeoData(raw: unknown): SeoData {
  const r = (raw ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string).slice(0, 2000) : "");
  return {
    seoTitle: str("seoTitle").slice(0, 200),
    metaDescription: str("metaDescription").slice(0, 500),
    focusKeyphrase: str("focusKeyphrase").slice(0, 120),
    canonicalUrl: str("canonicalUrl").slice(0, 500),
    indexable: r.indexable !== false,
    followLinks: r.followLinks !== false,
    ogTitle: str("ogTitle").slice(0, 200),
    ogDescription: str("ogDescription").slice(0, 500),
    ogImage: str("ogImage").slice(0, 500),
  };
}

/** آیا رکورد سئو عملاً خالی است؟ (برای «بدون تنظیم دستی» در فرم‌ها) */
export function isSeoEmpty(s: SeoData): boolean {
  return (
    !s.seoTitle.trim() &&
    !s.metaDescription.trim() &&
    !s.focusKeyphrase.trim() &&
    !s.canonicalUrl.trim() &&
    !s.ogTitle.trim() &&
    !s.ogDescription.trim() &&
    !s.ogImage.trim() &&
    s.indexable &&
    s.followLinks
  );
}

/* ─────────────────────────── سیاست عمومی سئو ─────────────────────────── */

/** سیاست یک نوع محتوا در تنظیمات عمومی سئو. */
export interface SeoTypePolicy {
  /** اجازهٔ حضور در نتایج جست‌وجوی گوگل (ایندکس) */
  index: boolean;
  /** حضور در Sitemap */
  sitemap: boolean;
  /** الگوی پیش‌فرض عنوان سئو — {عنوان} و {سایت} جایگزین می‌شوند؛ خالی = بدون الگو */
  titlePattern: string;
  /** الگوی پیش‌فرض Meta Description */
  descPattern: string;
}

/** سیاست آرشیو دسته/برچسب — فعلاً فقط ایندکس و Sitemap. */
export interface SeoArchivePolicy {
  index: boolean;
  sitemap: boolean;
}

export interface SeoPolicy {
  types: Record<SeoContentType, SeoTypePolicy>;
  archives: Record<SeoArchiveType, SeoArchivePolicy>;
}

/** سیاست پیش‌فرض — همهٔ محتواهای منتشرشده ایندکس و در Sitemap باشند. */
export const DEFAULT_SEO_POLICY: SeoPolicy = {
  types: {
    article: { index: true, sitemap: true, titlePattern: "", descPattern: "" },
    report: { index: true, sitemap: true, titlePattern: "", descPattern: "" },
    program: { index: true, sitemap: true, titlePattern: "", descPattern: "" },
    page: { index: true, sitemap: true, titlePattern: "", descPattern: "" },
  },
  archives: {
    category: { index: true, sitemap: false },
    tag: { index: true, sitemap: false },
  },
};

/** پارس tolerant سیاست سئو از JSON تنظیمات — دادهٔ خراب/قدیمی = پیش‌فرض‌ها. */
export function parseSeoPolicy(raw: string | undefined | null): SeoPolicy {
  const out: SeoPolicy = JSON.parse(JSON.stringify(DEFAULT_SEO_POLICY)) as SeoPolicy;
  let o: Record<string, unknown> = {};
  try {
    const v = JSON.parse(raw ?? "");
    if (v && typeof v === "object") o = v as Record<string, unknown>;
  } catch {
    return out;
  }
  const t = (o.types && typeof o.types === "object" ? o.types : {}) as Record<string, unknown>;
  for (const key of SEO_CONTENT_TYPES) {
    const p = (t[key] && typeof t[key] === "object" ? t[key] : {}) as Record<string, unknown>;
    out.types[key] = {
      index: p.index !== false,
      sitemap: p.sitemap !== false,
      titlePattern: typeof p.titlePattern === "string" ? p.titlePattern.slice(0, 200) : "",
      descPattern: typeof p.descPattern === "string" ? p.descPattern.slice(0, 400) : "",
    };
  }
  const a = (o.archives && typeof o.archives === "object" ? o.archives : {}) as Record<string, unknown>;
  for (const key of ["category", "tag"] as SeoArchiveType[]) {
    const p = (a[key] && typeof a[key] === "object" ? a[key] : {}) as Record<string, unknown>;
    out.archives[key] = {
      index: p.index !== false,
      sitemap: p.sitemap === true,
    };
  }
  return out;
}

/** اعمال الگوی عنوان — {عنوان} و {سایت}؛ الگوی خالی/بی‌جای‌گذار = خود عنوان. */
export function applyTitlePattern(pattern: string, pageTitle: string, siteName: string): string {
  const p = pattern.trim();
  if (!p) return pageTitle;
  const out = p.replaceAll("{عنوان}", pageTitle).replaceAll("{سایت}", siteName);
  return out.includes(pageTitle) ? out : pageTitle;
}

/** اعمال الگوی توضیحات — {خلاصه} و {سایت}. */
export function applyDescPattern(pattern: string, fallbackDesc: string, siteName: string): string {
  const p = pattern.trim();
  if (!p) return fallbackDesc;
  const out = p.replaceAll("{خلاصه}", fallbackDesc).replaceAll("{سایت}", siteName);
  return out.includes(fallbackDesc.slice(0, 20)) || !fallbackDesc ? out : fallbackDesc;
}

/* ─────────────────── محاسبهٔ سئوی مؤثر (رندر نهایی) ─────────────────── */

export interface EffectiveSeoInput {
  contentType: SeoContentType;
  /** رکورد دستی SeoMeta (یا null) */
  seo: SeoData | null;
  /** سیاست عمومی از تنظیمات */
  policy: SeoPolicy;
  /** محتوا منتشر شده است؟ (پیش‌نویس/خصوصی = هرگز ایندکس نمی‌شود) */
  published: boolean;
  /** عنوان اصلی محتوا (fallback عنوان سئو) */
  fallbackTitle: string;
  /** چکیده/خلاصهٔ محتوا (fallback توضیحات متا) */
  fallbackDesc: string;
  /** نام سایت (برند) برای الگوها */
  siteName: string;
}

export interface EffectiveSeo {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  indexable: boolean;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
}

/**
 * سئوی نهایی یک محتوا — ترکیب مقدار دستی + الگوی پیش‌فرض + سیاست نوع محتوا +
 * وضعیت انتشار. قانون: هیچ محتوای منتشرنشده/خصوصی ایندکس نمی‌شود، حتی اگر
 * تنظیم دستی روشن باشد؛ امنیت و سیاست سایت همیشه بر تنظیم فردی مقدم است.
 */
export function effectiveSeo(input: EffectiveSeoInput): EffectiveSeo {
  const { contentType, seo, policy, published, fallbackTitle, fallbackDesc, siteName } = input;
  const typePolicy = policy.types[contentType] ?? DEFAULT_SEO_POLICY.types[contentType];
  const s = seo ?? EMPTY_SEO;
  const title = (s.seoTitle.trim() || applyTitlePattern(typePolicy.titlePattern, fallbackTitle.trim(), siteName) || fallbackTitle.trim()).trim();
  const description = (s.metaDescription.trim() || applyDescPattern(typePolicy.descPattern, stripHtml(fallbackDesc).slice(0, 300).trim(), siteName)).trim();
  const indexable = published && typePolicy.index && s.indexable;
  const follow = s.followLinks;
  return {
    title,
    description,
    canonicalUrl: s.canonicalUrl.trim(),
    robots: indexable ? (follow ? "index, follow" : "index, nofollow") : follow ? "noindex, follow" : "noindex, nofollow",
    indexable,
    ogTitle: s.ogTitle.trim() || title,
    ogDescription: s.ogDescription.trim() || description,
    ogImage: s.ogImage.trim(),
  };
}

/* ─────────────────────────── متن فارسی ─────────────────────────── */

/**
 * نرمال‌سازی متن فارسی برای مقایسه/جست‌وجو — یکسان‌سازی ی و ک عربی، حذف
 * اعراب، یکسان‌سازی نیم‌فاصله/فاصله و علائم. تحلیل سئو با همین نسخه کار
 * می‌کند تا شمارش کلمات و تطبیق عبارت کلیدی برای فارسی درست باشد.
 */
export function normalizeFa(text: string): string {
  return (text ?? "")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // اعراب و کشیده
    .replace(/[\u0649\u06CC\u064A]/g, "ی") // alef maksura / yeh
    .replace(/\u0643/g, "ک") // kaf عربی
    .replace(/\u0623\u0625\u0621/g, "ا")
    .replace(/\u0629/g, "ه")
    .replace(/\u200c/g, " ") // نیم‌فاصله → فاصله (برای تطبیق، نه شمارش کلمه)
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/[«»"'()\[\]{}.,،؛:!?؟…\-–—_/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** شمارش کلمات فارسی — نیم‌فاصله جزو کلمه است (می‌رود = یک کلمه). */
export function countFaWords(text: string): number {
  const t = (text ?? "").replace(/<[^>]*>/g, " ").trim();
  if (!t) return 0;
  return t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** حذف تگ‌های HTML + نرمال‌سازی فاصله‌ها. */
export function stripHtml(html: string): string {
  return (html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** آیا عبارت کلیدی در متن هست؟ (هر دو طرف نرمال‌شده) */
export function faIncludes(haystack: string, needle: string): boolean {
  const h = normalizeFa(haystack);
  const n = normalizeFa(needle);
  return !!n && h.includes(n);
}

/** تعداد تکرار عبارت کلیدی در متن (نرمال‌شده). */
export function faCount(haystack: string, needle: string): number {
  const h = normalizeFa(haystack);
  const n = normalizeFa(needle);
  if (!h || !n) return 0;
  let count = 0;
  let i = h.indexOf(n);
  while (i !== -1) {
    count++;
    i = h.indexOf(n, i + n.length);
  }
  return count;
}

/* ─────────────────── برآورد عرض پیکسلی (محدودیت عنوان/توضیح) ───────────────────
 * گوگل بر اساس پیکسل برش می‌زند نه تعداد کاراکتر. برآورد تقریبی:
 * حروف فارسی/عربی ~۹px، لاتین کوچک ~۹px، بزرگ ~۱۳px، فاصله ~۵px، رقم ~۱۰px
 * در فونت ~20px عنوان نتایج. آستانه‌ها طبق Yoast: عنوان ~۵80px خوب. */

const WIDE_CHARS = /[A-Z\u0660-\u0669\u06F0-\u06F9]/;

export function estimatePixelWidth(text: string): number {
  let px = 0;
  for (const ch of text ?? "") {
    if (ch === " ") px += 5;
    else if (/[ilj|!.,';:`]/.test(ch)) px += 4;
    else if (/[mwMW]/.test(ch)) px += 15;
    else if (WIDE_CHARS.test(ch)) px += 12;
    else px += 9;
  }
  return Math.round(px);
}

export const TITLE_PX_GOOD = 580;
export const TITLE_PX_MAX = 680;
export const DESC_PX_GOOD = 960;
export const DESC_PX_MAX = 1100;

/* ─────────────────────────── تحلیل سئو (Yoast-like) ─────────────────────────── */

export type SeoCheckStatus = "good" | "ok" | "bad";

export interface SeoCheck {
  id: string;
  title: string;
  status: SeoCheckStatus;
  /** توضیح نتیجه — مشکل + راهکار اصلاحی */
  detail: string;
}

export interface SeoAnalysisInput {
  keyphrase: string;
  seoTitle: string;
  metaDescription: string;
  slug: string;
  /** عنوان اصلی محتوا (H1) */
  h1: string;
  /** متن کامل صفحه (HTML ادیتور) */
  contentHtml: string;
  /** عبارت کلیدی در صفحات دیگر هم استفاده شده؟ (از API) */
  keyphraseDuplicates?: number;
  /** آدرس سایت برای تشخیص لینک داخلی */
  siteDomain?: string;
}

/** تحلیل محتوای سئو — بر اساس عبارت کلیدی و محتوای همان صفحه. */
export function analyzeSeo(input: SeoAnalysisInput): SeoCheck[] {
  const checks: SeoCheck[] = [];
  const kp = input.keyphrase.trim();
  const hasKp = !!kp;
  const text = stripHtml(input.contentHtml);
  const firstPara = text.split(/\n+/).map((s) => s.trim()).filter(Boolean)[0] ?? "";
  const words = countFaWords(input.contentHtml);

  /* عبارت کلیدی تعیین شده؟ */
  checks.push(
    hasKp
      ? { id: "kp-set", title: "عبارت کلیدی کانونی", status: "good", detail: `عبارت «${kp}» تعیین شده است؛ تحلیل بر اساس همین عبارت انجام می‌شود.` }
      : {
          id: "kp-set",
          title: "عبارت کلیدی کانونی",
          status: "bad",
          detail: "هنوز عبارت کلیدی تعیین نشده است. عبارتی که کاربر در گوگل جست‌وجو می‌کند (مثلاً «صعود زمستانی دماوند») را در فیلد عبارت کلیدی وارد کنید تا بقیهٔ بررسی‌ها فعال شود.",
        }
  );

  if (hasKp) {
    /* عنوان سئو */
    const inTitle = faIncludes(input.seoTitle, kp);
    const titleStartIdx = input.seoTitle.trim() ? normalizeFa(input.seoTitle).indexOf(normalizeFa(kp)) : -1;
    checks.push(
      inTitle
        ? {
            id: "kp-title",
            title: "عبارت کلیدی در عنوان سئو",
            status: titleStartIdx >= 0 && titleStartIdx <= Math.max(10, Math.floor(normalizeFa(input.seoTitle).length * 0.4)) ? "good" : "ok",
            detail: titleStartIdx >= 0 && titleStartIdx <= Math.max(10, Math.floor(normalizeFa(input.seoTitle).length * 0.4)) ? "عبارت کلیدی در ابتدای عنوان سئو آمده است — عالی." : "عبارت کلیدی در عنوان سئو هست؛ هرچه نزدیکتر به ابتدای عنوان باشد اثر بهتری دارد.",
          }
        : {
            id: "kp-title",
            title: "عبارت کلیدی در عنوان سئو",
            status: "bad",
            detail: "عبارت کلیدی در عنوان سئو پیدا نشد. عنوان سئو را طوری بازنویسی کنید که عبارت کلیدی در آن (ترجیحاً نزدیک ابتدا) بیاید.",
          }
    );

    /* توضیحات متا */
    checks.push(
      faIncludes(input.metaDescription, kp)
        ? { id: "kp-desc", title: "عبارت کلیدی در توضیحات متا", status: "good", detail: "عبارت کلیدی در توضیحات متا آمده است." }
        : { id: "kp-desc", title: "عبارت کلیدی در توضیحات متا", status: "bad", detail: "عبارت کلیدی در توضیحات متا نیست. توضیحات را طوری بنویسید که عبارت کلیدی به‌طور طبیعی در آن بیاید." }
    );

    /* اسلاگ */
    checks.push(
      faIncludes(decodeURIComponent(input.slug ?? ""), kp)
        ? { id: "kp-slug", title: "عبارت کلیدی در نشانی (Slug)", status: "good", detail: "نشانی صفحه شامل عبارت کلیدی است." }
        : { id: "kp-slug", title: "عبارت کلیدی در نشانی (Slug)", status: "ok", detail: "نشانی صفحه عبارت کلیدی را ندارد؛ اگر ممکن است اسلاگ را کوتاه‌تر و مرتبط‌تر با عبارت کلیدی انتخاب کنید (برای فارسی، آوانگاری لاتین هم کافی است)." }
    );

    /* H1 */
    checks.push(
      faIncludes(input.h1, kp)
        ? { id: "kp-h1", title: "عبارت کلیدی در عنوان اصلی (H1)", status: "good", detail: "عنوان اصلی صفحه شامل عبارت کلیدی است." }
        : { id: "kp-h1", title: "عبارت کلیدی در عنوان اصلی (H1)", status: "bad", detail: "عنوان اصلی محتوا (H1) عبارت کلیدی را ندارد. یا عنوان محتوا را اصلاح کنید یا عبارت کلیدی را متناسب با عنوان واقعی انتخاب کنید." }
    );

    /* ابتدای محتوا */
    checks.push(
      faIncludes(firstPara, kp)
        ? { id: "kp-intro", title: "عبارت کلیدی در ابتدای محتوا", status: "good", detail: "عبارت کلیدی در پاراگراف نخست محتوا آمده است." }
        : { id: "kp-intro", title: "عبارت کلیدی در ابتدای محتوا", status: "ok", detail: "عبارت کلیدی در پاراگراف اول دیده نمی‌شود؛ تلاش کنید در ۱۰۰ کلمهٔ اول به‌طور طبیعی به آن اشاره کنید." }
    );

    /* تیترهای H2/H3 */
    const headings = [...input.contentHtml.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) => stripHtml(m[1]));
    const inHeadings = headings.filter((h) => faIncludes(h, kp)).length;
    checks.push(
      headings.length === 0
        ? { id: "kp-subheads", title: "عبارت کلیدی در تیترهای فرعی", status: "ok", detail: "محتوا تیتر فرعی (H2/H3) ندارد؛ افزودن تیترهای ساختاری هم خوانایی و هم سئو را بهتر می‌کند." }
        : inHeadings > 0
          ? { id: "kp-subheads", title: "عبارت کلیدی در تیترهای فرعی", status: "good", detail: `عبارت کلیدی در ${inHeadings === 1 ? "یک تیتر فرعی" : `${inHeadings} تیتر فرعی`} آمده است.` }
          : { id: "kp-subheads", title: "عبارت کلیدی در تیترهای فرعی", status: "ok", detail: "هیچ‌کدام از تیترهای H2/H3 عبارت کلیدی را ندارند؛ حداقل در یکی از تیترهای فرعی به آن اشاره کنید." }
    );

    /* چگالی تکرار */
    const density = words > 0 ? (faCount(text, kp) * normalizeFa(kp).split(" ").length) / words : 0;
    checks.push(
      density >= 0.005 && density <= 0.035
        ? { id: "kp-density", title: "تکرار طبیعی عبارت کلیدی در متن", status: "good", detail: `چگالی عبارت کلیدی حدود ${(density * 100).toFixed(1)}٪ است — در بازهٔ طبیعی.` }
        : density > 0.035
          ? { id: "kp-density", title: "تکرار طبیعی عبارت کلیدی در متن", status: "bad", detail: `چگالی عبارت کلیدی ${(density * 100).toFixed(1)}٪ است — بیش از حد. تکرار مصنوعی می‌تواند به عنوان Keyword Stuffing دیده شود؛ بخشی از تکرارها را با مترادف جایگزین کنید.` }
          : { id: "kp-density", title: "تکرار طبیعی عبارت کلیدی در متن", status: "ok", detail: "عبارت کلیدی کمتر از حد معمول در متن تکرار شده؛ اگر محتوا اجازه می‌دهد چند بار دیگر به‌طور طبیعی از آن استفاده کنید." }
    );

    /* یکتایی عبارت کلیدی */
    if (typeof input.keyphraseDuplicates === "number") {
      checks.push(
        input.keyphraseDuplicates === 0
          ? { id: "kp-unique", title: "یکتایی عبارت کلیدی در سایت", status: "good", detail: "این عبارت کلیدی در صفحهٔ دیگری از سایت استفاده نشده است." }
          : {
              id: "kp-unique",
              title: "یکتایی عبارت کلیدی در سایت",
              status: input.keyphraseDuplicates <= 1 ? "ok" : "bad",
              detail: `این عبارت کلیدی در ${input.keyphraseDuplicates === 1 ? "۱ صفحهٔ دیگر" : `${input.keyphraseDuplicates} صفحهٔ دیگر`} هم استفاده شده است. بهتر است هر صفحهٔ سایت روی یک عبارت کلیدی متمایز بهینه شود تا صفحات با هم رقابت نکنند.`,
            }
      );
    }
  }

  /* طول عنوان سئو (پیکسل تقریبی) */
  const titlePx = estimatePixelWidth(input.seoTitle);
  checks.push(
    !input.seoTitle.trim()
      ? { id: "title-len", title: "طول عنوان سئو", status: "bad", detail: "عنوان سئو خالی است؛ تا زمان تکمیل، از عنوان اصلی محتوا استفاده می‌شود." }
      : titlePx <= TITLE_PX_GOOD
        ? { id: "title-len", title: "طول عنوان سئو", status: "good", detail: `عرض تقریبی عنوان ${titlePx} پیکسل است — در بازهٔ امن نمایش کامل.` }
        : titlePx <= TITLE_PX_MAX
          ? { id: "title-len", title: "طول عنوان سئو", status: "ok", detail: `عرض تقریبی عنوان ${titlePx} پیکسل است؛ ممکن است در نتایج گوگل بریده شود. کوتاه‌ترش کنید.` }
          : { id: "title-len", title: "طول عنوان سئو", status: "bad", detail: `عرض تقریبی عنوان ${titlePx} پیکسل است — در نتایج گوگل قطعاً بریده می‌شود. عنوان را به حدود ۶۰ درصد طول فعلی کاهش دهید.` }
  );

  /* طول توضیحات متا */
  const descPx = estimatePixelWidth(input.metaDescription);
  checks.push(
    !input.metaDescription.trim()
      ? { id: "desc-len", title: "طول توضیحات متا", status: "bad", detail: "توضیحات متا خالی است؛ تا زمان تکمیل، از چکیدهٔ محتوا استفاده می‌شود. یک توضیح ۱۲۰ تا ۱۶۰ نویسه‌ای بنویسید." }
      : descPx <= DESC_PX_GOOD
        ? { id: "desc-len", title: "طول توضیحات متا", status: "good", detail: `عرض تقریبی توضیحات ${descPx} پیکسل (${input.metaDescription.length} نویسه) — مناسب.` }
        : descPx <= DESC_PX_MAX
          ? { id: "desc-len", title: "طول توضیحات متا", status: "ok", detail: `عرض تقریبی توضیحات ${descPx} پیکسل است؛ انتهای آن ممکن است در نتایج نمایش داده نشود.` }
          : { id: "desc-len", title: "طول توضیحات متا", status: "bad", detail: `توضیحات متا بسیار طولانی است (${descPx} پیکسل) — به حدود ۱۶۰ نویسه محدود کنید.` }
  );

  /* طول محتوا */
  checks.push(
    words >= 300
      ? { id: "content-len", title: "حجم محتوا", status: "good", detail: `محتوا ${words.toLocaleString("fa-IR")} کلمه دارد — برای رتبه‌گیری کافی است.` }
      : words >= 120
        ? { id: "content-len", title: "حجم محتوا", status: "ok", detail: `محتوا فقط ${words.toLocaleString("fa-IR")} کلمه دارد؛ محتوای کامل‌تر (۳۰۰+ کلمه) شانس بهتری دارد.` }
        : { id: "content-len", title: "حجم محتوا", status: "bad", detail: `محتوا بسیار کوتاه است (${words.toLocaleString("fa-IR")} کلمه). محتوای کمتر از ۱۲۰ کلمه معمولاً برای رتبه‌گیری کافی نیست.` }
  );

  /* تصاویر و Alt */
  const imgs = [...input.contentHtml.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const noAlt = imgs.filter((tag) => !/\balt\s*=\s*["'][^"']+["']/i.test(tag)).length;
  checks.push(
    imgs.length === 0
      ? { id: "images", title: "تصاویر و متن جایگزین", status: "ok", detail: "محتوا تصویری ندارد؛ افزودن تصویر مرتبط با alt توصیفی جذابیت نتیجه را بیشتر می‌کند." }
      : noAlt === 0
        ? { id: "images", title: "تصاویر و متن جایگزین", status: "good", detail: `همهٔ ${imgs.length} تصویر متن جایگزین (alt) دارند.` }
        : { id: "images", title: "تصاویر و متن جایگزین", status: "bad", detail: `${noAlt} تصویر از ${imgs.length} تصویر بدون متن جایگزین (alt) است. برای هر تصویر alt توصیفی — ترجیحاً شامل عبارت کلیدی در صورت طبیعی بودن — بنویسید.` }
  );

  /* لینک داخلی و خارجی */
  const hrefs = [...input.contentHtml.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  const domain = (input.siteDomain ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const internal = hrefs.filter((h) => h.startsWith("/") || h.startsWith("#") || (domain && h.includes(domain))).length;
  const external = hrefs.filter((h) => /^https?:\/\//i.test(h) && domain && !h.includes(domain)).length;
  checks.push(
    internal > 0
      ? { id: "internal-links", title: "لینک داخلی", status: "good", detail: `${internal} لینک داخلی در محتوا هست — به گوگل کمک می‌کند ساختار سایت را بشناسد.` }
      : { id: "internal-links", title: "لینک داخلی", status: "ok", detail: "هیچ لینکی به صفحات دیگر همین سایت نیست؛ حداقل یک لینک داخلی مرتبط (مثلاً به یک برنامه یا مقالهٔ هم‌موضوع) اضافه کنید." }
  );
  checks.push(
    external > 0
      ? { id: "external-links", title: "لینک خارجی مرتبط", status: "good", detail: `${external} لینک خارجی در محتوا هست — ارجاع به منابع معتبر اعتبار صفحه را بالا می‌برد.` }
      : { id: "external-links", title: "لینک خارجی مرتبط", status: "ok", detail: "لینک خارجی وجود ندارد؛ در صورت وجود منبع معتبر مرتبط (سازمان هواشناسی، فدراسیون و…) به آن اشاره کنید." }
  );

  return checks;
}

/** جمع‌بندی امتیاز تحلیل — 0 تا 100 برای نمایش دایرهٔ پیشرفت. */
export function seoScore(checks: SeoCheck[]): number {
  if (checks.length === 0) return 0;
  const w = (s: SeoCheckStatus) => (s === "good" ? 1 : s === "ok" ? 0.5 : 0);
  return Math.round((checks.reduce((sum, c) => sum + w(c.status), 0) / checks.length) * 100);
}

/* ─────────────────────────── Schema.org JSON-LD ───────────────────────────
 * فقط دادهٔ واقعی محتوا در اسکیما می‌نشیند — امتیاز، قیمت و اطلاعات رویداد
 * بدون دادهٔ واقعی هرگز تولید نمی‌شوند. */

export interface JsonLdArticleInput {
  /** فقط برای مستندسازی — در خروجی تاثیری ندارد */
  type?: "article" | "report";
  /** نسبی (/articles/x) یا مطلق — در خروجی مطلق می‌شود */
  url: string;
  title: string;
  description: string;
  image?: string;
  datePublished?: string;
  authorName?: string;
  siteName: string;
  /** ریشهٔ سایت مطلق — https://alpnavardan.ir ؛ خالی = از url استخراج می‌شود */
  siteUrl?: string;
  inLanguage?: string;
}

/** URL مطلق — نسبی با ریشهٔ سایت یا خودِ صفحه (کلاینت) ترکیب می‌شود. */
export function resolveLdUrl(url: string, siteUrl?: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const root = siteUrl?.trim() || (typeof window !== "undefined" ? window.location.origin : "");
  return `${root.replace(/\/$/, "")}/${url.replace(/^(\/+)/, "")}`;
}

export function buildArticleJsonLd(input: JsonLdArticleInput): Record<string, unknown> {
  const url = resolveLdUrl(input.url, input.siteUrl);
  const root = siteRootOf(url);
  const out: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.title,
    url,
    description: input.description || undefined,
    inLanguage: input.inLanguage ?? "fa-IR",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    publisher: { "@type": "Organization", name: input.siteName },
    isPartOf: { "@type": "WebSite", name: input.siteName, url: root },
  };
  if (input.image) out.image = [resolveLdUrl(input.image, root)];
  if (input.datePublished) out.datePublished = input.datePublished;
  if (input.authorName?.trim()) out.author = { "@type": "Person", name: input.authorName.trim() };
  return out;
}

/** ریشهٔ یک URL مطلق — نامعتبر = رشتهٔ خالی (بدون شکستن خروجی). */
function siteRootOf(url: string): string {
  try {
    return new URL(url).origin + "/";
  } catch {
    return "/";
  }
}

export interface JsonLdEventInput {
  url: string;
  title: string;
  description: string;
  startDate: string;
  endDate?: string;
  locationName: string;
  siteName: string;
  image?: string;
  organizerName?: string;
  siteUrl?: string;
}

export function buildEventJsonLd(input: JsonLdEventInput): Record<string, unknown> {
  const out: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: input.title,
    url: resolveLdUrl(input.url, input.siteUrl),
    description: input.description || undefined,
    startDate: input.startDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: input.locationName, address: { "@type": "PostalAddress", addressCountry: "IR", addressLocality: input.locationName } },
    organizer: { "@type": "Organization", name: input.organizerName?.trim() || input.siteName },
  };
  if (input.endDate) out.endDate = input.endDate;
  if (input.image) out.image = [resolveLdUrl(input.image, input.siteUrl)];
  return out;
}

/** اسکیمای برنامهٔ سفر — Event فقط وقتی اطلاعات یک رویداد واقعی و مشخص باشد. */
export function programEventEligible(p: {
  title: string;
  startISO: string;
  status: string;
  province: string;
  cityRegion: string;
}): boolean {
  return (
    !!p.title.trim() &&
    !!p.startISO.trim() &&
    !!p.province.trim() &&
    !!p.cityRegion.trim() &&
    p.status !== "لغو شده" &&
    p.status !== "به‌زودی"
  );
}

export interface JsonLdWebPageInput {
  url: string;
  title: string;
  description: string;
  siteName: string;
  image?: string;
  siteUrl?: string;
}

export function buildWebPageJsonLd(input: JsonLdWebPageInput): Record<string, unknown> {
  const url = resolveLdUrl(input.url, input.siteUrl);
  const out: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: input.title,
    url,
    description: input.description || undefined,
    inLanguage: "fa-IR",
    isPartOf: { "@type": "WebSite", name: input.siteName, url: siteRootOf(url) },
  };
  if (input.image) out.image = resolveLdUrl(input.image, input.siteUrl || siteRootOf(url));
  return out;
}

/** مسیر سلسله‌مراتبی صفحه — BreadcrumbList؛ urlهای نسبی با ریشهٔ سایت مطلق می‌شوند */
export function buildBreadcrumbJsonLd(trail: { name: string; url: string }[], siteUrl?: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: resolveLdUrl(item.url, siteUrl),
    })),
  };
}

/* ─────────────────────────── ابزارهای متفرقه ─────────────────────────── */

/** شناسهٔ تگ JSON-LD صفحه (بین SSR و کلاینت مشترک) */
export const PAGE_JSONLD_ID = "page-seo-jsonld";

/** ساخت URL مطلق با دامنهٔ تنظیمات. */
export function absoluteUrl(domain: string, path: string): string {
  const host = (domain || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `https://${host || "alpnavardan.ir"}${clean}`;
}
