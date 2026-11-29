"use client";

import { Fragment, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { SectionHeader, Stars, UserAvatar, GridSkeleton, CountUp, Reveal } from "@/components/site/ui-bits";
import { ProgramCard, HomePeakCard } from "@/components/site/cards";
import { ReportGridCard } from "@/components/site/report-cards";
import { ArticleGridCard } from "@/components/site/article-cards";
import { HomeWeatherBand } from "@/components/site/home-weather";
import { GalleryLightbox } from "@/components/site/gallery-lightbox";
import { HERO_IMG } from "@/lib/images";
import { cardThumbSrc, previewSrc } from "@/lib/media-preview";
import { HOME_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";
import { DEFAULT_HOME_HERO, parseHeroTitle, sanitizeArticlesConfig, sanitizeNewsletterConfig, sanitizePeaksConfig, sanitizeProgramsConfig, sanitizeReportsConfig, sanitizeTeamConfig, sanitizeTestimonialsConfig, type ArticlesSectionConfig, type HomeConfig, type HomeSectionKey, type ProgramsSectionConfig, type ReportsSectionConfig } from "@/lib/home-config";
import { usePageTitle } from "@/lib/use-page-title";
import { statIcon } from "@/lib/stats-icons";
import { cn } from "@/lib/utils";
import { normalizeDigits, toFa } from "@/lib/fa";
import type { Program, Peak, Report, Article, Testimonial, SiteStats } from "@/lib/types";
import { Mountain, Quote, CircleCheck, ArrowLeft, Flag, Users, Award, Calendar, UserRound, Maximize2 } from "lucide-react";
import { useUi } from "@/lib/store";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("request failed");
  return res.json();
}

const TEAM = [
  { name: "مهرداد کاظمی", role: "سرپرست فنی" },
  { name: "نگار احمدی", role: "مربی کوهنوردی" },
  { name: "آرش مرادی", role: "سرپرست طبیعت‌گردی" },
  { name: "سارا محمدی", role: "مسئول آموزش" },
];

/** کارت‌های «مقالات آموزشی» صفحه اصلی — ترتیب از تنظیمات پنل (پین‌شده اول). */
function pickHomeArticles(items: Article[], cfg: ArticlesSectionConfig, headerSlug?: string): Article[] {
  const by =
    cfg.sort === "popular"
      ? (a: Article, b: Article) => (b.views || 0) - (a.views || 0)
      : (a: Article, b: Article) => (b.publishedISO || "").localeCompare(a.publishedISO || "");
  // مقالهٔ پین‌شده اول می‌ماند — بعد بقیه به‌ترتیب معیار
  const pinned = headerSlug ? items.filter((a) => a.slug === headerSlug) : [];
  const others = items.filter((a) => a.slug !== headerSlug).sort(by);
  return [...pinned, ...others].slice(0, 3);
}

/** سه کارت «برنامه‌های پیش‌رو» صفحه اصلی — فیلتر دسته + ترتیب + حذف پایان‌یافته/لغوشده از تنظیمات پنل. */
function pickHomePrograms(items: Program[], cfg: ProgramsSectionConfig): Program[] {
  const inScope = (p: Program) =>
    cfg.categoryScope === "all" || (p.category || "کوهنوردی").trim() === "کوهنوردی";
  const visible = (p: Program) =>
    !cfg.hideEndedCancelled || (p.status !== "لغو شده" && p.status !== "پایان یافته");
  const rest = items.filter((p) => inScope(p) && visible(p));
  const by =
    cfg.sort === "altitude"
      ? (a: Program, b: Program) => (b.maxAlt || 0) - (a.maxAlt || 0)
      : (a: Program, b: Program) => (a.startISO || "").localeCompare(b.startISO || "");
  // پین‌شده‌ها اول می‌مانند (به‌ترتیب معیار مرتب می‌شوند) — بعد بقیه
  const pinned = rest.filter((p) => p.pinned).sort(by);
  const others = rest.filter((p) => !p.pinned).sort(by);
  return [...pinned, ...others].slice(0, 3);
}

/** ارتفاع عددی گزارش از رشتهٔ «۴٬۸۵۰ متر» (ارقام فارسی) — نامعتبر = صفر. */
function reportAltitude(r: Report): number {
  const n = Number(normalizeDigits(String(r.stats?.altitude ?? "")).replace(/[^0-9]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** کارت‌های «آخرین گزارش‌های صعود» صفحه اصلی — فیلتر دسته + ترتیب از تنظیمات پنل (پین‌شده اول). */
function pickHomeReports(items: Report[], cfg: ReportsSectionConfig, headerSlug?: string): Report[] {
  const rest = items.filter(
    (r) => cfg.categoryScope === "all" || (r.type || "کوهنوردی").trim() === "کوهنوردی"
  );
  const by =
    cfg.sort === "altitude"
      ? (a: Report, b: Report) => reportAltitude(b) - reportAltitude(a)
      : (a: Report, b: Report) => (b.dateISO || "").localeCompare(a.dateISO || "");
  // گزارش پین‌شده اول می‌ماند — بعد بقیه به‌ترتیب معیار
  const pinned = headerSlug ? rest.filter((r) => r.slug === headerSlug) : [];
  const others = rest.filter((r) => r.slug !== headerSlug).sort(by);
  return [...pinned, ...others].slice(0, 4);
}

export function HomeView() {

  // عنوان تب مرورگر — صفحهٔ اصلی از عنوان پیش‌فرض سئو استفاده می‌کند
  usePageTitle("");
  // لایت‌باکس گالری صفحه اصلی — ایندکس تصویر باز (null = بسته)
  const [galleryOpen, setGalleryOpen] = useState<number | null>(null);
  // دکمهٔ «ثبت‌نام در گروه» جعبهٔ CTA — مودال ورود/ثبت‌نام روی تب ثبت‌نام
  const openLogin = useUi((s) => s.openLogin);

  const { data: stats } = useQuery({ queryKey: ["stats"], queryFn: () => fetchJson<SiteStats>("/api/stats") });
  const { data: programsData, isLoading: loadingPrograms } = useQuery({
    queryKey: ["programs", "latest"],
    // بیشتر از ۳ می‌گیریم تا پس از فیلتر پنل (دسته/پایان‌یافته/لغوشده) باز ۳ کارت پر شود
    queryFn: () => fetchJson<{ items: Program[] }>("/api/programs?limit=12"),
  });
  const { data: peaksData } = useQuery({ queryKey: ["peaks", "home"], queryFn: () => fetchJson<{ items: Peak[] }>("/api/peaks?view=home") });
  const { data: reportsData, isLoading: loadingReports } = useQuery({
    queryKey: ["reports", "home"],
    // بیشتر از ۴ می‌گیریم تا پس از فیلتر پنل باز ۴ کارت پر شود
    queryFn: () => fetchJson<{ items: Report[]; headerSlug?: string }>("/api/reports?limit=12"),
  });
  const { data: articlesData, isLoading: loadingArticles } = useQuery({
    queryKey: ["articles", "home"],
    // بیشتر از ۳ می‌گیریم تا پس از ترتیب پنل، ۳ کارت پر شود
    queryFn: () => fetchJson<{ items: Article[]; headerSlug?: string }>("/api/articles?limit=8"),
  });
  // گالری صفحه اصلی — انتخاب مرتب از کتابخانه رسانه (مدیریت از پنل ← «صفحه اصلی»)؛
  // تا ذخیرهٔ اولین انتخاب دستی، تازه‌ترین تصاویر پوشهٔ «گالری» نمایش داده می‌شود
  const { data: testimonialsData } = useQuery({
    queryKey: ["testimonials"],
    queryFn: () => fetchJson<{ items: Testimonial[] }>("/api/testimonials"),
  });
  // Homepage manager (admin): hero copy + section order/visibility.
  // Undefined while loading → defaults below → zero layout shift.
  const { data: homeCfg, isFetched: homeCfgFetched } = useQuery({ queryKey: ["home-config"], queryFn: () => fetchJson<HomeConfig>("/api/home-config") });
  // اعضای «تیم حرفه‌ای ما» — رفع‌شده از کاربران (نام + عکس پروفایل)؛ خالی = پیش‌فرض گروه
  const homeTeam = homeCfg?.team ?? [];

  const hero = { ...DEFAULT_HOME_HERO, ...(homeCfg?.hero ?? {}) };
  // فقط «یک» عکس هیرو: تا تنظیمات صفحه اصلی نرسیده هیچ عکسی رندر نمی‌شود
  // (قبلاً عکس پیش‌فرض اول لود می‌شد و عکس ادمین بعداً روی آن می‌نشست)
  const heroImage = homeCfgFetched ? (hero.image || HERO_IMG) : null;
  const homeSections = homeCfg?.sections ?? [];
  // هدر و متن‌های بخش تیم از تنظیمات پنل (پیش‌فرض = متن‌های فعلی)
  const teamCfg = sanitizeTeamConfig(homeSections.find((s) => s.key === "team")?.config);
  // «صدای همراهان ما» — نظرات منتخب انتخابی پنل (به همان ترتیب)؛ خالی = همهٔ نظرات (سازگاری با قبل)
  const testiCfg = sanitizeTestimonialsConfig(homeSections.find((s) => s.key === "testimonials")?.config);
  const homeTestimonials = homeCfg?.testimonials;
  const testimonialItems =
    homeTestimonials && homeTestimonials.length > 0 ? homeTestimonials : (testimonialsData?.items ?? []);
  // «دعوت به عضویت» — سه خط متن + تصویر پس‌زمینه از تنظیمات پنل (لایهٔ کدرکننده ثابت می‌ماند)
  const newsCfg = sanitizeNewsletterConfig(homeSections.find((s) => s.key === "newsletter")?.config);
  // تنظیمات «برنامه‌های پیش‌رو» از پنل — تا نرسیدن پاسخ، پیش‌فرض (همه/تاریخ/حذف پایان‌یافته و لغوشده)
  const programsCfg = sanitizeProgramsConfig(homeSections.find((s) => s.key === "programs")?.config);
  const homePrograms = pickHomePrograms(programsData?.items ?? [], programsCfg);
  // تنظیمات «آخرین گزارش‌های صعود» از پنل — تا نرسیدن پاسخ، پیش‌فرض (همه/تاریخ)
  const reportsCfg = sanitizeReportsConfig(homeSections.find((s) => s.key === "reports")?.config);
  const homeReports = pickHomeReports(reportsData?.items ?? [], reportsCfg, reportsData?.headerSlug);
  // تنظیمات «مقالات آموزشی» از پنل — تا نرسیدن پاسخ، پیش‌فرض (جدیدترین)
  const articlesCfg = sanitizeArticlesConfig(homeSections.find((s) => s.key === "articles")?.config);
  const homeArticles = pickHomeArticles(articlesData?.items ?? [], articlesCfg, articlesData?.headerSlug);
  // قله‌های نمایشی «قله‌های قابل صعود» از پنل — خالی = خودکار (۴ قلهٔ اول)؛ کمبود با بلندترین‌ها پر می‌شود
  const peaksCfg = sanitizePeaksConfig(homeSections.find((s) => s.key === "peaks")?.config);
  const homePeaks = (() => {
    const all = peaksData?.items ?? [];
    if (peaksCfg.peaks.length === 0) return all.slice(0, 4);
    const chosen = peaksCfg.peaks
      .map((n) => all.find((p) => p.name === n))
      .filter((p): p is Peak => Boolean(p));
    if (chosen.length >= 4) return chosen.slice(0, 4);
    const rest = all.filter((p) => !chosen.some((c) => c.name === p.name));
    return [...chosen, ...rest].slice(0, 4);
  })();

  /** تیتر هیرو: فقط واژه‌های بین دو $ رنگ تاکیدی می‌گیرند (مثل «به بلندای آرزوها $صعود کن$»).
   *  بدون $ هیچ بخشی رنگی نمی‌شود. */
  const heroAccent = hero.accentColor.trim();
  const heroTitleParts = parseHeroTitle(hero.title);
  const heroHasAccent = heroTitleParts.some((p) => p.accent);

  const peaks = peaksData?.items ?? [];
  const galleryTiles = homeCfg?.gallery?.items ?? [];

  // نوار شمارنده — اگر در پنل تنظیم شده، همان (متن/شماره/آیکون/رنگ‌ها)؛ وگرنه آمار زندهٔ فعلی
  const statsCfg = homeCfg?.stats ?? null;
  const statItems: { value: number; label: string; Icon: typeof Mountain }[] | null = statsCfg
    ? statsCfg.items.map((it) => ({ value: it.value, label: it.label, Icon: statIcon(it.icon) }))
    : stats
      ? [
          { value: stats.successfulClimbs, label: "صعود موفق", Icon: Flag },
          { value: stats.peaksClimbed, label: "قله صعودشده", Icon: Mountain },
          { value: stats.activeMembers, label: "عضو فعال", Icon: Users },
          { value: stats.yearsExperience, label: "سال تجربه", Icon: Award },
        ]
      : null;
  const statsText = statsCfg?.textColor || "";
  const statsBg = statsCfg?.background || "";

  /* ── Section renderers — same markup as before, now referenced by key so the
        admin's order/visibility config ( صفحه اصلی ) drives the homepage. ── */
  const sectionRenderers: Record<HomeSectionKey, () => ReactNode> = {
    /* ── پنجرهٔ صعود — live weather band (Open-Meteo) ── */
    weather: () => <HomeWeatherBand />,

    /* ── برنامه‌های پیش‌رو ── */
    programs: () => (
      <section className="py-16 md:py-20">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          <SectionHeader kicker="فرصت‌های صعود" title="برنامه‌های پیش‌رو" linkHref="/programs" linkLabel="تمام برنامه‌ها" accent={heroAccent} />
          {loadingPrograms ? (
            <GridSkeleton count={3} />
          ) : (
            <Reveal>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {homePrograms.map((p) => (
                  <ProgramCard key={p.id} program={p} />
                ))}
              </div>
            </Reveal>
          )}
        </div>
      </section>
    ),

    /* ── قله‌های قابل صعود ── */
    peaks: () => (
      <section className="bg-sand py-16 md:py-20">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          <SectionHeader kicker="بلندی‌های ایران" title="قله‌های قابل صعود" linkHref="/peaks" linkLabel="مشاهده همه قله‌ها و مسیرها" accent={heroAccent} />
          <Reveal>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {homePeaks.map((p) => (
                <HomePeakCard key={p.id} peak={p} />
              ))}
            </div>
          </Reveal>
          {peaks.length === 0 && (
            <p className="text-center text-smoke py-10">قله‌ای در فهرست نیست.</p>
          )}
        </div>
      </section>
    ),

    /* ── آخرین گزارش سفرها (masonry RTL) ── */
    reports: () => (
      <section className="py-16 md:py-20">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          <SectionHeader kicker="سفرنامه‌ها" title="آخرین گزارش سفرها" linkHref="/reports" linkLabel="مشاهده آرشیو کامل گزارش‌ها" accent={heroAccent} />
          {loadingReports ? (
            <GridSkeleton count={4} />
          ) : (
            <Reveal>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {homeReports.map((r) => (
                  <ReportGridCard key={r.id} report={r} pinned={r.slug === reportsData?.headerSlug} />
                ))}
              </div>
            </Reveal>
          )}
        </div>
      </section>
    ),

    /* ── مقالات آموزشی ── */
    articles: () => (
      <section className="bg-sand py-16 md:py-20">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          <SectionHeader kicker="دانشنامه کوهنوردی" title="مقالات آموزشی" linkHref="/articles" linkLabel="تمام مقالات" accent={heroAccent} />
          {loadingArticles ? (
            <GridSkeleton count={3} />
          ) : (
            <Reveal>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {homeArticles.map((a) => (
                  <ArticleGridCard key={a.slug} article={a} pinned={a.slug === articlesData?.headerSlug} />
                ))}
              </div>
            </Reveal>
          )}
        </div>
      </section>
    ),

    /* ── گالری تصاویر — چیدمان بنتو با احترام کامل به ترتیب، جایگاه، حالت قاب (عادی/کشیده/عریض/شاخص) و تیک tall ── */
    gallery: () => {
      const visibleTiles = galleryTiles.slice(0, 6);
      const extraCount = Math.max(0, galleryTiles.length - visibleTiles.length);
      const count = visibleTiles.length;

      const hasExplicitConfig = visibleTiles.some(
        (g) => (g.layout && g.layout !== "auto") || Boolean(g.tall)
      );

      const resolveEffectiveLayout = (
        g: (typeof visibleTiles)[number],
        idx: number
      ): "normal" | "tall" | "wide" | "featured" => {
        if (g.layout && g.layout !== "auto") return g.layout;
        if (g.tall) return "tall";
        if (hasExplicitConfig) return "normal";
        // پیش‌فرض متعادل وقتی هیچ تصویری حالت دستی یا tall ندارد
        if (count === 1) return "featured";
        if (count === 2) return "wide";
        if (count === 3) return idx === 0 ? "featured" : "wide";
        if (count === 4) return idx === 0 ? "featured" : idx === 1 ? "wide" : "normal";
        if (count === 5) return idx === 0 ? "featured" : "normal";
        return idx === 0 || idx === 3 ? "tall" : "normal";
      };

      const spanClassFor = (layout: "normal" | "tall" | "wide" | "featured"): string => {
        if (count === 1 && !hasExplicitConfig) return "col-span-2 md:col-span-4 aspect-[16/9] md:aspect-[21/9]";
        if (count === 2 && !hasExplicitConfig) return "col-span-2 md:col-span-2 aspect-[16/10]";
        switch (layout) {
          case "featured":
            return "col-span-2 row-span-2";
          case "wide":
            return "col-span-2 row-span-1";
          case "tall":
            return "col-span-1 row-span-2";
          case "normal":
          default:
            return "col-span-1 row-span-1";
        }
      };

      const cropClassFor = (crop: string | undefined): string => {
        if (crop === "top") return "object-top";
        if (crop === "bottom") return "object-bottom";
        return "object-center";
      };

      const useDenseAutoRows = !(count <= 2 && !hasExplicitConfig);

      return (
        <section className="py-16 md:py-20">
          <div className="mx-auto max-w-[1200px] px-4 md:px-6">
            <SectionHeader
              kicker="خاطرات مشترک"
              title="گالری تصاویر"
              linkHref="/gallery"
              linkLabel="آرشیو گالری"
              accent={heroAccent}
            />
            {visibleTiles.length === 0 ? (
              <div className="rounded-2xl border border-line bg-card px-6 py-12 text-center text-sm text-smoke">
                تصاویر منتخب به‌زودی در این بخش نمایش داده می‌شوند.
              </div>
            ) : (
              <Reveal>
                <div
                  className={cn(
                    "grid grid-cols-2 md:grid-cols-4 gap-3.5 md:gap-4",
                    useDenseAutoRows &&
                      "grid-flow-dense auto-rows-[155px] sm:auto-rows-[185px] md:auto-rows-[205px]"
                  )}
                >
                  {visibleTiles.map((g, i) => {
                    const effectiveLayout = resolveEffectiveLayout(g, i);
                    const isHeroTile =
                      effectiveLayout === "featured" || effectiveLayout === "tall" || (i === 0 && count >= 3);
                    const isLastWithMore = i === visibleTiles.length - 1 && extraCount > 0;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGalleryOpen(i)}
                        aria-label={`نمایش تصویر ${g.title || toFa(i + 1)}`}
                        className={cn(
                          "group relative block w-full h-full cursor-pointer overflow-hidden rounded-2xl border border-line/60 bg-sand text-right focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-brand",
                          spanClassFor(effectiveLayout)
                        )}
                      >
                        <Image
                          src={cardThumbSrc(g.url)}
                          alt={g.alt || g.title || "تصویر گالری کوهستان"}
                          fill
                          sizes={
                            effectiveLayout === "featured" || effectiveLayout === "wide"
                              ? "(max-width:768px) 100vw, 600px"
                              : "(max-width:768px) 50vw, 300px"
                          }
                          className={cn(
                            "object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]",
                            cropClassFor(g.crop)
                          )}
                        />

                        {/* لایهٔ کنتراست خوانا — در قاب شاخص همیشه نرم و خوانا، در قاب‌های دیگر روی هاور تقویت می‌شود */}
                        <div
                          className={cn(
                            "pointer-events-none absolute inset-0 transition-opacity duration-300",
                            isHeroTile
                              ? "bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-90 group-hover:opacity-100"
                              : "bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-60 group-hover:opacity-100"
                          )}
                        />

                        {/* نشانهٔ بزرگ‌نمایی */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-3 left-3 grid size-8 place-items-center rounded-xl bg-black/45 text-white opacity-0 backdrop-blur-xs transition-all duration-300 group-hover:opacity-100"
                        >
                          <Maximize2 className="size-3.5" />
                        </span>

                        {isLastWithMore ? (
                          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/45 backdrop-blur-[1px]">
                            <span className="text-lg font-black text-white tabular-nums">
                              +{toFa(extraCount)} تصویر دیگر
                            </span>
                          </div>
                        ) : null}

                        {/* عنوان و توضیح کوتاه */}
                        {g.title ? (
                          <div className="pointer-events-none absolute inset-x-3.5 bottom-3 text-right">
                            <p
                              className={cn(
                                "font-bold text-white leading-snug drop-shadow-xs",
                                isHeroTile ? "text-sm md:text-base line-clamp-1" : "text-xs md:text-[13px] line-clamp-1"
                              )}
                            >
                              {g.title}
                            </p>
                            {isHeroTile && g.caption ? (
                              <p className="mt-1 hidden sm:line-clamp-1 text-xs text-white/80">
                                {g.caption}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </Reveal>
            )}
            <GalleryLightbox
              photos={galleryTiles.map((g) => ({ url: g.url, title: g.title, caption: g.caption || "" }))}
              open={galleryOpen}
              onClose={() => setGalleryOpen(null)}
            />
          </div>
        </section>
      );
    },

    /* ── تیم حرفه‌ای ما — الگو از design-dewdrop-dashboard: بگراند سرمه‌ای گرادیانی،
          کارت‌های تیره، دایرهٔ «رنگ تاکیدی هیرو» با عکس پروفایل/سرواژه، نشان متن آزاد تجربه ── */
    team: () => {
      const teamAccent = heroAccent || "#e8a838";
      const members = homeTeam.length > 0 ? homeTeam : TEAM.map((m) => ({ ...m, avatar: "", years: "" }));
      return (
        <section className="relative overflow-hidden bg-gradient-to-bl from-[#0e2e4f] via-[#0a2340] to-[#071a2f] py-16 md:py-20">
          {/* هالهٔ نرم نور در بالای بخش — مثل مرجع */}
          <div aria-hidden="true" className="pointer-events-none absolute -top-40 right-1/2 h-80 w-[620px] translate-x-1/2 rounded-full bg-[#4d8fc7]/15 blur-3xl" />
          <div className="relative mx-auto max-w-[1200px] px-4 md:px-6">
            <Reveal className="flex flex-col items-center text-center">
              <p className="inline-flex select-none items-center gap-2.5 text-[13px] font-bold" style={{ color: teamAccent }}>
                <span aria-hidden="true" className="h-[2px] w-8 rounded-full" style={{ background: teamAccent }} />
                {teamCfg.kicker}
              </p>
              <h2 className="mt-2 text-[22px] font-bold text-white md:text-[28px]">{teamCfg.title}</h2>
              <p className="mt-1.5 text-[15px] text-slate-300/80">{teamCfg.subtitle}</p>
            </Reveal>
            <Reveal delay={0.08}>
              <div className="mt-10 grid grid-cols-2 gap-4 md:gap-6 lg:grid-cols-4">
                {members.map((m, i) => (
                  <div
                    key={`${m.name}-${i}`}
                    className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#10304f]/55 px-3 py-7 text-center shadow-[0_10px_34px_rgba(2,12,27,0.35)] backdrop-blur-[2px] transition-transform duration-300 hover:-translate-y-1 md:px-4"
                  >
                    {m.avatar ? (
                      <img
                        src={previewSrc(m.avatar)}
                        alt={m.name}
                        className="size-20 rounded-full border-[3px] object-cover shadow-lg md:size-24"
                        style={{ borderColor: teamAccent }}
                      />
                    ) : (
                      /* عضو تیم بدون عکس پروفایل — آیکون کاربر به‌جای حروف اول نام */
                      <span
                        aria-hidden="true"
                        className="grid size-20 shrink-0 place-items-center rounded-full text-[#312003] shadow-lg md:size-24"
                        style={{ background: teamAccent }}
                      >
                        <UserRound className="size-9 md:size-10" />
                      </span>
                    )}
                    <h3 className="mt-4 text-[15px] font-bold text-white md:text-base">{m.name}</h3>
                    <p className="mt-1 text-[12px] text-slate-300/75 md:text-[13px]">{m.role}</p>
                    {m.years ? (
                      <p className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#081c30]/70 px-3 py-1 text-[11.5px] text-white/90">
                        <Mountain className="size-3.5" style={{ color: teamAccent }} />
                        {m.years}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      );
    },

    /* ── صدای همراهان ما (carousel RTL) ── */
    testimonials: () => (
      <section className="bg-sand py-16 md:py-20">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          <SectionHeader center title={testiCfg.title} kicker={testiCfg.kicker} subtitle={testiCfg.subtitle} />
          <Reveal>
            <Carousel
              dir="rtl"
              opts={{ direction: "rtl", align: "start", loop: true }}
              className="w-full max-w-[900px] mx-auto"
            >
              <CarouselContent className="py-2">
                {testimonialItems.map((t) => (
                  <CarouselItem key={t.id} className="md:basis-1/2 lg:basis-1/2">
                    <figure className="relative bg-card rounded-2xl border border-line shadow-card p-5 h-full flex flex-col overflow-hidden">
                      <Quote className="absolute top-5 left-5 size-9 text-lake/15" aria-hidden="true" />
                      <blockquote className="relative text-[11px] md:text-xs leading-6 text-ink flex-1">{t.content}</blockquote>
                      <figcaption className="relative flex items-center gap-3 mt-4 pt-4 border-t border-line">
                        {t.avatar ? (
                          <img src={previewSrc(t.avatar)} alt={t.name} className="size-10 shrink-0 rounded-full border border-line object-cover" />
                        ) : (
                          <UserAvatar name={t.name} size={40} />
                        )}
                        <div className="flex-1">
                          <div className="font-bold text-[13px]">{t.name}</div>
                          <div className="text-[11px] text-smoke mt-0.5">{t.programLabel}</div>
                        </div>
                        <Stars rating={t.rating} />
                      </figcaption>
                    </figure>
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious className="right-[-4px] lg:right-[-56px] left-auto rounded-full border-line" />
              <CarouselNext className="left-[-4px] lg:left-[-56px] right-auto rounded-full border-line" />
            </Carousel>
          </Reveal>
        </div>
      </section>
    ),

    /* ── جعبهٔ دعوت به عضویت (رفرنس: باکس «آماده‌اید برای صعود…»)؛
          دکمهٔ اصلی ← فرم ورود/ثبت‌نام روی تب ثبت‌نام ── */
    newsletter: () => (
      <section aria-label="دعوت به عضویت" className="relative mx-auto max-w-[1200px] px-4 md:px-6 pt-12 md:pt-16 pb-8 md:pb-10">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-forest-deep via-forest to-slate-900 text-white p-8 md:p-12 shadow-card">
          {/* بافت تصویری کم‌رنگ پس زمینه (لایهٔ کدرکننده حفظ شده) — عکس کوهستان از تنظیمات پنل */}
          <div className="absolute inset-0 opacity-15 pointer-events-none select-none" aria-hidden="true">
            {newsCfg.image ? <Image src={previewSrc(newsCfg.image)} alt="" fill sizes="100vw" className="object-cover" /> : null}
          </div>
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-sun tracking-wider mb-3">
              <Mountain className="size-4 text-sun shrink-0" aria-hidden="true" />
              {newsCfg.kicker}
            </span>
            <h3 className="font-display text-2xl md:text-3xl lg:text-4xl leading-tight">
              {newsCfg.title}
            </h3>
            <p className="text-white/80 text-sm md:text-base leading-relaxed mt-3">
              {newsCfg.text}
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-6">
              <button
                type="button"
                onClick={() => openLogin("register")}
                className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl bg-sun hover:bg-sun-deep text-ink-on-sun font-bold text-sm md:text-base transition-all duration-200 cursor-pointer shadow-md hover:shadow-lg hover:-translate-y-0.5"
              >
                ثبت‌نام در گروه
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
              <Link href="/programs/calendar">
                <span className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white font-semibold text-sm md:text-base transition-all duration-200 cursor-pointer hover:-translate-y-0.5">
                  <Calendar className="size-4" aria-hidden="true" />
                  مشاهده تقویم سفرها
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    ),
  };

  return (
    <div className="animate-in-fa">
      {/* ── HERO (content managed from admin → «صفحه اصلی») ──
          طرح رفرنس (alpnavardan.ai.studio): عکس تمام‌صفحه با ken-burns + دو لایه
          تیره‌کننده + بِج کیکر + تیتر درشت با دمِ طلایی + دکمه‌ها + نوار دلایل.
          باکس سرچ رفرنس عمداً حذف شده است. */}
      <section className="relative min-h-[640px] md:min-h-[720px] -mt-16 lg:-mt-20 overflow-hidden flex flex-col justify-between bg-forest-deep">
        <div className="absolute inset-0">
          {heroImage && (
            <Image
              src={previewSrc(heroImage)}
              alt={hero.imageAlt || "قله دماوند در سپیده‌دم"}
              fill
              priority
              className="object-cover"
              style={{ objectPosition: sanitizeHeroFocus(hero.imageFocus, HOME_HERO_FOCUS_DEFAULT) }}
              sizes="100vw"
            />
          )}
        </div>
        <div className="absolute inset-0 hero-overlay" />
        <div className="absolute inset-0 hero-vignette pointer-events-none" />
        {/* جای خالی زیر هدرِ شفاف — محتوا از زیر منو شروع نمی‌شود */}
        <div className="h-16 lg:h-20" aria-hidden="true" />
        <div className="relative z-10 mx-auto max-w-[1200px] w-full px-4 md:px-6 py-10 md:py-14">
          {!homeCfgFetched ? (
            /* اسکلت هیرو تا رسیدن تنظیمات — تا رنگ/متن نهایی نیامده، چیز اشتباه نمایش داده نشود */
            <div className="max-w-2xl" aria-hidden="true">
              <div className="h-7 w-56 rounded-full bg-white/15 skeleton-fa mb-5" />
              <div className="h-14 w-4/5 rounded-xl bg-white/15 skeleton-fa" />
              <div className="mt-3 h-14 w-3/5 rounded-xl bg-white/15 skeleton-fa" />
              <div className="mt-4 h-6 w-2/3 rounded-lg bg-white/10 skeleton-fa" />
              <div className="mt-8 flex gap-3.5">
                <div className="h-12 w-44 rounded-xl bg-white/15 skeleton-fa" />
                <div className="h-12 w-36 rounded-xl bg-white/10 skeleton-fa" />
              </div>
            </div>
          ) : (
          <div className="max-w-2xl">
            {hero.description ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs md:text-sm text-white font-medium mb-5 shadow-sm">
                <Mountain className={cn("size-4 shrink-0", !heroAccent && "text-sun")} style={heroAccent ? { color: heroAccent } : undefined} aria-hidden="true" />
                {hero.description}
              </div>
            ) : null}
            <h1 className="font-logo text-white text-[38px] sm:text-[50px] md:text-[64px] leading-[1.25] text-balance-fa drop-shadow-md">
              {heroHasAccent ? (
                heroTitleParts.map((p, i) =>
                  p.accent ? (
                    <span key={i} className={cn(!heroAccent && "text-sun")} style={heroAccent ? { color: heroAccent } : undefined}>
                      {p.text}
                    </span>
                  ) : (
                    <Fragment key={i}>{p.text}</Fragment>
                  )
                )
              ) : (
                hero.title
              )}
            </h1>
            <p className="text-white/90 text-base md:text-lg leading-relaxed mt-4 max-w-xl drop-shadow">
              {hero.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3.5 mt-8">
              {hero.primaryLabel ? (
                <Link href={hero.primaryHref || "/programs"}>
                  <span
                    className="inline-flex items-center justify-center gap-2 h-12.5 px-7 rounded-xl bg-sun hover:bg-sun-deep text-ink-on-sun font-bold text-sm md:text-base shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
                    style={heroAccent ? { background: heroAccent } : undefined}
                  >
                    {hero.primaryLabel}
                    <ArrowLeft className="size-4.5" aria-hidden="true" />
                  </span>
                </Link>
              ) : null}
              {hero.secondaryLabel ? (
                <Link href={hero.secondaryHref || "/reports"}>
                  <span className="inline-flex items-center justify-center gap-2 h-12.5 px-6 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/35 text-white font-semibold text-sm md:text-base hover:-translate-y-0.5 transition-all duration-200 cursor-pointer">
                    {hero.secondaryLabel}
                  </span>
                </Link>
              ) : null}
            </div>
            {/* نوار دلایل زیر دکمه‌ها — متن‌ها از تنظیمات پنل؛ فقط بدون باکس سرچ */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-8 pt-6 border-t border-white/20 text-white/90 text-xs">
              {hero.facts.map((fact) => (
                <div key={fact} className="flex items-center gap-2">
                  <CircleCheck className={cn("size-4 shrink-0", !heroAccent && "text-sun")} style={heroAccent ? { color: heroAccent } : undefined} aria-hidden="true" />
                  {fact}
                </div>
              ))}
            </div>
          </div>
          )}
        </div>
      </section>

      {/* ── STATS BAND — باند یکپارچه آلپی (گزینه الف)؛ رنگ‌ها از «ویرایش نوار شمارنده» پنل ── */}
      <section
        id="club-stats"
        aria-label="آمار گروه"
        className={cn(
          "relative z-10 scroll-mt-24",
          !statsBg && "bg-[linear-gradient(135deg,#03172c,#003757)]"
        )}
        style={statsBg ? { background: statsBg } : undefined}
      >
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 grid grid-cols-2 lg:grid-cols-4">
          {(statItems ?? Array.from({ length: 4 })).map((s, i) =>
            s ? (
              <div
                key={s.label}
                className={cn(
                  "flex items-center justify-center gap-4 py-7 px-3 border-white/10",
                  i % 2 === 1 && "border-s",
                  i >= 2 && "border-t lg:border-t-0",
                  i > 0 ? "lg:border-s" : "lg:border-s-0"
                )}
              >
                <span className="size-11 md:size-12 rounded-xl bg-white/10 grid place-items-center shrink-0" aria-hidden="true">
                  <s.Icon className="size-5 md:size-6" style={{ color: "var(--color-sun)" }} />
                </span>
                <span className="flex flex-col">
                  <CountUp
                    value={s.value}
                    plus
                    className="text-2xl font-black leading-none"
                    style={{ color: statsText || "#ffffff" }}
                  />
                  <span className="text-xs md:text-sm mt-2" style={{ color: statsText || "#ffffff" }}>{s.label}</span>
                </span>
              </div>
            ) : (
              <div key={i} className="flex items-center justify-center gap-4 py-7 px-3">
                <div className="h-12 w-12 rounded-xl bg-white/10 skeleton-fa" />
                <span className="flex flex-col gap-2">
                  <span className="h-8 w-20 rounded bg-white/10 skeleton-fa" />
                  <span className="h-3.5 w-14 rounded bg-white/10 skeleton-fa" />
                </span>
              </div>
            )
          )}
        </div>
      </section>

      {/* ── Managed sections — rendered in the admin-configured order, skipping disabled ones ── */}
      {homeSections.map((s) => (
        <Fragment key={s.key}>{s.enabled ? sectionRenderers[s.key]?.() : null}</Fragment>
      ))}
    </div>
  );
}
