import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";
import AppShell from "@/components/site/app-shell";
import { reportPageData, seoToMetadata, articleJsonLd, breadcrumbJsonLd } from "@/lib/seo-server";
import { PAGE_JSONLD_ID } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * صفحهٔ SSR گزارش سفر — مدل سئو دقیقاً همان مدل مشترک مقالات است (SeoMeta با
 * contentType=report)؛ اسکیما Article + BreadcrumbList. گزارش منتشرنشده = ۴۰۴.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await reportPageData(slug);
  if (!data) return { robots: { index: false, follow: false } };
  return seoToMetadata(data.eff, {
    url: data.url,
    type: "article",
    image: data.report.cover,
  });
}

export default async function ReportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await reportPageData(slug);
  if (!data) {
    // نشانی قدیمی (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("report", decodePathSegment(slug));
    if (to) permanentRedirect(`/reports/${encodePathSegment(to)}`);
    notFound();
  }

  const { report, eff, url, domain, siteName } = data;
  const jsonLd = [
    articleJsonLd({
      url,
      title: eff.title,
      description: eff.description,
      image: report.cover || undefined,
      datePublished: report.dateISO || undefined,
      authorName: report.author,
      siteName,
    }),
    breadcrumbJsonLd([
      { name: "خانه", url: `https://${domain}/` },
      { name: "گزارش سفرها", url: `https://${domain}/reports` },
      { name: report.title, url },
    ]),
  ];

  return (
    <>
      {jsonLd.map((json, i) => (
        <script key={i} type="application/ld+json" id={i === 0 ? PAGE_JSONLD_ID : `${PAGE_JSONLD_ID}-${i}`} dangerouslySetInnerHTML={{ __html: json }} />
      ))}
      <AppShell initialPath={`/reports/${slug}`} />
    </>
  );
}
