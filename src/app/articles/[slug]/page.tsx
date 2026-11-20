import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";
import AppShell from "@/components/site/app-shell";
import { articlePageData, seoToMetadata, articleJsonLd, breadcrumbJsonLd } from "@/lib/seo-server";
import { PAGE_JSONLD_ID } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * صفحهٔ SSR مقاله — متادیتای سئو (عنوان/توضیحات/Canonical/Robots/OG) و
 * اسکیمای Article + BreadcrumbList واقعاً در HTML سرور تولید می‌شوند؛ بدنهٔ
 * صفحه همان AppShell سایت است (نمای مقاله سمت کلاینت داده را می‌گیرد).
 * مقالهٔ ناموجود یا منتشرنشده = کد وضعیت ۴۰۴ واقعی.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await articlePageData(slug);
  if (!data) return { robots: { index: false, follow: false } };
  return seoToMetadata(data.eff, {
    url: data.url,
    type: "article",
    image: data.article.cover,
  });
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await articlePageData(slug);
  if (!data) {
    // نشانی قدیمی (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("article", decodePathSegment(slug));
    if (to) permanentRedirect(`/articles/${encodePathSegment(to)}`);
    notFound();
  }

  const { article, eff, url, domain, siteName } = data;
  const jsonLd = [
    articleJsonLd({
      url,
      title: eff.title,
      description: eff.description,
      image: article.cover || undefined,
      datePublished: article.publishedISO || undefined,
      authorName: article.author,
      siteName,
    }),
    breadcrumbJsonLd([
      { name: "خانه", url: `https://${domain}/` },
      { name: "مقالات", url: `https://${domain}/articles` },
      { name: article.title, url },
    ]),
  ];

  return (
    <>
      {jsonLd.map((json, i) => (
        <script key={i} type="application/ld+json" id={i === 0 ? PAGE_JSONLD_ID : `${PAGE_JSONLD_ID}-${i}`} dangerouslySetInnerHTML={{ __html: json }} />
      ))}
      <AppShell initialPath={`/articles/${slug}`} />
    </>
  );
}
