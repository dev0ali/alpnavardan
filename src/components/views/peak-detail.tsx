"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, peakUrlName } from "@/lib/slug";
import { Mountain, Layers, MapPin, CalendarCheck2, Compass, Camera, Images, ArrowLeft, Route } from "lucide-react";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { WeatherSection } from "@/components/site/weather-panel";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { ProgramCard } from "@/components/site/cards";
import { ElevationChart } from "@/components/site/elevation-chart";
import { Lightbox } from "@/components/site/lightbox";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { cn } from "@/lib/utils";
import { faNumber, toFa } from "@/lib/fa";
import { useRecent } from "@/lib/recent";
import type { Peak, Program, GalleryPhoto } from "@/lib/types";
import { usePageTitle } from "@/lib/use-page-title";

interface PeakPhoto extends GalleryPhoto {
  caption?: string;
  description?: string;
}

interface PeakBundle {
  peak: Peak;
  programs: Program[];
  photos: PeakPhoto[];
}

/** آیتم /api/tracks?peak= — TrackData + اتصال به برنامهٔ مرتبط */
type PeakTrackItem = TrackData & { programSlug: string; featured: boolean };

/** «۹٫۲» — ارقام فارسی با ممیز فارسی (همسان با faDecimal داخل track-view) */
function faDecimal(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

/**
 * بخش «مسیرهای GPS ثبت‌شدهٔ این قله» (6-b) — چندمسیره: انتخابگر چیپی مسیر
 * (مسیر ویژه به‌صورت پیش‌فرض) + TrackView ویکی‌لوک‌استایل.
 */
function PeakTracksSection({ name, tracks }: { name: string; tracks: PeakTrackItem[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = tracks.find((t) => t.id === selectedId) ?? tracks.find((t) => t.featured) ?? tracks[0] ?? null;

  if (!selected) return null;

  return (
    <section aria-label={`مسیرهای GPS قله ${name}`}>
      <h2 className="text-xl font-bold text-forest-ink flex items-center gap-2">
        <Route className="size-5 text-sun" />
        مسیرهای GPS قله {name}
      </h2>
      <p className="text-sm text-smoke mt-1.5 mb-4">
        مسیرهای GPS ثبت‌شدهٔ این قله — مسیر موردنظر را برای نقشه و پروفایل ارتفاع انتخاب کنید.
      </p>

      {/* انتخابگر مسیر — یک چیپ برای هر مسیر ثبت‌شده */}
      <div className="flex flex-wrap gap-2 mb-5" role="tablist" aria-label="انتخاب مسیر GPS">
        {tracks.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={selected.id === t.id}
            onClick={() => setSelectedId(t.id)}
            className={cn(
              "rounded-xl border px-4 py-2.5 text-right transition-colors",
              selected.id === t.id
                ? "border-sky-brand bg-sky-brand text-white shadow-card"
                : "border-line bg-card text-ink hover:border-forest/40 hover:bg-forest-tint/50"
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-bold">{t.name}</span>
            <span className={cn("block text-[11px] mt-0.5", selected.id === t.id ? "text-white/80" : "text-smoke")}>
              ≈ {faDecimal(t.distanceKm)} کیلومتر · بیشینه {faNumber(t.maxElevation)} متر
            </span>
          </button>
        ))}
      </div>

      <TrackView track={selected} />
    </section>
  );
}

/** Peak detail page — #/peaks/<encoded-name>. */
export function PeakDetailView({ slug }: { slug: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["peak", slug],
    queryFn: () => fetch(`/api/peaks/${slug}`).then((r) => (r.ok ? (r.json() as Promise<PeakBundle>) : Promise.reject(new Error("404")))),
  });
  // Page title — the peak name; the slug until data arrives
  usePageTitle(data?.peak?.name || slug);
  const recordRecent = useRecent((s) => s.record);

  // لایت‌باکس گالری قله (6-b)
  const [lbIndex, setLbIndex] = useState<number | null>(null);

  // مسیرهای GPS ثبت‌شدهٔ این قله — چندمسیره (6-b)
  const peakName = data?.peak?.name ?? "";
  const { data: tracksData, isLoading: tracksLoading } = useQuery({
    queryKey: ["peak-tracks", peakName],
    queryFn: () =>
      fetch(`/api/tracks?peak=${encodeURIComponent(peakName)}`).then((r) => r.json() as Promise<{ items: PeakTrackItem[] }>),
    enabled: peakName !== "",
  });
  const tracks = tracksData?.items ?? [];

  // نشانی قدیمی/غیراستاندارد قله (فاصله‌دار یا نام تغییرکرده) → جایگزینی بی‌صدا
  // با فرم استاندارد خط‌تیره‌ای از نام زندهٔ قله
  useEffect(() => {
    if (data?.peak && peakUrlName(decodePathSegment(slug)) !== peakUrlName(data.peak.name)) {
      navigate(`/peaks/${encodeURIComponent(peakUrlName(data.peak.name))}`, { replace: true });
    }
  }, [data, slug]);

  // Remember this peak in the visitor's «بازدیدهای اخیر» trail.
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

  const { peak, programs, photos } = data;

  const facts = [
    { icon: Mountain, label: "ارتفاع", value: `${faNumber(peak.height)} متر` },
    { icon: Layers, label: "رده کوهستان", value: peak.range },
    { icon: MapPin, label: "استان", value: peak.province },
    { icon: CalendarCheck2, label: "بهترین فصل صعود", value: peak.bestSeason },
  ];

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "قله‌ها", href: "/peaks" }, { label: peak.name }]} />
      {/* ── HERO ── */}
      <section className="relative h-[264px] overflow-hidden">
        <Image src={peak.image} alt={`قله ${peak.name}`} fill priority className="object-cover" sizes="100vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/45 to-ink/25" />
        <div className="relative h-full mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col justify-end pb-8">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <h1 className="font-display text-white text-[40px] md:text-[56px] leading-tight">{peak.name}</h1>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 backdrop-blur border border-white/25 px-4 py-2 text-white font-bold" dir="ltr">
              <Mountain className="size-5 text-sun" />
              <span dir="rtl">{faNumber(peak.height)} متر</span>
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── MAIN COLUMN ── */}
          <div className="lg:col-span-2 space-y-8">
            {/* Facts */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="bg-card rounded-xl border border-line p-4 shadow-card">
                  <Icon className="size-5 text-forest-ink" />
                  <div className="text-xs text-smoke mt-2.5">{label}</div>
                  <div className="font-bold text-[15px] text-ink mt-0.5">{value}</div>
                </div>
              ))}
            </div>

            {/* About */}
            <section className="bg-card rounded-2xl border border-line p-6 md:p-8 shadow-card">
              <h2 className="text-xl font-bold text-forest-ink flex items-center gap-2">
                <Compass className="size-5 text-sun" />
                درباره قله {peak.name}
              </h2>
              <p className="text-[15px] leading-8 text-ink mt-4">{peak.description}</p>
              <p className="text-sm leading-7 text-smoke mt-4 pt-4 border-t border-line">
                این قله در رده <b className="text-ink">{peak.range}</b> و در استان <b className="text-ink">{peak.province}</b> قرار دارد و
                بهترین زمان صعود آن <b className="text-ink">{peak.bestSeason}</b> است. تاکنون{" "}
                <b className="text-forest-ink">{toFa(peak.programsCount)} برنامه</b> گروه برای این قله برگزار یا در دست اجرا بوده است.
              </p>
            </section>

            {/* مسیرهای GPS — چندمسیره (6-b)؛ در نبود مسیر GPS، پروفایل قدیمی مسیر حفظ می‌شود */}
            {tracksLoading ? (
              <div className="rounded-2xl border border-line bg-card p-6 shadow-card" aria-hidden="true">
                <div className="skeleton-fa h-6 w-56 rounded-lg" />
                <div className="skeleton-fa mt-4 h-64 w-full rounded-xl" />
              </div>
            ) : tracks.length > 0 ? (
              <PeakTracksSection name={peak.name} tracks={tracks} />
            ) : peak.route && peak.route.length >= 2 ? (
              <section>
                <h2 className="text-xl font-bold text-forest-ink flex items-center gap-2 mb-4">
                  <Route className="size-5 text-sun" />
                  پروفایل مسیر صعود
                </h2>
                <ElevationChart
                  variant="route"
                  itinerary={peak.route.map((w, i) => ({ day: i + 1, title: w.title, desc: "", alt: w.alt }))}
                />
              </section>
            ) : null}

            {/* آب و هوا — پنل واحد دوتبه (عمومی + دقیقِ اعضا) */}
            <WeatherSection
              peakName={peak.name}
              forecastUrl={peak.forecastUrl}
              context={{ type: "peak", slug: peak.name }}
              headingId="peak-weather"
            />

            {/* Related programs */}
            <section>
              <div className="flex items-end justify-between gap-4 mb-5">
                <h2 className="text-xl font-bold text-forest-ink">برنامه‌های این قله</h2>
                <Link href="/programs" className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1">
                  همه برنامه‌ها
                  <ArrowLeft className="size-4" />
                </Link>
              </div>
              {programs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center">
                  <p className="text-smoke text-[15px]">فعلاً برنامه‌ای برای این قله در تقویم نیست.</p>
                  <Link href="/programs" className="inline-block mt-4 rounded-lg bg-forest hover:bg-forest-deep text-white h-11 leading-[2.75rem] px-6 font-bold text-sm transition-colors">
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

            {/* Photos — گالری واقعی با لایت‌باکس (6-b) */}
            {photos.length > 0 && (
              <section>
                <div className="flex items-end justify-between gap-4 mb-5">
                  <h2 className="text-xl font-bold text-forest-ink flex items-center gap-2">
                    <Images className="size-5 text-sun" />
                    تصاویر این قله
                  </h2>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {photos.map((g, i) => (
                    <button
                      key={g.id}
                      onClick={() => setLbIndex(i)}
                      className="group relative rounded-xl overflow-hidden aspect-[4/3]"
                      aria-label={`نمایش تصویر ${g.title}`}
                    >
                      <Image src={g.url} alt={g.title} fill sizes="(max-width:768px) 50vw, 220px" className="object-cover transition-transform duration-500 group-hover:scale-[1.07]" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                      <span className="absolute bottom-2 right-2.5 left-2.5 text-right text-white opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="block text-xs font-bold line-clamp-1">{g.title}</span>
                        {(g.caption || g.description) && (
                          <span className="block text-[11px] text-white/85 mt-0.5 line-clamp-2">{g.caption || g.description}</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
                <Lightbox photos={photos} index={lbIndex} onClose={() => setLbIndex(null)} onIndexChange={setLbIndex} />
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
              <Link href="/programs" className="mt-5 flex items-center justify-center gap-2 h-12 rounded-lg bg-sun hover:bg-sun-deep text-ink-on-sun font-bold transition-colors">
                مشاهده برنامه‌های صعود
                <ArrowLeft className="size-4" />
              </Link>
            </div>

            <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
              <h3 className="font-bold text-forest-ink flex items-center gap-2">
                <Camera className="size-4.5 text-sun" />
                شناسنامهٔ قله
              </h3>
              <dl className="mt-4 space-y-3 text-sm">
                {[
                  ["نام قله", peak.name],
                  ["ارتفاع", `${faNumber(peak.height)} متر`],
                  ["رده کوهستان", peak.range],
                  ["استان", peak.province],
                  ["بهترین فصل", peak.bestSeason],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 pb-3 border-b border-line last:border-0 last:pb-0">
                    <dt className="text-smoke shrink-0">{k}</dt>
                    <dd className="font-bold text-ink text-left">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
