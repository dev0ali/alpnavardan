"use client";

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
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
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

/* ── هیرو یکدست صفحات — ساختار عین هیروی «تقویم برنامه سفر» (خواستهٔ کاربر):
      آیکون بالای عنوان + عنوان + زیرعنوان + خط زیر زیرعنوان؛ ارتفاع ۲۶۴px و
      سایهٔ hero-overlay برای همهٔ صفحات؛ رنگ آیکون و خط = رنگ تاکیدی هیرو صفحه
      اصلی (accentColor از /api/home-config، خالی = طلایی پیش‌فرض). ── */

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
}: {
  /** کلید صفحه — یا یکی از کلیدهای pageHeroDefs یا «custom:{id}» برای صفحات دستی */
  pageKey: string;
  /** پیش‌فرض پویای عنوان — وقتی ادمین چیزی ذخیره نکرده (مثلاً «درباره {نام گروه}») */
  defaultTitle?: string;
  /** پیش‌فرض پویای زیرعنوان — مثلاً شمارندهٔ قله‌ها */
  defaultSubtitle?: string;
  /** تصویر جایگزین برای صفحاتی که تعریف ثابتی ندارند (صفحات دستی) */
  fallbackImage?: string;
}) {
  const settings = useSettings();
  const heroes = parsePageHeroes(settings.pageHeroes);
  const cfg = heroes[pageKey];
  const def = pageHeroDefs(settings).find((d) => d.key === pageKey);
  const title = cfg?.title || defaultTitle || def?.title || "";
  const subtitle = cfg?.subtitle || defaultSubtitle || def?.subtitle || "";
  const image = cfg?.image || fallbackImage || def?.image || IMAGES.calendarHero;
  const alt = cfg?.imageAlt || def?.imageAlt || title;
  const accent = useHomeHeroAccent();
  const Icon = PAGE_HERO_ICON_MAP[pageHeroIconKey(cfg?.icon || def?.icon)];

  // عنوان تب مرورگر — عنوان هیروی همین صفحه (خواستهٔ کاربر)
  usePageTitle(title);

  return (
    <section className="page-hero relative h-[264px] overflow-hidden">
      <Image src={image} alt={alt} fill priority className="object-cover object-[center_30%]" sizes="100vw" />
      <div className="absolute inset-0 hero-overlay" />
      <div className="relative z-10 mx-auto flex h-full max-w-[1200px] flex-col items-center justify-center px-4 text-center md:px-6">
        <Icon className="mb-3 size-7" style={{ color: accent }} aria-hidden="true" />
        <h1 className="font-display text-[29px] md:text-[37px] font-extrabold leading-[1.5] text-white drop-shadow-md">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-3 max-w-md text-[11px] md:text-[13px] leading-7 text-white/85">{subtitle}</p>
        ) : null}
        <span className="mt-6 h-[3px] w-10 rounded-full" style={{ background: accent }} aria-hidden="true" />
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
      <PageBreadcrumb items={[HOME_CRUMB, { label: page.title }]} />
      <PageHero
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
