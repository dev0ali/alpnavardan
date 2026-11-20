import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";
import AppShell from "@/components/site/app-shell";
import { programPageData, seoToMetadata, programJsonLd, breadcrumbJsonLd } from "@/lib/seo-server";
import { PAGE_JSONLD_ID } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * صفحهٔ SSR برنامهٔ سفر — سئوی مستقل با مدل مشترک (contentType=program).
 * اسکیما: WebPage همیشه + Event فقط وقتی اطلاعات یک رویداد واقعی و مشخص
 * (تاریخ شروع + مکان + وضعیت زمان‌دار) داشته باشد — صرفاً به‌خاطر «برنامهٔ
 * سفر» بودن، Event تولید نمی‌شود. برنامهٔ منتشرنشده = ۴۰۴ واقعی.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  if (slug === "calendar") return { title: "تقویم سفرها" };
  const data = await programPageData(slug);
  if (!data) return { robots: { index: false, follow: false } };
  return seoToMetadata(data.eff, {
    url: data.url,
    type: "website",
    image: data.program.image,
  });
}

export default async function ProgramPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  // «تقویم سفرها» زیرمجموعهٔ برنامه‌هاست — برنامهٔ معمولی نیست
  if (slug === "calendar") return <AppShell initialPath="/programs/calendar" />;

  const data = await programPageData(slug);
  if (!data) {
    // نشانی قدیمی (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("program", decodePathSegment(slug));
    if (to) permanentRedirect(`/programs/${encodePathSegment(to)}`);
    notFound();
  }

  const { program, eff, url, domain, siteName } = data;
  const jsonLd = [
    ...programJsonLd({
      url,
      title: eff.title,
      description: eff.description,
      image: program.image || undefined,
      startISO: program.startISO,
      endISO: program.endISO || undefined,
      status: program.status,
      province: program.province,
      cityRegion: program.cityRegion,
      siteName,
    }),
    breadcrumbJsonLd([
      { name: "خانه", url: `https://${domain}/` },
      { name: "برنامه‌ها", url: `https://${domain}/programs` },
      { name: program.title, url },
    ]),
  ];

  return (
    <>
      {jsonLd.map((json, i) => (
        <script key={i} type="application/ld+json" id={i === 0 ? PAGE_JSONLD_ID : `${PAGE_JSONLD_ID}-${i}`} dangerouslySetInnerHTML={{ __html: json }} />
      ))}
      <AppShell initialPath={`/programs/${slug}`} />
    </>
  );
}
