/**
 * سئوی سمت سرور — دادهٔ محتوا + SeoMeta را از دیتابیس می‌خواند و متادیتای
 * صفحه (Metadata در Next) + JSON-LD می‌سازد. مسیرهای SSR محتوا
 * (articles/[slug]، reports/[slug]، programs/[slug]، [slug]) از همین‌جا
 * استفاده می‌کنند تا خروجی سئو واقعاً در HTML عمومی تولید شود.
 */
import { cache } from "react";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { decodePathSegment } from "@/lib/slug";
import { getSettings } from "@/lib/settings";
import { SITE_SETTINGS_DEFAULTS, parseCustomPages, staticPageSlug } from "@/lib/site-settings";
import {
  effectiveSeo,
  parseSeoPolicy,
  sanitizeSeoData,
  buildArticleJsonLd,
  buildWebPageJsonLd,
  buildEventJsonLd,
  buildBreadcrumbJsonLd,
  programEventEligible,
  stripHtml,
  type EffectiveSeo,
  type SeoContentType,
  type SeoData,
} from "@/lib/seo";

/* ── سئوی ذخیره‌شدهٔ یک محتوا (null = بدون تنظیم دستی) ── */
export async function storedSeo(contentType: SeoContentType, contentId: string): Promise<SeoData | null> {
  if (!contentId) return null;
  try {
    const row = await db.seoMeta.findUnique({ where: { contentType_contentId: { contentType, contentId } } });
    return row ? sanitizeSeoData(row) : null;
  } catch {
    return null;
  }
}

/** دامنه + نام سایت از تنظیمات — کش‌شدهٔ درخواست. */
export const siteContext = cache(async () => {
  const s = await getSettings();
  return {
    settings: s,
    siteName: s.clubName.trim() || SITE_SETTINGS_DEFAULTS.clubName,
    domain: s.domain.trim() || SITE_SETTINGS_DEFAULTS.domain,
    policy: parseSeoPolicy(s.seoPolicy),
  };
});

/* ── مقاله ── */

export const articlePageData = cache(async (slugRaw: string) => {
  const slug = decodePathSegment(slugRaw);
  const article = await db.article.findUnique({ where: { slug } }).catch(() => null);
  if (!article || article.published === false) return null;
  const { siteName, domain, policy } = await siteContext();
  const seo = await storedSeo("article", article.slug);
  const eff = effectiveSeo({
    contentType: "article",
    seo,
    policy,
    published: true,
    fallbackTitle: article.title,
    fallbackDesc: article.excerpt,
    siteName,
  });
  const url = `https://${domain}/articles/${encodeURIComponent(article.slug)}`;
  return { article, seo, eff, url, domain, siteName };
});

/* ── گزارش سفر ── */

export const reportPageData = cache(async (slugRaw: string) => {
  const slug = decodePathSegment(slugRaw);
  const report = await db.report.findUnique({ where: { slug } }).catch(() => null);
  if (!report || report.published === false) return null;
  const { siteName, domain, policy } = await siteContext();
  const seo = await storedSeo("report", report.id);
  const eff = effectiveSeo({
    contentType: "report",
    seo,
    policy,
    published: true,
    fallbackTitle: report.title,
    fallbackDesc: report.subtitle || report.excerpt,
    siteName,
  });
  const url = `https://${domain}/reports/${encodeURIComponent(report.slug)}`;
  return { report, seo, eff, url, domain, siteName };
});

/* ── برنامهٔ سفر ── */

export const programPageData = cache(async (slugRaw: string) => {
  const slug = decodePathSegment(slugRaw);
  const program = await db.program.findUnique({ where: { slug } }).catch(() => null);
  if (!program || program.published === false) return null;
  const { siteName, domain, policy } = await siteContext();
  const seo = await storedSeo("program", program.id);
  const eff = effectiveSeo({
    contentType: "program",
    seo,
    policy,
    published: true,
    fallbackTitle: program.title,
    fallbackDesc: program.summary,
    siteName,
  });
  const url = `https://${domain}/programs/${encodeURIComponent(program.slug)}`;
  return { program, seo, eff, url, domain, siteName };
});

/* ── صفحهٔ ایستا / دستی ── */

export interface PageKind {
  kind: "static" | "custom";
  /** static: about|terms|privacy — custom: شناسهٔ صفحهٔ دستی */
  key: string;
  title: string;
  slug: string;
  html: string;
  excerpt: string;
  published: boolean;
  /** تاریخ آخرین تغییر واقعی محتوا (Setting.updatedAt یا updatedAt صفحه) */
  updatedAt?: Date;
}

/** صفحهٔ تک‌سگمنت — تطبیق با صفحات ایستا و دستی بر اساس اسلاگ فعال. */
export const topPageData = cache(async (slugRaw: string): Promise<PageKind | null> => {
  const slug = decodePathSegment(slugRaw);
  const { settings, siteName, domain, policy } = await siteContext();

  /* صفحات ایستا — درباره ما / شرایط / حریم خصوصی (با اسلاگ قابل تنظیم) */
  const staticDefs: { seed: "about" | "terms" | "privacy"; title: string; contentKey: "pageAbout" | "pageTerms" | "pagePrivacy"; excerptKey: "pageAboutExcerpt" | "pageTermsExcerpt" | "pagePrivacyExcerpt" }[] = [
    { seed: "about", title: "درباره ما", contentKey: "pageAbout", excerptKey: "pageAboutExcerpt" },
    { seed: "terms", title: "شرایط استفاده", contentKey: "pageTerms", excerptKey: "pageTermsExcerpt" },
    { seed: "privacy", title: "حریم خصوصی", contentKey: "pagePrivacy", excerptKey: "pagePrivacyExcerpt" },
  ];
  for (const def of staticDefs) {
    if (staticPageSlug(settings, def.seed) !== slug) continue;
    const html = (settings[def.contentKey] ?? "").trim();
    const row = await db.setting.findUnique({ where: { key: def.contentKey } }).catch(() => null);
    return {
      kind: "static",
      key: def.seed,
      title: def.title,
      slug,
      html,
      excerpt: (settings[def.excerptKey] ?? "").trim(),
      published: true, // صفحات ایستای اصلی همیشه فعال‌اند — از منوی سایت به آن‌ها لینک می‌شود
      updatedAt: row?.updatedAt,
    };
  }

  /* صفحات دستی «مقالات/صفحات ← افزودن صفحهٔ جدید» */
  for (const pg of parseCustomPages(settings.customPages)) {
    if (pg.slug !== slug) continue;
    return {
      kind: "custom",
      key: pg.id,
      title: pg.title,
      slug: pg.slug,
      html: pg.html,
      excerpt: (pg.excerpt ?? "").trim(),
      published: pg.published !== false,
      updatedAt: pg.updatedAt ? new Date(pg.updatedAt) : undefined,
    };
  }
  return null;
});

/** سئوی مؤثر یک صفحهٔ ایستا/دستی (contentType = page). */
export async function pageEffectiveSeo(page: PageKind): Promise<{ eff: EffectiveSeo; url: string; siteName: string; domain: string }> {
  const { siteName, domain, policy } = await siteContext();
  const seo = await storedSeo("page", page.key);
  const eff = effectiveSeo({
    contentType: "page",
    seo,
    policy,
    published: page.published,
    fallbackTitle: page.title,
    fallbackDesc: page.excerpt || stripHtml(page.html).slice(0, 300),
    siteName,
  });
  const url = `https://${domain}/${encodeURIComponent(page.slug)}`;
  return { eff, url, siteName, domain };
}

/* ── ساخت Metadata از سئوی مؤثر ── */

export function seoToMetadata(
  eff: EffectiveSeo,
  opts: { url: string; type: "article" | "website"; image?: string; noIndexOverride?: boolean }
): Metadata {
  const image = (eff.ogImage || opts.image || "").trim();
  return {
    title: eff.title,
    description: eff.description || undefined,
    alternates: { canonical: eff.canonicalUrl || opts.url },
    robots: {
      index: opts.noIndexOverride ? false : eff.indexable,
      follow: eff.robots.includes("follow"),
      googleBot: opts.noIndexOverride
        ? { index: false, follow: eff.robots.includes("follow") }
        : undefined,
    },
    openGraph: {
      title: eff.ogTitle || eff.title,
      description: eff.ogDescription || eff.description || undefined,
      url: opts.url,
      siteName: undefined,
      type: opts.type === "article" ? "article" : "website",
      locale: "fa_IR",
      images: image ? [{ url: image.startsWith("http") || image.startsWith("/") ? image : `/${image}` }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: eff.ogTitle || eff.title,
      description: (eff.ogDescription || eff.description).slice(0, 200) || undefined,
      images: image ? [image] : undefined,
    },
  };
}

/* ── JSON-LD محتوا ── */

export function articleJsonLd(a: {
  url: string;
  title: string;
  description: string;
  image?: string;
  datePublished?: string;
  authorName?: string;
  siteName: string;
}): string {
  return JSON.stringify(buildArticleJsonLd(a));
}

export function pageJsonLd(p: { url: string; title: string; description: string; siteName: string; image?: string }): string {
  return JSON.stringify(buildWebPageJsonLd(p));
}

/** اسکیمای برنامه — WebPage همیشه + Event فقط با اطلاعات رویداد واقعی. */
export function programJsonLd(p: {
  url: string;
  title: string;
  description: string;
  image?: string;
  startISO: string;
  endISO?: string;
  status: string;
  province: string;
  cityRegion: string;
  siteName: string;
  organizerName?: string;
}): string[] {
  const out = [JSON.stringify(buildWebPageJsonLd({ url: p.url, title: p.title, description: p.description, siteName: p.siteName, image: p.image }))];
  if (programEventEligible(p)) {
    out.push(
      JSON.stringify(
        buildEventJsonLd({
          url: p.url,
          title: p.title,
          description: p.description,
          startDate: p.startISO,
          endDate: p.endISO || undefined,
          locationName: `${p.province}، ${p.cityRegion}`,
          siteName: p.siteName,
          image: p.image,
          organizerName: p.organizerName,
        })
      )
    );
  }
  return out;
}

export function breadcrumbJsonLd(trail: { name: string; url: string }[]): string {
  return JSON.stringify(buildBreadcrumbJsonLd(trail));
}
