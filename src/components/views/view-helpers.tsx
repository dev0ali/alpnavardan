"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { IMAGES } from "@/lib/images";
import { useSettings } from "@/lib/use-settings";
import { usePageTitle } from "@/lib/use-page-title";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { type SeoData } from "@/lib/seo";
import {
  type CustomPage,
  PAGE_HERO_ICON_KEYS,
  pageHeroDefs,
  parsePageHeroes,
} from "@/lib/site-settings";
import { PAGE_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";
import { HeroShell, type HeroOverlap } from "@/components/site/hero-shell";
import { PageBreadcrumb, HOME_CRUMB, type CrumbItem } from "@/components/site/page-breadcrumb";
import { RichHtml } from "@/components/site/rich-html";

/** صفحهٔ ۴۰۴ یکدست سایت — برای مسیرهای ناشناخته و پنهان‌سازی پنل مدیریت. */
export function NotFoundView() {
  usePageTitle("صفحه پیدا نشد");
  return (
    <>
      <PageBreadcrumb items={[HOME_CRUMB, { label: "صفحه پیدا نشد" }]} />
      <div className="mx-auto max-w-[1200px] px-4 py-28 text-center">
        <p className="font-display text-7xl text-forest-ink">۴۰۴</p>
        <h1 className="text-2xl text-forest-ink mt-3">این مسیر را نیافتیم</h1>
        <p className="text-smoke mt-2">نشانی واردشده در کوهستان گم شده است.</p>
        <a
          href="/"
          className="inline-block mt-6 rounded-lg bg-forest hover:bg-forest-deep text-white h-12 leading-[3rem] px-8 font-bold transition-colors"
        >
          بازگشت به صفحه اصلی
        </a>
      </div>
    </>
  );
}

/**
 * هیروی یکدست همهٔ صفحات — تنظیم‌پذیر از «پنل ← سفارشی‌سازی سایت ← هیرو صفحات».
 * اولویت هر فیلد: مقدار ذخیره‌شدهٔ پنل > پیش‌فرض پویای صفحه (prop) > پیش‌فرض تعریف.
 * عنوان تب مرورگر هم با همین عنوان هیرو ست می‌شود (قالب «برند | صفحه»).
 */
export function PageHero({
  pageKey,
  defaultTitle,
  defaultSubtitle,
  defaultEyebrow,
  fallbackImage,
  breadcrumbItems,
  badges,
  meta,
  overlap = "none",
}: {
  /** کلید صفحه — یا یکی از کلیدهای pageHeroDefs یا «custom:{id}» برای صفحات دستی */
  pageKey: string;
  /** پیشفرض پویای عنوان — وقتی ادمین چیزی ذخیره نکرده (مثلاً «درباره {نام گروه}») */
  defaultTitle?: string;
  /** پیشفرض پویای زیرعنوان (می‌تواند آیکون یا چند قطعه داشته باشد) */
  defaultSubtitle?: ReactNode;
  /** پیش‌فرض پویای برچسب بالای عنوان — وقتی در تعریف صفحه یا پنل مقدار ندارد */
  defaultEyebrow?: ReactNode;
  /** تصویر جایگزین برای صفحاتی که تعریف ثابتی ندارند (صفحات دستی) */
  fallbackImage?: string;
  /** مسیر صفحه — داخل هیرو در بالاترین تراز رندر می‌شود */
  breadcrumbItems?: CrumbItem[];
  /** بج اضافه کنار برچسب بالای عنوان (مثل وضعیت برنامه) */
  badges?: ReactNode;
  /** ردیف اطلاعات زیر زیرعنوان با خط جداکننده (تاریخ، مدت، سختی…) */
  meta?: ReactNode;
  /** هم‌پوشانی باکس زیر هیرو برای حفظ فاصلهٔ یکسان متن تا کارت زیرین */
  overlap?: HeroOverlap;
}) {
  const settings = useSettings();
  const heroes = parsePageHeroes(settings.pageHeroes);
  const cfg = heroes[pageKey];
  const def = pageHeroDefs(settings).find((d) => d.key === pageKey);
  const title = cfg?.title || defaultTitle || def?.title || "";
  const subtitle = cfg?.subtitle || defaultSubtitle || def?.subtitle || "";
  const eyebrow = cfg?.eyebrow || def?.eyebrow || defaultEyebrow || "";
  const image = cfg?.image || fallbackImage || def?.image || IMAGES.calendarHero;
  const alt = cfg?.imageAlt || def?.imageAlt || title;
  const imageFocus = sanitizeHeroFocus(cfg?.imageFocus, PAGE_HERO_FOCUS_DEFAULT);
  const crumbs = breadcrumbItems ?? [HOME_CRUMB, { label: def?.label || title }];

  // عنوان تب مرورگر — عنوان هیروی همین صفحه
  usePageTitle(title);

  return (
    <HeroShell
      image={image}
      imageAlt={alt}
      imageFocus={imageFocus}
      breadcrumbItems={crumbs}
      kicker={eyebrow || undefined}
      kickerExtra={badges}
      title={title}
      subtitle={subtitle || undefined}
      meta={meta}
      overlap={overlap}
    />
  );
}

/** کلیدهای مجاز آیکون — برای اعتبارسنجی پنل (بازصادری از تنظیمات). */
export { PAGE_HERO_ICON_KEYS };

/**
 * نمای صفحات دستی ساخته‌شده در «مقالات/صفحات ← صفحات ← افزودن صفحهٔ جدید» —
 * هیروی یکدست + محتوای HTML ویرایشگر پنل + سئوی مستقل صفحه (تب SEO فرم صفحات).
 */
export function CustomPageView({ page }: { page: CustomPage }) {
  // سئوی صفحهٔ دستی — رکورد عمومی SeoMeta (contentType=page) برای head کلاینت
  const { data: seoData } = useQuery({
    queryKey: ["page-seo", page.id],
    queryFn: () => fetch(`/api/seo?type=page&id=${encodeURIComponent(page.id)}`).then((r) => r.json() as Promise<{ seo: SeoData | null }>),
    staleTime: 60_000,
    retry: 1,
  });
  useSeoMeta({
    type: "page",
    seo: seoData?.seo,
    title: page.title,
    description: page.excerpt || "",
    path: `/${page.slug}`,
    published: page.published !== false,
    breadcrumbTrail: [
      { name: "خانه", url: "/" },
      { name: page.title, url: `/${page.slug}` },
    ],
    schema: { kind: "webpage" },
  });
  return (
    <div className="animate-in-fa">
      <PageHero
        breadcrumbItems={[HOME_CRUMB, { label: page.title }]}
        pageKey={`custom:${page.id}`}
        defaultTitle={page.title}
        fallbackImage={IMAGES.reports.damavandGroup}
      />
      <div className="mx-auto max-w-[900px] px-4 md:px-6 py-10">
        {page.html.trim() ? (
          <RichHtml
            html={page.html}
            className="bg-card rounded-2xl border border-line p-6 md:p-8 shadow-card [&_h2]:text-forest-ink [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_p]:text-[14.5px] [&_p]:leading-8 [&_p]:text-ink/85 [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_li]:mb-1.5 [&_a]:text-forest-ink"
          />
        ) : (
          <p className="rounded-2xl border border-dashed border-line bg-sand/50 px-4 py-10 text-center text-sm text-smoke">
            این صفحه هنوز محتوایی ندارد.
          </p>
        )}
      </div>
    </div>
  );
}
