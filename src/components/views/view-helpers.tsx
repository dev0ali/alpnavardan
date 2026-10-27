"use client";

import Image from "next/image";
import { IMAGES } from "@/lib/images";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";

/** صفحهٔ ۴۰۴ یکدست سایت — برای مسیرهای ناشناخته و پنهان‌سازی پنل مدیریت. */
export function NotFoundView() {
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

/** Compact page hero (240px) used by list pages. */
export function SectionHeaderlessHero({
  title,
  subtitle,
  imageKey,
}: {
  title: string;
  subtitle?: string;
  imageKey: "programsHero" | "peaksHero" | "articlesHero" | "galleryHero" | "reportsHero" | "aboutHero" | "contactHero" | "calendarHero";
}) {
  const map: Record<string, string> = {
    programsHero: IMAGES.programs.sabalan,
    peaksHero: IMAGES.peaks.damavand,
    articlesHero: IMAGES.articles.layers,
    galleryHero: IMAGES.galleryHero,
    reportsHero: IMAGES.reports.alamkuhWinter,
    aboutHero: IMAGES.aboutHero,
    contactHero: IMAGES.aboutHero,
    calendarHero: IMAGES.calendarHero,
  };
  return (
    <section className="page-hero relative h-[264px] overflow-hidden">
      <Image src={map[imageKey]} alt={title} fill priority className="object-cover" sizes="100vw" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/45 to-ink/30" />
      <div className="relative h-full mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col items-center justify-center text-center">
        <h1 className="font-display text-white text-[32px] md:text-[44px] leading-snug">{title}</h1>
        {subtitle && <p className="text-white/85 text-[15px] md:text-base mt-1.5">{subtitle}</p>}
      </div>
    </section>
  );
}
