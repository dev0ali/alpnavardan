/**
 * ساخت نقشهٔ سایت (Sitemap) — تولید مشترک فایل‌های XML واقعی و کاوشگر پنل.
 *
 * ساختار: Sitemap Index در /sitemap.xml + نقشه‌های فرعی در /sitemap/[type]
 * (home | programs | articles | reports | pages | peaks). قوانین تولید:
 *  - فقط صفحات عمومی و قابل ایندکس (پیش‌نویس/خصوصی/Noindex حذف)
 *  - URL تکراری و Canonicalدارِ به جای دیگر وارد نمی‌شوند
 *  - پارامترهای فیلتر و جست‌وجوی داخلی وارد نمی‌شوند
 *  - lastmod فقط وقتی تاریخ واقعی معتبری در دیتابیس هست
 */
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { SITE_SETTINGS_DEFAULTS, parseCustomPages, staticPageSlug } from "@/lib/site-settings";
import { parseSeoPolicy, type SeoPolicy } from "@/lib/seo";
import { peakUrlName } from "@/lib/slug";

export type SitemapSectionType = "home" | "programs" | "articles" | "reports" | "pages" | "peaks";

export interface SitemapUrl {
  loc: string;
  lastmod?: string;
}

export interface SitemapSection {
  type: SitemapSectionType;
  /** نام فارسی بخش */
  label: string;
  /** آدرس نقشهٔ فرعی */
  sitemapUrl: string;
  urls: SitemapUrl[];
  /** فعال در Sitemap؟ (از سیاست سئو) */
  enabled: boolean;
  /** آخرین زمان به‌روزرسانی ساخت (تولید) */
  generatedAt: string;
}

export const SITEMAP_SECTION_LABELS: Record<SitemapSectionType, string> = {
  home: "صفحات اصلی سایت",
  programs: "برنامه‌های سفر",
  articles: "مقالات",
  reports: "گزارش‌های سفر",
  pages: "صفحات",
  peaks: "قله‌ها",
};

const iso = (raw: string | undefined | null): string | undefined => {
  if (!raw) return undefined;
  const d = new Date(raw);
  return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
};

/** شناسهٔ محتوایی نوع بخش سئو → contentType سیاست */
function policyKeyFor(type: SitemapSectionType): "article" | "report" | "program" | "page" | null {
  switch (type) {
    case "articles":
      return "article";
    case "reports":
      return "report";
    case "programs":
      return "program";
    case "pages":
      return "page";
    default:
      return null;
  }
}

/** مجموعهٔ contentIdهای دارای رکورد سئو با indexable=false (از نقشه حذف می‌شوند). */
async function noindexIds(contentType: string): Promise<Set<string>> {
  try {
    const rows = await db.seoMeta.findMany({ where: { contentType, indexable: false }, select: { contentId: true } });
    return new Set(rows.map((r) => r.contentId));
  } catch {
    return new Set();
  }
}

/** contentId محتوایی که رکورد سئوی Canonical خارجی (به صفحهٔ دیگر) دارد. */
async function canonicalRedirectedIds(contentType: string): Promise<Set<string>> {
  try {
    const rows = await db.seoMeta.findMany({ where: { contentType }, select: { contentId: true, canonicalUrl: true } });
    const out = new Set<string>();
    for (const r of rows) {
      const c = (r.canonicalUrl ?? "").trim();
      // Canonical معتبرِ متفاوت از صفحهٔ خودش → از نقشه حذف (URL تکراری/ادغام‌شده)
      if (c && /^https?:\/\//i.test(c)) out.add(r.contentId);
    }
    return out;
  } catch {
    return new Set();
  }
}

/**
 * ساخت همهٔ بخش‌های نقشهٔ سایت از دیتابیس — منبع واحد صدق برای فایل‌های XML و
 * کاوشگر پنل. هر شکست جدول، آن بخش را خالی تحویل می‌دهد (نقشه خراب نمی‌شود).
 */
export async function buildSitemapSections(): Promise<{ sections: SitemapSection[]; host: string; policy: SeoPolicy }> {
  const s = await getSettings();
  const host = `https://${s.domain.trim() || SITE_SETTINGS_DEFAULTS.domain}`;
  const policy = parseSeoPolicy(s.seoPolicy);
  const generatedAt = new Date().toISOString();
  const sections: SitemapSection[] = [];

  const push = (type: SitemapSectionType, urls: SitemapUrl[], enabled: boolean) => {
    // URLهای تکراری (اسلاگ تکراری میان منابع مختلف هم) حذف می‌شوند
    const seen = new Set<string>();
    const unique = urls.filter((u) => (seen.has(u.loc) ? false : (seen.add(u.loc), true)));
    sections.push({
      type,
      label: SITEMAP_SECTION_LABELS[type],
      sitemapUrl: `${host}/sitemap/${type}`,
      urls: unique,
      enabled,
      generatedAt,
    });
  };

  /* ── صفحات اصلی ── */
  const homeUrls: SitemapUrl[] = [
    { loc: `${host}/` },
    { loc: `${host}/programs` },
    { loc: `${host}/programs/calendar` },
    { loc: `${host}/peaks` },
    { loc: `${host}/articles` },
    { loc: `${host}/reports` },
    { loc: `${host}/gallery` },
    { loc: `${host}/${staticPageSlug(s, "about")}` },
    { loc: `${host}/contact` },
  ];
  // شرایط و حریم خصوصی فقط وقتی متن‌شان در پنل ثبت شده باشد (صفحهٔ واقعی و معتبر)
  if (s.pageTerms.trim()) homeUrls.push({ loc: `${host}/${staticPageSlug(s, "terms")}` });
  if (s.pagePrivacy.trim()) homeUrls.push({ loc: `${host}/${staticPageSlug(s, "privacy")}` });
  push("home", homeUrls, true);

  /* ── برنامه‌ها — منتشرشده؛ اجراشده‌ها به‌خاطر پایان تاریخ حذف نمی‌شوند ── */
  const programOff = await noindexIds("program");
  const programCanon = await canonicalRedirectedIds("program");
  try {
    const rows = await db.program.findMany({
      where: { published: true },
      select: { id: true, slug: true, createdAt: true },
    });
    push(
      "programs",
      rows
        .filter((p) => !programOff.has(p.id) && !programCanon.has(p.id) && p.slug)
        .map((p) => ({ loc: `${host}/programs/${encodeURIComponent(p.slug)}`, lastmod: iso(p.createdAt as unknown as string) })),
      policy.types.program.sitemap
    );
  } catch {
    push("programs", [], policy.types.program.sitemap);
  }

  /* ── مقالات — فقط منتشرشده ── */
  const articleOff = await noindexIds("article");
  const articleCanon = await canonicalRedirectedIds("article");
  try {
    const rows = await db.article.findMany({
      where: { published: true },
      select: { slug: true, publishedISO: true },
    });
    push(
      "articles",
      rows
        .filter((a) => !articleOff.has(a.slug) && !articleCanon.has(a.slug) && a.slug)
        .map((a) => ({ loc: `${host}/articles/${encodeURIComponent(a.slug)}`, lastmod: iso(a.publishedISO) })),
      policy.types.article.sitemap
    );
  } catch {
    push("articles", [], policy.types.article.sitemap);
  }

  /* ── گزارش‌های سفر — فقط منتشرشده (قبلاً پیش‌نویس‌ها هم می‌آمدند) ── */
  const reportOff = await noindexIds("report");
  const reportCanon = await canonicalRedirectedIds("report");
  try {
    const rows = await db.report.findMany({
      where: { published: true },
      select: { id: true, slug: true, dateISO: true },
    });
    push(
      "reports",
      rows
        .filter((r) => !reportOff.has(r.id) && !reportCanon.has(r.id) && r.slug)
        .map((r) => ({ loc: `${host}/reports/${encodeURIComponent(r.slug)}`, lastmod: iso(r.dateISO) })),
      policy.types.report.sitemap
    );
  } catch {
    push("reports", [], policy.types.report.sitemap);
  }

  /* ── صفحات — دستی (منتشرشده) + صفحات ایستای دارای محتوا ── */
  const pageOff = await noindexIds("page");
  const pageCanon = await canonicalRedirectedIds("page");
  const pageUrls: SitemapUrl[] = [];
  for (const pg of parseCustomPages(s.customPages)) {
    if (pg.published === false) continue; // پیش‌نویس
    if (pageOff.has(pg.id) || pageCanon.has(pg.id)) continue;
    pageUrls.push({ loc: `${host}/${encodeURIComponent(pg.slug)}`, lastmod: iso(pg.updatedAt) || undefined });
  }
  push("pages", pageUrls, policy.types.page.sitemap);

  /* ── قله‌ها — بدون وضعیت پیش‌نویس ── */
  try {
    const rows = await db.peak.findMany({
      where: { status: { not: "پیش‌نویس" } },
      select: { name: true },
    });
    push(
      "peaks",
      rows.filter((p) => p.name).map((p) => ({ loc: `${host}/peaks/${encodeURIComponent(peakUrlName(p.name))}` })),
      true
    );
  } catch {
    push("peaks", [], true);
  }

  return { sections, host, policy };
}

/* ───────────────────── تولید XML ───────────────────── */

const xmlEscape = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Sitemap Index — فهرست نقشه‌های فرعی فعال. */
export function renderSitemapIndex(sections: SitemapSection[]): string {
  const items = sections
    .filter((sec) => sec.enabled)
    .map(
      (sec) =>
        `  <sitemap>\n    <loc>${xmlEscape(sec.sitemapUrl)}</loc>\n    <lastmod>${sec.generatedAt}</lastmod>\n  </sitemap>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`;
}

/** نقشهٔ فرعی — urlset یک نوع محتوا. */
export function renderUrlset(urls: SitemapUrl[]): string {
  const items = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${xmlEscape(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}\n  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}

/* ───────────────────── robots.txt ───────────────────── */

/** robots.txt پیش‌فرض سایت — همیشه با خط Sitemap هم‌گام با دامنهٔ تنظیمات. */
export function defaultRobotsTxt(domain: string): string {
  const host = `https://${(domain || SITE_SETTINGS_DEFAULTS.domain).trim().replace(/^https?:\/\//, "")}`;
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /cgpanel",
    "Disallow: /admin",
    "Disallow: /api/",
    "",
    `Sitemap: ${host}/sitemap.xml`,
    "",
  ].join("\n");
}

/** فایل نهایی robots.txt — محتوای سفارشی پنل یا پیش‌فرض خودکار. */
export function buildRobotsTxt(custom: string, domain: string): string {
  const customTrim = (custom ?? "").trim();
  return customTrim ? `${customTrim}\n` : defaultRobotsTxt(domain);
}

/**
 * اعتبارسنجی ساختار robots.txt — خطای سخت (بدون User-agent) و هشدارهای
 * آموزشی (Disallow روی مسیرهایی که Noindex دارند).
 */
export function validateRobotsTxt(content: string): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = (content ?? "").split(/\r?\n/).map((l) => l.trim());
  const nonComment = lines.filter((l) => l && !l.startsWith("#"));
  if (nonComment.length === 0) errors.push("فایل خالی است — دست‌کم یک قانون User-agent لازم است.");
  const hasUserAgent = nonComment.some((l) => /^user-agent\s*:/i.test(l));
  if (nonComment.length > 0 && !hasUserAgent) errors.push("هیچ خط User-agent وجود ندارد — قانون بدون عامل خزنده بی‌معنی است.");
  for (const l of nonComment) {
    if (/^(user-agent|allow|disallow|sitemap|crawl-delay)\s*:/i.test(l)) continue;
    errors.push(`خط ناشناخته: «${l}» — فقط User-agent، Allow، Disallow، Sitemap و Crawl-delay مجاز است.`);
  }
  // هشدار آموزشی: مسدود کردن مسیرها با Disallow یعنی گوگل نمی‌تواند Noindex همان مسیر را بخواند
  const disallowRoot = nonComment.some((l) => /^disallow:\s*\/\s*$/i.test(l));
  if (disallowRoot) {
    warnings.push("کل سایت (Disallow: /) برای همهٔ عامل‌ها مسدود شده — اگر منظورتان حذف از نتایج گوگل نیست، این قانون را بردارید.");
  }
  const hasSitemap = nonComment.some((l) => /^sitemap\s*:/i.test(l));
  if (!hasSitemap) {
    warnings.push("خط Sitemap وجود ندارد — پیشنهاد می‌شود آدرس نقشهٔ سایت را اضافه کنید تا کشف آن سریع‌تر شود.");
  }
  return { errors, warnings };
}
