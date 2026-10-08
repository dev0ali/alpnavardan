"use client";

import { Fragment, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { SectionHeader, Stars, InitialsAvatar, GridSkeleton, CountUp } from "@/components/site/ui-bits";
import { ProgramCard, PeakCard, ReportCard, ArticleCard } from "@/components/site/cards";
import { HomeWeatherBand } from "@/components/site/home-weather";
import { GalleryLightbox } from "@/components/site/gallery-lightbox";
import { HERO_IMG } from "@/lib/images";
import { DEFAULT_HOME_HERO, type HomeConfig, type HomeSectionKey } from "@/lib/home-config";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { Program, Peak, Report, Article, Testimonial, SiteStats } from "@/lib/types";
import { Mountain, ShieldCheck, Compass, HeartHandshake, Quote, ChevronDown } from "lucide-react";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("request failed");
  return res.json();
}

const PEAK_TABS = ["همه", "آسان", "متوسط", "دشوار", "فنی"] as const;

const TEAM = [
  { name: "مهرداد کاظمی", role: "سرپرست فنی" },
  { name: "نگار احمدی", role: "مربی کوهنوردی" },
  { name: "آرش مرادی", role: "سرپرست طبیعت‌گردی" },
  { name: "سارا محمدی", role: "مسئول آموزش" },
];

export function HomeView() {
  const [peakTab, setPeakTab] = useState<string>("همه");
  // لایت‌باکس گالری صفحه اصلی — ایندکس تصویر باز (null = بسته)
  const [galleryOpen, setGalleryOpen] = useState<number | null>(null);

  const { data: stats } = useQuery({ queryKey: ["stats"], queryFn: () => fetchJson<SiteStats>("/api/stats") });
  const { data: programsData, isLoading: loadingPrograms } = useQuery({
    queryKey: ["programs", "featured"],
    queryFn: () => fetchJson<{ items: Program[] }>("/api/programs?featured=1&limit=3"),
  });
  const { data: peaksData } = useQuery({ queryKey: ["peaks", "all"], queryFn: () => fetchJson<{ items: Peak[] }>("/api/peaks") });
  const { data: reportsData, isLoading: loadingReports } = useQuery({
    queryKey: ["reports", "home"],
    queryFn: () => fetchJson<{ items: Report[] }>("/api/reports?limit=4"),
  });
  const { data: articlesData, isLoading: loadingArticles } = useQuery({
    queryKey: ["articles", "home"],
    queryFn: () => fetchJson<{ items: Article[] }>("/api/articles?limit=3"),
  });
  // گالری صفحه اصلی — انتخاب مرتب از کتابخانه رسانه (مدیریت از پنل ← «صفحه اصلی»)؛
  // تا ذخیرهٔ اولین انتخاب دستی، تازه‌ترین تصاویر پوشهٔ «گالری» نمایش داده می‌شود
  const { data: testimonialsData } = useQuery({
    queryKey: ["testimonials"],
    queryFn: () => fetchJson<{ items: Testimonial[] }>("/api/testimonials"),
  });
  // Homepage manager (admin): hero copy + section order/visibility.
  // Undefined while loading → defaults below → zero layout shift.
  const { data: homeCfg } = useQuery({ queryKey: ["home-config"], queryFn: () => fetchJson<HomeConfig>("/api/home-config") });

  const hero = { ...DEFAULT_HOME_HERO, ...(homeCfg?.hero ?? {}) };
  const homeSections = homeCfg?.sections ?? [];

  const peaks = (peaksData?.items ?? []).filter((p) => peakTab === "همه" || p.difficulty === peakTab);
  const galleryTiles = homeCfg?.gallery?.items ?? [];

  const statItems: { value: number; label: string }[] | null = stats
    ? [
        { value: stats.successfulClimbs, label: "صعود موفق" },
        { value: stats.peaksClimbed, label: "قله صعودشده" },
        { value: stats.activeMembers, label: "عضو فعال" },
        { value: stats.yearsExperience, label: "سال تجربه" },
      ]
    : null;

  /* ── Section renderers — same markup as before, now referenced by key so the
        admin's order/visibility config ( صفحه اصلی ) drives the homepage. ── */
  const sectionRenderers: Record<HomeSectionKey, () => ReactNode> = {
    /* ── پنجرهٔ صعود — live weather band (Open-Meteo) ── */
    weather: () => <HomeWeatherBand />,

    /* ── برنامه‌های پیش‌رو ── */
    programs: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="برنامه‌های پیش‌رو" linkHref="/programs" />
        {loadingPrograms ? (
          <GridSkeleton count={3} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(programsData?.items ?? []).map((p) => (
              <ProgramCard key={p.id} program={p} />
            ))}
          </div>
        )}
      </section>
    ),

    /* ── قله‌های قابل صعود ── */
    peaks: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="قله‌های قابل صعود" linkHref="/peaks" />
        <div className="flex gap-1 border-b border-line mb-6 overflow-x-auto no-scrollbar" role="tablist" aria-label="فیلتر درجه سختی قله‌ها">
          {PEAK_TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={peakTab === t}
              onClick={() => setPeakTab(t)}
              className={cn(
                "relative px-4 py-2.5 text-[15px] font-medium whitespace-nowrap transition-colors",
                peakTab === t ? "text-forest-ink font-bold" : "text-smoke hover:text-ink"
              )}
            >
              {t}
              {peakTab === t && <span className="absolute bottom-0 right-2 left-2 h-[3px] rounded-full bg-forest" />}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {peaks.slice(0, 4).map((p) => (
            <PeakCard key={p.id} peak={p} />
          ))}
        </div>
        {peaks.length === 0 && (
          <p className="text-center text-smoke py-10">قله‌ای با این درجه سختی در فهرست نیست.</p>
        )}
      </section>
    ),

    /* ── آخرین گزارش سفرها (masonry RTL) ── */
    reports: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="آخرین گزارش سفرها" linkHref="/reports" />
        {loadingReports ? (
          <GridSkeleton count={4} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(reportsData?.items ?? []).map((r) => (
              <ReportCard key={r.id} report={r} />
            ))}
          </div>
        )}
      </section>
    ),

    /* ── مقالات آموزشی ── */
    articles: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="مقالات آموزشی" linkHref="/articles" />
        {loadingArticles ? (
          <GridSkeleton count={3} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(articlesData?.items ?? []).map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        )}
      </section>
    ),

    /* ── گالری تصاویر — 6-tile grid, NO dead cell (audit #2)؛
          کلیک روی هر کاشی → GalleryLightbox (لایت‌باکس مشترک با «گالری عکس» مقالات) ── */
    gallery: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="گالری تصاویر" />
        <div className="grid grid-cols-2 md:grid-cols-4 auto-rows-[150px] md:auto-rows-[190px] gap-4">
          {galleryTiles.map((g, i) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGalleryOpen(i)}
              aria-label={`نمایش تصویر ${g.title || toFa(i + 1)}`}
              className={cn(
                "group relative block w-full cursor-pointer rounded-xl overflow-hidden text-right",
                i === 0 && "row-span-2",
                i === 3 && "row-span-2",
                i > 3 && "hidden md:block"
              )}
            >
              <Image
                src={g.url}
                alt={g.alt || g.title}
                fill
                sizes="(max-width:768px) 50vw, 280px"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.07]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <span className="absolute bottom-2.5 right-3 left-3 text-white text-[13px] font-medium opacity-0 group-hover:opacity-100 transition-opacity line-clamp-1">
                {g.title}
              </span>
            </button>
          ))}
        </div>
        <GalleryLightbox
          urls={galleryTiles.map((g) => g.url)}
          open={galleryOpen}
          onClose={() => setGalleryOpen(null)}
        />
      </section>
    ),

    /* ── تیم حرفه‌ای ما ── */
    team: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="تیم حرفه‌ای ما" center subtitle="راهنمایان و سرپرستان مجرب فدراسیون" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {TEAM.map((m) => (
            <div key={m.name} className="flex flex-col items-center text-center bg-card rounded-2xl border border-line py-8 px-4 shadow-card">
              <InitialsAvatar name={m.name} size={96} ring />
              <h3 className="font-bold text-ink mt-4">{m.name}</h3>
              <p className="text-sm text-smoke mt-1">{m.role}</p>
            </div>
          ))}
        </div>
      </section>
    ),

    /* ── صدای همراهان ما (carousel RTL) ── */
    testimonials: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <SectionHeader title="صدای همراهان ما" center subtitle="تجربه‌های واقعی همراهان در صعودها" />
        <Carousel
          dir="rtl"
          opts={{ direction: "rtl", align: "start", loop: true }}
          className="w-full max-w-[900px] mx-auto"
        >
          <CarouselContent className="py-2">
            {(testimonialsData?.items ?? []).map((t) => (
              <CarouselItem key={t.id} className="md:basis-1/2 lg:basis-1/2">
                <figure className="bg-card rounded-2xl border border-line shadow-card p-6 h-full flex flex-col">
                  <Quote className="size-8 text-sun mb-3" />
                  <blockquote className="text-[15px] leading-8 text-ink flex-1">{t.content}</blockquote>
                  <figcaption className="flex items-center gap-3 mt-5 pt-5 border-t border-line">
                    <InitialsAvatar name={t.name} size={44} />
                    <div className="flex-1">
                      <div className="font-bold text-[15px]">{t.name}</div>
                      <div className="text-xs text-smoke mt-0.5">{t.programLabel}</div>
                    </div>
                    <Stars rating={t.rating} />
                  </figcaption>
                </figure>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className="right-[-4px] lg:right-[-56px] left-auto border-line" />
          <CarouselNext className="left-[-4px] lg:left-[-56px] right-auto border-line" />
        </Carousel>
      </section>
    ),

    /* ── WHY US strip — پایین صفحهٔ اصلی ── */
    newsletter: () => (
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-16 md:pt-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { Icon: ShieldCheck, title: "ایمنی بی‌قید و شرط", text: "برنامه‌ها با بیمه ورزشی، تجهیزات استاندارد و نسبت سرپرست به نفرات ۱ به ۶ برگزار می‌شود." },
            { Icon: Compass, title: "مسیرهای شناخته‌شده", text: "همه مسیرها پیش از اجرا توسط تیم فنی بازدید و ارزیابی شده‌اند." },
            { Icon: HeartHandshake, title: "همراهی تا پای قله", text: "از نخستین تماس تا پایان سفر، کارشناسان ما پاسخ‌گوی شما هستند." },
          ].map(({ Icon, title, text }) => (
            <div key={title} className="bg-forest-tint rounded-2xl p-6 flex gap-4">
              <span className="size-12 rounded-xl bg-forest text-white grid place-items-center shrink-0">
                <Icon className="size-6" />
              </span>
              <div>
                <h3 className="font-bold text-forest-ink">{title}</h3>
                <p className="text-sm text-smoke leading-7 mt-1.5">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    ),
  };

  return (
    <div className="animate-in-fa">
      {/* ── HERO (content managed from admin → «صفحه اصلی») ── */}
      <section className="relative h-[560px] md:h-[640px] lg:h-[760px] -mt-16 lg:-mt-20 overflow-hidden">
        <div className="absolute inset-0 ken-burns">
          <Image src={hero.image || HERO_IMG} alt={hero.imageAlt || "قله دماوند در سپیده‌دم"} fill priority className="object-cover" sizes="100vw" />
        </div>
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative h-full mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col justify-end pb-24 md:pb-28">
          {hero.description ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 backdrop-blur px-4 py-1.5 text-[13px] text-white w-fit border border-white/20">
              <Mountain className="size-4 text-sun" />
              {hero.description}
            </span>
          ) : null}
          <h1 className="font-display text-white text-[38px] md:text-[52px] lg:text-[64px] leading-[1.35] mt-4 text-balance-fa max-w-2xl">
            {hero.title}
          </h1>
          <p className="text-white/85 text-base md:text-lg mt-2 max-w-xl leading-8">
            {hero.subtitle}
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            {hero.primaryLabel ? (
              <Link href={hero.primaryHref || "/programs"}>
                <span className="inline-flex items-center justify-center gap-2 h-[52px] px-8 rounded-lg bg-sun hover:bg-sun-deep text-ink-on-sun font-bold text-base transition-colors cursor-pointer">
                  {hero.primaryLabel}
                </span>
              </Link>
            ) : null}
            {hero.secondaryLabel ? (
              <Link href={hero.secondaryHref || "/reports"}>
                <span className="inline-flex items-center justify-center gap-2 h-[52px] px-8 rounded-lg border border-white/70 text-white hover:bg-white/15 font-bold text-base transition-colors cursor-pointer">
                  {hero.secondaryLabel}
                </span>
              </Link>
            ) : null}
          </div>
        </div>
        {/* scroll cue — button (not hash link) so the hash router stays intact;
            parked in the empty sky corner so the overlapping stats bar can't cover it */}
        <button
          onClick={() => document.getElementById("club-stats")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          aria-label="پیمایش به آمار گروه"
          className="absolute bottom-[74px] left-5 md:left-8 flex flex-col items-center gap-1 text-white/80 hover:text-white transition-colors z-10"
        >
          <span className="text-[11px] font-medium tracking-wide">بیشتر ببینید</span>
          <ChevronDown className="size-5 animate-bounce" aria-hidden="true" />
        </button>
      </section>

      {/* ── STATS BAR (overlapping, animated count-up) ── */}
      <section id="club-stats" aria-label="آمار گروه" className="mx-auto max-w-[1200px] px-4 md:px-6 scroll-mt-24">
        <div className="relative z-10 -mt-14 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {statItems
            ? statItems.map((s) => (
                <div
                  key={s.label}
                  className="bg-card rounded-xl shadow-card border border-line/70 py-6 px-4 text-center hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-300"
                >
                  <CountUp value={s.value} plus className="text-gradient-fa font-display text-3xl md:text-4xl leading-none pt-1 block" />
                  <div className="text-sm md:text-[15px] text-smoke mt-2.5">{s.label}</div>
                </div>
              ))
            : Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-card rounded-xl shadow-card border border-line/70 py-6 px-4 text-center">
                  <div className="h-9 w-16 mx-auto rounded skeleton-fa" />
                  <div className="h-4 w-20 mx-auto rounded skeleton-fa mt-3" />
                </div>
              ))}
        </div>
      </section>

      {/* ── Managed sections — rendered in the admin-configured order, skipping disabled ones ── */}
      {homeSections.map((s) => (
        <Fragment key={s.key}>{s.enabled ? sectionRenderers[s.key]?.() : null}</Fragment>
      ))}
    </div>
  );
}
