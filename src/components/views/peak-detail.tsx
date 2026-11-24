"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppLink as Link } from "@/components/site/app-link";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, peakUrlName } from "@/lib/slug";
import {
  Mountain,
  Layers,
  MapPin,
  CalendarCheck2,
  Compass,
  Camera,
  Images,
  ArrowLeft,
  Route,
  Footprints,
  BookOpen,
  ExternalLink,
  CloudSun,
  Star,
} from "lucide-react";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { WeatherSection } from "@/components/site/weather-panel";
import { SectionHead } from "@/components/site/section-card";
import { HeroShell } from "@/components/site/hero-shell";
import { UnderHeroBox, type UnderHeroStat } from "@/components/site/under-hero";
import { PAGE_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PeakCard, ProgramCard } from "@/components/site/cards";
import { ReportGridCard } from "@/components/site/report-cards";
import { GalleryEmbed } from "@/components/site/gallery-embed";
import { ShareBox } from "@/components/site/share-box";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { cn } from "@/lib/utils";
import { faNumber, toFa } from "@/lib/fa";
import { useRecent } from "@/lib/recent";
import type { Peak, Program, GalleryPhoto, Report } from "@/lib/types";
import { usePageTitle } from "@/lib/use-page-title";

function PeakStatValue({ value, unit }: { value: string; unit: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      {value}
      <span className="text-xs font-semibold text-smoke">{unit}</span>
    </span>
  );
}

interface PeakPhoto extends GalleryPhoto {
  caption?: string;
  description?: string;
}

interface PeakBundle {
  peak: Peak;
  programs: Program[];
  photos: PeakPhoto[];
  nearbyPeaks?: Peak[];
}

/** آیتم /api/tracks?peak= — TrackData + اتصال به برنامهٔ مرتبط */
type PeakTrackItem = TrackData & { programSlug: string; featured: boolean };

/** «۹٫۲» — ارقام فارسی با ممیز فارسی (همسان با faDecimal داخل track-view) */
function faDecimal(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

/** خلاصهٔ تک‌سطری برای زیرعنوان هیرو — متن چندپاراگرافی هیرو را سنگین نکند */
function summarizeForHero(text: string | undefined): string | undefined {
  const raw = (text ?? "").trim();
  if (!raw) return undefined;
  const firstPara = raw.split(/\n+/)[0]?.trim() ?? "";
  if (!firstPara) return undefined;
  const firstSentence = firstPara.split(/[.!؟]\s+/)[0]?.trim() ?? firstPara;
  const base = firstSentence.length >= 24 ? `${firstSentence}.` : firstPara;
  if (base.length <= 165) return base;
  return `${base.slice(0, 160).trim()}…`;
}

/**
 * بخش «مسیرهای GPS قله <نام قله>» — نمایش همیشگی در جزئیات هر قله:
 * - چندمسیره: نوار انتخابگر بین مسیرها (در صورت > ۱ مسیر) + TrackView بازطراحی‌شده
 * - در نبود فایل GPX متصل: باکس راهنمای شفاف (بدون پروفایل ساختگی قدیمی)
 */
function PeakTracksSection({ name, tracks }: { name: string; tracks: PeakTrackItem[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = tracks.find((t) => t.id === selectedId) ?? tracks.find((t) => t.featured) ?? tracks[0] ?? null;

  return (
    <section id="peak-tracks-section" className="scroll-mt-24" aria-labelledby="peak-tracks">
      <SectionHead id="peak-tracks" icon={Route} title={`مسیرهای GPS قله ${name}`} />
      <p className="mb-4 mt-1.5 text-sm text-smoke">
        {tracks.length > 1
          ? "مسیرهای GPS ثبت‌شدهٔ این قله — مسیر موردنظر را برای مشاهدهٔ پیش‌نمایش و نقشه انتخاب کنید."
          : tracks.length === 1
            ? "مسیر GPS ثبت‌شدهٔ این قله — برای مشاهدهٔ نقشهٔ تعاملی و نمودار ارتفاع روی دکمهٔ نمایش کلیک کنید."
            : "اطلاعات مسیرهای GPS ثبت‌شده برای این قله در این بخش قرار می‌گیرد."}
      </p>

      {selected ? (
        <>
          {tracks.length > 1 ? (
            <div
              className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-line bg-sand/40 p-1.5 dark:bg-card"
              role="tablist"
              aria-label="انتخاب مسیر GPS"
            >
              {tracks.map((t) => {
                const active = selected.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "flex-1 min-w-[200px] cursor-pointer rounded-xl px-4 py-2.5 text-right transition-all",
                      active
                        ? "bg-sky-brand text-white shadow-card"
                        : "text-ink hover:bg-card hover:text-forest-ink"
                    )}
                  >
                    <span className="block truncate text-sm font-bold">{t.name}</span>
                    <span
                      className={cn(
                        "mt-0.5 block text-[11px] tabular-nums",
                        active ? "text-white/85" : "text-smoke"
                      )}
                    >
                      ≈ {faDecimal(t.distanceKm)} کیلومتر · بیشینه {faNumber(t.maxElevation)} متر
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <TrackView key={selected.id} track={selected} />
        </>
      ) : (
        <div className="rounded-3xl border border-dashed border-line bg-card p-7 text-center shadow-card">
          <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-forest-tint text-sky-brand">
            <Route className="size-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-forest-ink">
            هنوز فایل مسیر GPS برای قلهٔ {name} ثبت نشده است.
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-6 text-smoke">
            پس از آپلود فایل GPX یا KML در بخش «مسیرها و Trackها» و اتصال به این قله در پنل مدیریت،
            نقشهٔ تعاملی و نمودار ارتفاع آن در اینجا نمایش داده می‌شود.
          </p>
        </div>
      )}
    </section>
  );
}

function jumpToSection(id: string) {
  if (typeof document === "undefined") return;
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Peak detail page — /peaks/<encoded-name>. */
export function PeakDetailView({ slug }: { slug: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["peak", slug],
    queryFn: () =>
      fetch(`/api/peaks/${slug}`).then((r) => (r.ok ? (r.json() as Promise<PeakBundle>) : Promise.reject(new Error("404")))),
  });
  usePageTitle(data?.peak?.name || slug);
  const recordRecent = useRecent((s) => s.record);

  const peakName = data?.peak?.name ?? "";

  const { data: tracksData, isLoading: tracksLoading } = useQuery({
    queryKey: ["peak-tracks", peakName],
    queryFn: () =>
      fetch(`/api/tracks?peak=${encodeURIComponent(peakName)}`).then((r) => r.json() as Promise<{ items: PeakTrackItem[] }>),
    enabled: peakName !== "",
  });
  const tracks = tracksData?.items ?? [];

  const { data: reportsData } = useQuery({
    queryKey: ["peak-reports", peakName],
    queryFn: () =>
      fetch(`/api/reports?peak=${encodeURIComponent(peakName)}`).then((r) => r.json() as Promise<{ items: Report[] }>),
    enabled: peakName !== "",
  });
  const relatedReports = (reportsData?.items ?? []).slice(0, 4);

  useEffect(() => {
    if (data?.peak && peakUrlName(decodePathSegment(slug)) !== peakUrlName(data.peak.name)) {
      navigate(`/peaks/${encodeURIComponent(peakUrlName(data.peak.name))}`, { replace: true });
    }
  }, [data, slug]);

  useEffect(() => {
    if (data?.peak) {
      recordRecent({
        kind: "peak",
        slug: data.peak.name,
        title: data.peak.name,
        image: data.peak.image,
        meta: `${data.peak.province} · ارتفاع ${faNumber(data.peak.height)} متر`,
      });
    }
  }, [data, recordRecent]);

  if (isLoading) {
    return (
      <div className="animate-in-fa">
        <div className="h-[264px] skeleton-fa" />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
          <GridSkeleton count={3} />
        </div>
      </div>
    );
  }

  if (isError || !data?.peak) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-24">
        <EmptyState
          title="قله‌ای با این نشانی نداریم"
          text="ممکن است نشانی تغییر کرده باشد؛ از فهرست قله‌ها، قله موردنظرتان را انتخاب کنید."
          actionLabel="بازگشت به فهرست قله‌ها"
          onAction={() => navigate("/peaks")}
        />
      </div>
    );
  }

  const { peak, programs: rawPrograms, photos, nearbyPeaks = [] } = data;
  const programs = rawPrograms.filter((p) =>
    ["در حال ثبت‌نام", "به‌زودی", "در حال ثبت نام", "به زودی"].includes((p.status ?? "").trim())
  );
  const heroSubtitle = summarizeForHero(peak.description);
  const paragraphs = (peak.description ?? "")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const hasCoords = peak.lat !== 0 || peak.lng !== 0;

  const stats: UnderHeroStat[] = [
    {
      icon: Mountain,
      value: <PeakStatValue value={faNumber(peak.height)} unit="متر" />,
      label: peak.simorgh ? "ارتفاع قله · سیمرغی" : "ارتفاع قله",
    },
    {
      icon: Layers,
      value: peak.range,
      valueClassName: "text-[15px] sm:text-base leading-snug",
      label: `استان ${peak.province}`,
    },
    {
      icon: CalendarCheck2,
      value: peak.bestSeason,
      valueClassName: "text-[15px] sm:text-base leading-snug",
      label: "بهترین فصل صعود",
    },
    {
      icon: Route,
      value:
        tracks.length > 0 ? (
          <PeakStatValue value={toFa(tracks.length)} unit="مسیر GPS" />
        ) : (
          <PeakStatValue value={toFa(programs.length)} unit="برنامه پیش‌رو" />
        ),
      label:
        tracks.length > 0
          ? `${toFa(programs.length)} برنامه فعال · ${toFa(relatedReports.length)} گزارش`
          : relatedReports.length > 0
            ? `${toFa(relatedReports.length)} گزارش مرتبط`
            : "مسیر GPS در انتظار ثبت",
    },
  ];

  const jumpTabs: { id: string; label: string; Icon: typeof Compass }[] = [
    { id: "peak-about-section", label: "درباره قله", Icon: Compass },
    { id: "peak-tracks-section", label: "مسیرهای GPS", Icon: Route },
    { id: "peak-weather-section", label: "هواشناسی", Icon: CloudSun },
    { id: "peak-programs-section", label: "برنامه‌های صعود", Icon: Footprints },
    ...(relatedReports.length > 0 ? [{ id: "peak-reports-section", label: "گزارش‌های صعود", Icon: BookOpen }] : []),
    ...(photos.length > 0 ? [{ id: "peak-photos-section", label: "تصاویر", Icon: Images }] : []),
    ...(nearbyPeaks.length > 0 ? [{ id: "peak-nearby-section", label: "قله‌های هم‌جوار", Icon: Mountain }] : []),
  ];

  return (
    <div className="animate-in-fa">
      {/* ── HERO ── */}
      <HeroShell
        image={peak.image}
        imageAlt={`قله ${peak.name}`}
        imageFocus={sanitizeHeroFocus(peak.imageFocus, PAGE_HERO_FOCUS_DEFAULT)}
        breadcrumbItems={[HOME_CRUMB, { label: "قله‌ها", href: "/peaks" }, { label: peak.name }]}
        kicker={`قله‌های ایران · ${peak.range}`}
        title={peak.name}
        subtitle={heroSubtitle}
        overlap="sm"
        meta={
          <>
            <span className="inline-flex items-center gap-2">
              <Mountain className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {faNumber(peak.height)} متر
            </span>
            <span className="inline-flex items-center gap-2">
              <Layers className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {peak.range}
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="size-4 shrink-0 text-sun" aria-hidden="true" />
              استان {peak.province}
            </span>
            <span className="inline-flex items-center gap-2">
              <CalendarCheck2 className="size-4 shrink-0 text-sun" aria-hidden="true" />
              بهترین فصل: {peak.bestSeason}
            </span>
          </>
        }
      />

      {/* باکس یکپارچهٔ زیر هیرو — همان قطعهٔ مشترک جزئیات برنامه */}
      <UnderHeroBox liftClassName="-mt-10 md:-mt-12" stats={stats} />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-6 pb-10">
        {/* نوار دسترسی سریع بین بخش‌های صفحه */}
        <nav
          aria-label="بخش‌های صفحه قله"
          className="flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-card px-2 py-1.5"
        >
          {jumpTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => jumpToSection(id)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold text-smoke transition-colors hover:bg-forest-tint/70 hover:text-forest-ink"
            >
              <Icon className="size-3.5 text-sky-brand" aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── MAIN COLUMN ── */}
          <div className="lg:col-span-2 space-y-10">
            {/* About — متن چندپاراگرافی خوانا + نوار خلاصه تایپوگرافیک */}
            <section id="peak-about-section" className="scroll-mt-24" aria-labelledby="peak-about">
              <SectionHead id="peak-about" icon={Compass} title={`درباره قله ${peak.name}`} />
              <div className="rounded-3xl border border-line bg-card p-6 shadow-card md:p-8">
                <div className="space-y-4">
                  {paragraphs.length > 0 ? (
                    paragraphs.map((para, idx) => (
                      <p key={idx} className="text-[15px] leading-8 text-ink text-justify">
                        {para}
                      </p>
                    ))
                  ) : (
                    <p className="text-[15px] leading-8 text-smoke">
                      اطلاعات تکمیلی این قله به‌زودی به‌روزرسانی می‌شود.
                    </p>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-4 text-xs text-smoke">
                  <span>
                    رشته‌کوه: <b className="text-ink">{peak.range}</b>
                  </span>
                  <span aria-hidden="true" className="text-line">·</span>
                  <span>
                    موقعیت: <b className="text-ink">استان {peak.province}</b>
                  </span>
                  <span aria-hidden="true" className="text-line">·</span>
                  <span className="inline-flex items-center gap-1">
                    {peak.simorgh ? (
                      <>
                        <Star className="size-3.5 text-amber-500" fill="currentColor" aria-hidden="true" />
                        <b className="text-forest-ink">عضو طرح سیمرغ ایران</b>
                      </>
                    ) : (
                      <span>قلهٔ شاخص کوهنوردی ایران</span>
                    )}
                  </span>
                  <span aria-hidden="true" className="text-line">·</span>
                  <span className="tabular-fa">
                    {programs.length > 0 ? (
                      <>
                        <b className="text-forest-ink">{toFa(programs.length)} برنامهٔ</b> ثبت‌شده در گروه
                      </>
                    ) : (
                      "آمادهٔ برنامه‌ریزی صعود"
                    )}
                  </span>
                </div>
              </div>
            </section>

            {/* مسیرهای GPS قله */}
            {tracksLoading ? (
              <div className="rounded-3xl border border-line bg-card p-6 shadow-card" aria-hidden="true">
                <div className="skeleton-fa h-6 w-56 rounded-lg" />
                <div className="skeleton-fa mt-4 h-56 w-full rounded-2xl" />
              </div>
            ) : (
              <PeakTracksSection name={peak.name} tracks={tracks} />
            )}

            {/* آب و هوا — پنل واحد دوتبه (عمومی + دقیقِ اعضا) */}
            <div id="peak-weather-section" className="scroll-mt-24">
              <WeatherSection
                peakName={peak.name}
                forecastUrl={peak.forecastUrl}
                context={{ type: "peak", slug: peak.name }}
                headingId="peak-weather"
              />
            </div>

            {/* Related programs */}
            <section id="peak-programs-section" className="scroll-mt-24" aria-labelledby="peak-programs">
              <SectionHead
                id="peak-programs"
                icon={Footprints}
                title="برنامه‌های این قله"
                aside={
                  <Link
                    href="/programs"
                    className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1"
                  >
                    همه برنامه‌ها
                    <ArrowLeft className="size-4" />
                  </Link>
                }
              />
              {programs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center">
                  <p className="text-smoke text-[15px]">
                    در حال حاضر برنامهٔ در حال ثبت‌نام یا به‌زودی برای این قله در تقویم نیست.
                  </p>
                  <Link
                    href="/programs"
                    className="inline-block mt-4 rounded-lg bg-forest hover:bg-forest-deep text-white h-11 leading-[2.75rem] px-6 font-bold text-sm transition-colors"
                  >
                    مشاهده برنامه‌های دیگر
                  </Link>
                </div>
              ) : (
                <div className={cn("grid gap-6", programs.length === 1 ? "grid-cols-1 max-w-md" : "sm:grid-cols-2")}>
                  {programs.map((p) => (
                    <ProgramCard key={p.id} program={p} />
                  ))}
                </div>
              )}
            </section>

            {/* Related trip reports */}
            {relatedReports.length > 0 ? (
              <section id="peak-reports-section" className="scroll-mt-24" aria-labelledby="peak-reports">
                <SectionHead
                  id="peak-reports"
                  icon={BookOpen}
                  title={`گزارش‌های صعود ${peak.name}`}
                  aside={
                    <Link
                      href="/reports"
                      className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1"
                    >
                      همه گزارش‌ها
                      <ArrowLeft className="size-4" />
                    </Link>
                  }
                />
                <div className={cn("grid gap-6", relatedReports.length === 1 ? "grid-cols-1 max-w-md" : "sm:grid-cols-2")}>
                  {relatedReports.map((r) => (
                    <ReportGridCard key={r.id} report={r} />
                  ))}
                </div>
              </section>
            ) : null}

            {/* Photos */}
            {photos.length > 0 && (
              <section id="peak-photos-section" className="scroll-mt-24" aria-labelledby="peak-photos">
                <SectionHead id="peak-photos" icon={Images} title="تصاویر این قله" />
                <GalleryEmbed
                  className="my-0"
                  gridClassName="grid-cols-2 md:grid-cols-4"
                  photos={photos.map((g) => ({
                    url: g.url,
                    title: g.title,
                    caption: g.caption || g.description || "",
                  }))}
                />
              </section>
            )}
          </div>

          {/* ── SIDEBAR ── */}
          <aside className="space-y-6 lg:sticky lg:top-24 self-start">
            <div className="rounded-2xl bg-forest text-white p-6 shadow-card">
              <h3 className="font-display text-2xl leading-snug">آمادهٔ صعود به {peak.name} هستید؟</h3>
              <p className="text-white/80 text-sm leading-7 mt-2.5">
                با ثبت‌نام در برنامه‌های گروه، سرپرست فنی، بیمه ورزشی و برنامه غذایی کامل، همراه شما خواهیم بود.
              </p>
              <Link
                href="/programs"
                className="mt-5 flex items-center justify-center gap-2 h-12 rounded-lg bg-sun hover:bg-sun-deep text-ink-on-sun font-bold transition-colors"
              >
                مشاهده برنامه‌های صعود
                <ArrowLeft className="size-4" />
              </Link>
            </div>

            <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
              <h3 className="font-bold text-forest-ink flex items-center gap-2">
                <Camera className="size-4.5 text-sun" aria-hidden="true" />
                شناسنامهٔ قله
              </h3>
              <dl className="mt-4 space-y-3 text-sm">
                {[
                  ["نام قله", peak.name],
                  ["جایگاه کشوری", peak.simorgh ? "قلهٔ طرح سیمرغ ایران" : "قلهٔ شاخص کشور"],
                  ["ارتفاع", `${faNumber(peak.height)} متر`],
                  ["رده کوهستان", peak.range],
                  ["استان", peak.province],
                  ["بهترین فصل", peak.bestSeason],
                  ["مسیرهای GPS", tracks.length > 0 ? `${toFa(tracks.length)} مسیر ثبت‌شده` : "در انتظار ثبت"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 pb-3 border-b border-line last:border-0 last:pb-0">
                    <dt className="text-smoke shrink-0">{k}</dt>
                    <dd className="font-bold text-ink text-left tabular-fa">{v}</dd>
                  </div>
                ))}
                {hasCoords ? (
                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <dt className="text-smoke shrink-0">مختصات</dt>
                    <dd className="text-left">
                      <a
                        href={`https://maps.google.com/?q=${peak.lat.toFixed(4)},${peak.lng.toFixed(4)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-bold text-sky-brand hover:underline tabular-nums"
                        dir="ltr"
                      >
                        {peak.lat.toFixed(3)}, {peak.lng.toFixed(3)}
                        <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <ShareBox
              title={`قله ${peak.name} (${faNumber(peak.height)} متر)`}
              text={`مشخصات، مسیرهای GPS و هواشناسی قله ${peak.name} در آلپ نوردان تهران`}
              label="اشتراک‌گذاری شناسنامه قله"
            />
          </aside>
        </div>

        {/* ── قله‌های هم‌جوار و هم‌رده ── */}
        {nearbyPeaks.length > 0 ? (
          <section id="peak-nearby-section" className="mt-14 pt-10 border-t border-line scroll-mt-24" aria-labelledby="peak-nearby">
            <SectionHead
              id="peak-nearby"
              icon={Mountain}
              title="قله‌های هم‌جوار و هم‌رده"
              aside={
                <Link
                  href="/peaks"
                  className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1"
                >
                  همه قله‌ها
                  <ArrowLeft className="size-4" />
                </Link>
              }
            />
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {nearbyPeaks.map((p, i) => (
                <PeakCard key={p.id} peak={p} index={i} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
