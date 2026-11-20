"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  Compass,
  FileText,
  Flag,
  Footprints,
  Images,
  Info,
  Mountain,
  MountainSnow,
  Newspaper,
  Phone,
  ShieldCheck,
  Sunrise,
  Tent,
  Users,
  type LucideIcon,
} from "lucide-react";
import { IMAGES } from "@/lib/images";
import { useSettings } from "@/lib/use-settings";
import { usePageTitle } from "@/lib/use-page-title";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { type SeoData } from "@/lib/seo";
import {
  type CustomPage,
  type PageHeroIconKey,
  PAGE_HERO_ICON_KEYS,
  pageHeroDefs,
  pageHeroIconKey,
  parsePageHeroes,
} from "@/lib/site-settings";
import { PAGE_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";
import { PageBreadcrumb, HOME_CRUMB, type CrumbItem } from "@/components/site/page-breadcrumb";
import { Breadcrumb } from "@/components/site/ui-bits";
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

/* ── هیروی یکدست همهٔ صفحات — الگوی اطلس قلهها (مرجع iran-peak-atlas):
      ارتفاع ۴۶۰px، چینش راست، breadcrumb تیرهٔ نیمهشفاف زیر منو و روی عکس،
      لیبل نیمهشفاف بالای عنوان (متن + آیکون)، عنوان ۴۸/۶۰px، زیرعنوان ۱۸px
      و گرادیانتی که در پایین تصویر به رنگ پسزمینهٔ صفحه محو میشود. ── */

/** نقشهٔ آیکون‌های مجاز هیرو — کلیدها از PAGE_HERO_ICON_KEYS تنظیمات. */
const PAGE_HERO_ICON_MAP: Record<PageHeroIconKey, LucideIcon> = {
  mountain: Mountain,
  "mountain-snow": MountainSnow,
  calendar: CalendarDays,
  "book-open": BookOpen,
  newspaper: Newspaper,
  images: Images,
  info: Info,
  phone: Phone,
  "file-text": FileText,
  "shield-check": ShieldCheck,
  flag: Flag,
  compass: Compass,
  tent: Tent,
  sunrise: Sunrise,
  footprints: Footprints,
  users: Users,
};

/** رنگ تاکیدی هیرو صفحه اصلی — کش مشترک با کوئری صفحهٔ اصلی (home-config). */
function useHomeHeroAccent(): string {
  const { data } = useQuery({
    queryKey: ["home-config"],
    queryFn: () => fetch("/api/home-config").then((r) => r.json() as Promise<{ hero?: { accentColor?: string } }>),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const accent = data?.hero?.accentColor?.trim() ?? "";
  return accent || "#e8a838"; // همان طلایی پیش‌فرض پنل هیرو صفحه اصلی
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
  fallbackImage,
  breadcrumbItems,
  badges,
  meta,
}: {
  /** کلید صفحه — یا یکی از کلیدهای pageHeroDefs یا «custom:{id}» برای صفحات دستی */
  pageKey: string;
  /** پیشفرض پویای عنوان — وقتی ادمین چیزی ذخیره نکرده (مثلاً «درباره {نام گروه}») */
  defaultTitle?: string;
  /** پیشفرض پویای زیرعنوان (می‌تواند آیکون یا چند قطعه داشته باشد) */
  defaultSubtitle?: ReactNode;
  /** تصویر جایگزین برای صفحاتی که تعریف ثابتی ندارند (صفحات دستی) */
  fallbackImage?: string;
  /** مسیر صفحه — داخل لیبل تیرهٔ نیمهشفاف روی تصویر هیرو رندر میشود */
  breadcrumbItems?: CrumbItem[];
  /** قرص‌های اضافهٔ کنار لیبل هیرو (وضعیت، دسته‌بندی…) */
  badges?: ReactNode;
  /** ردیف اطلاعات زیر زیرعنوان (تاریخ، مدت، سختی، شمارش معکوس…) */
  meta?: ReactNode;
}) {
  const settings = useSettings();
  const heroes = parsePageHeroes(settings.pageHeroes);
  const cfg = heroes[pageKey];
  const def = pageHeroDefs(settings).find((d) => d.key === pageKey);
  const title = cfg?.title || defaultTitle || def?.title || "";
  const subtitle = cfg?.subtitle || defaultSubtitle || def?.subtitle || "";
  const eyebrow = cfg?.eyebrow || def?.eyebrow || "";
  const image = cfg?.image || fallbackImage || def?.image || IMAGES.calendarHero;
  const alt = cfg?.imageAlt || def?.imageAlt || title;
  const accent = useHomeHeroAccent();
  const Icon = PAGE_HERO_ICON_MAP[pageHeroIconKey(cfg?.icon || def?.icon)];
  const crumbs = breadcrumbItems ?? [HOME_CRUMB, { label: def?.label || title }];

  // عنوان تب مرورگر — عنوان هیروی همین صفحه
  usePageTitle(title);

  return (
    <section className="page-hero relative h-[460px] overflow-hidden">
      <Image
        src={image}
        alt={alt}
        fill
        priority
        className="object-cover"
        style={{ objectPosition: sanitizeHeroFocus(cfg?.imageFocus, PAGE_HERO_FOCUS_DEFAULT) }}
        sizes="100vw"
      />
      <div className="atlas-hero-fade absolute inset-0" aria-hidden="true" />
      <div className="relative z-10 mx-auto flex h-full max-w-[1200px] flex-col px-4 md:px-6">
        {/* مسیر صفحه — زیر منوی سایت، روی خود عکس (لیبل‌های شیشه‌ای هیرو) */}
        <div className="pt-5">
          <Breadcrumb items={crumbs} tone="dark" />
        </div>
        <div className="atlas-hero-text flex flex-1 flex-col justify-center pb-16 text-right text-white">
          {eyebrow || badges ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {eyebrow ? (
                <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
                  <Icon className="size-3.5" style={{ color: accent }} aria-hidden="true" />
                  {eyebrow}
                </span>
              ) : null}
              {badges}
            </div>
          ) : null}
          <h1 className="font-display text-[28px] font-black leading-tight text-white drop-shadow-sm md:text-[40px]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2.5 max-w-md text-[15px] leading-relaxed text-white/90 md:text-base">{subtitle}</p>
          ) : null}
          {meta ? <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">{meta}</div> : null}
        </div>
      </div>
    </section>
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
