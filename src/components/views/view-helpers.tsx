"use client";

import Image from "next/image";
import { IMAGES } from "@/lib/images";

/** Compact page hero (240px) used by list pages. */
export function SectionHeaderlessHero({
  title,
  subtitle,
  imageKey,
}: {
  title: string;
  subtitle?: string;
  imageKey: "programsHero" | "peaksHero" | "articlesHero" | "galleryHero" | "reportsHero" | "membershipHero" | "aboutHero" | "contactHero" | "calendarHero";
}) {
  const map: Record<string, string> = {
    programsHero: IMAGES.programs.sabalan,
    peaksHero: IMAGES.peaks.damavand,
    articlesHero: IMAGES.articles.layers,
    galleryHero: IMAGES.galleryHero,
    reportsHero: IMAGES.reports.alamkuhWinter,
    membershipHero: IMAGES.membershipHero,
    aboutHero: IMAGES.aboutHero,
    contactHero: IMAGES.aboutHero,
    calendarHero: IMAGES.calendarHero,
  };
  return (
    <section className="page-hero relative h-[240px] -mt-16 lg:-mt-20 overflow-hidden">
      <Image src={map[imageKey]} alt={title} fill priority className="object-cover" sizes="100vw" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/45 to-ink/30" />
      <div className="relative h-full mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col items-center justify-center text-center">
        <h1 className="font-display text-white text-[32px] md:text-[44px] leading-snug">{title}</h1>
        {subtitle && <p className="text-white/85 text-[15px] md:text-base mt-1.5">{subtitle}</p>}
      </div>
    </section>
  );
}
