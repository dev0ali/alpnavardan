import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";
import AppShell from "@/components/site/app-shell";
import { topPageData, pageEffectiveSeo, seoToMetadata, pageJsonLd, breadcrumbJsonLd } from "@/lib/seo-server";
import { PAGE_JSONLD_ID } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * مسیر تک‌سگمنتی — سه گروه:
 *  ۱. بخش‌های اصلی سایت (programs، calendar، …) → همان AppShell؛ عنوان صفحه از
 *     نام همان بخش. صفحات خصوصی (پروفایل/اعلان‌ها/علاقه‌مندی‌ها/پنل) Noindex.
 *  ۲. صفحات ایستا (درباره ما/شرایط/حریم خصوصی — با اسلاگ قابل تنظیم) و صفحات
 *     دستی «افزودن صفحهٔ جدید» → متادیتای SSR + اسکیمای WebPage.
 *  ۳. هر نشانی دیگر → ۴۰۴ واقعی (کد وضعیت 404).
 */
const SECTION_TITLES: Record<string, string> = {
  programs: "برنامه‌ها",
  peaks: "قله‌ها",
  reports: "گزارش سفرها",
  articles: "مقالات",
  gallery: "گالری تصاویر",
  contact: "تماس با ما",
  profile: "پروفایل کاربری",
  notifications: "اعلان‌ها",
  favorites: "علاقه‌مندی‌ها",
  admin: "پنل مدیریت",
  cgpanel: "پنل مدیریت",
};

/** بخش‌های خصوصی کاربران و پنل — ایندکس نمی‌شوند (اینها امنیت‌محورند، نه سئو). */
const NOINDEX_SECTIONS = new Set(["profile", "notifications", "favorites", "admin", "cgpanel"]);

function sectionMeta(slug: string): Metadata | null {
  const title = SECTION_TITLES[slug];
  if (!title) return null;
  if (NOINDEX_SECTIONS.has(slug)) {
    return { title, robots: { index: false, follow: false } };
  }
  return { title };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;

  // تقویم سفرها زیرمجموعهٔ برنامه‌ها شد — مسیر قدیمی به‌صورت دائمی منتقل می‌شود
  if (slug === "calendar") permanentRedirect("/programs/calendar");

  // بخش اصلی سایت؟
  const section = sectionMeta(slug);
  if (section) return section;

  // صفحهٔ ایستا / دستی؟
  const page = await topPageData(slug);
  if (page) {
    const { eff, url } = await pageEffectiveSeo(page);
    if (!page.published) return { title: page.title, robots: { index: false, follow: false } };
    return seoToMetadata(eff, { url, type: "website" });
  }

  // هر چیز دیگر — پیش از notFound یک متای noindex امن
  return { robots: { index: false, follow: false } };
}

export default async function TopLevelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  // مسیر قدیمی تقویم → جایگاه جدید زیر برنامه‌ها
  if (slug === "calendar") permanentRedirect("/programs/calendar");

  // بخش اصلی سایت — همان پوستهٔ همیشگی
  if (slug in SECTION_TITLES) {
    return <AppShell initialPath={`/${slug}`} />;
  }

  // صفحهٔ ایستا / دستی
  const page = await topPageData(slug);
  if (!page) {
    // نشانی قدیمی صفحه (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("page", decodePathSegment(slug));
    if (to) permanentRedirect(`/${encodePathSegment(to)}`);
    notFound();
  }
  if (!page.published) notFound(); // صفحهٔ پیش‌نویس/خصوصی برای عموم وجود ندارد

  const { eff, url, domain, siteName } = await pageEffectiveSeo(page);
  const jsonLd = [
    pageJsonLd({ url, title: eff.title, description: eff.description, siteName, image: eff.ogImage || undefined }),
    breadcrumbJsonLd([{ name: "خانه", url: `https://${domain}/` }, { name: page.title, url }]),
  ];

  return (
    <>
      {jsonLd.map((json, i) => (
        <script key={i} type="application/ld+json" id={i === 0 ? PAGE_JSONLD_ID : `${PAGE_JSONLD_ID}-${i}`} dangerouslySetInnerHTML={{ __html: json }} />
      ))}
      <AppShell initialPath={`/${page.slug}`} />
    </>
  );
}
