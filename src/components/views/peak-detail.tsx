"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { navigate } from "@/hooks/use-hash-route";
import { Sun, CloudSun, CloudFog, Wind, Cloud, CloudRain, CloudSnow, CloudLightning, Droplets, Snowflake, Thermometer, Mountain, Layers, MapPin, CalendarCheck2, Compass, Camera, Images, ArrowLeft, Gauge, Route, Sunrise, Sunset, TriangleAlert, BadgeCheck, Map, Navigation } from "lucide-react";
import { Breadcrumb, DifficultyBadge, StatusBadge, EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { ProgramCard } from "@/components/site/cards";
import { ElevationChart } from "@/components/site/elevation-chart";
import { Lightbox } from "@/components/site/lightbox";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { cn } from "@/lib/utils";
import { faNumber, toFa } from "@/lib/fa";
import { useRecent } from "@/lib/recent";
import type { Peak, Program, GalleryPhoto } from "@/lib/types";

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
 * (مسیر ویژه به‌صورت پیش‌فرض) + TrackView ویکی‌لوک‌استایل + پیوند برنامهٔ مرتبط.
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
                ? "border-forest bg-forest text-white shadow-card"
                : "border-line bg-card text-ink hover:border-forest/40 hover:bg-forest-tint/50"
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-bold">
              {t.name}
              {t.featured && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[9px] font-bold",
                    selected.id === t.id ? "bg-white/20 text-white" : "bg-sun-tint text-sun-deep"
                  )}
                >
                  ویژه
                </span>
              )}
            </span>
            <span className={cn("block text-[11px] mt-0.5", selected.id === t.id ? "text-white/80" : "text-smoke")}>
              ≈ {faDecimal(t.distanceKm)} کیلومتر · بیشینه {faNumber(t.maxElevation)} متر
            </span>
          </button>
        ))}
      </div>

      <TrackView track={selected} />

      {selected.programSlug ? (
        <div className="mt-4">
          <Link
            href={`/programs/${selected.programSlug}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-4 h-10 text-white text-sm font-bold hover:bg-forest-deep transition-colors"
          >
            مشاهده برنامهٔ مرتبط
            <ArrowLeft className="size-4" />
          </Link>
        </div>
      ) : null}
    </section>
  );
}

const WICON: Record<string, React.ComponentType<{ className?: string }>> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  "cloud-fog": CloudFog,
  wind: Wind,
  cloud: Cloud,
  "cloud-rain": CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

interface WeatherItem {
  peak: string;
  condition: string;
  icon: string;
  tempFa: string;
  windFa: string;
  humidityFa: string;
  snowLineFa: string;
  sunrise?: string;
  sunset?: string;
  advisory?: { level: "good" | "caution" | "danger"; title: string; text: string };
  source?: "open-meteo" | "mock";
  daily?: { label: string; icon: string; tMaxFa: string; tMinFa: string }[];
}

/** Compact single-peak weather card (shares /api/weather with the peaks list). */
function PeakWeather({ name }: { name: string }) {
  const { data } = useQuery({
    queryKey: ["weather", name],
    queryFn: () =>
      fetch(`/api/weather?peaks=${encodeURIComponent(name)}`).then((r) => r.json() as Promise<{ items: WeatherItem[] }>),
  });
  const w = data?.items?.[0];
  if (!w) return null;
  const Icon = WICON[w.icon] ?? Sun;

  return (
    <section aria-label={`وضعیت هوا در قله ${name}`} className="rounded-2xl border border-line bg-gradient-to-l from-lake-tint via-white to-lake-tint/40 p-5">
      <h2 className="font-bold text-forest-ink flex items-center gap-2 mb-4">
        <Thermometer className="size-5 text-lake" />
        وضعیت هوا در این قله
      </h2>
      <div className="flex items-center gap-5 flex-wrap">
        <div className="flex items-center gap-4">
          <Icon className="size-12 text-sun" />
          <div>
            <div className="font-display text-4xl text-forest-ink leading-none">{w.tempFa}°</div>
            <div className="text-xs text-smoke mt-1">{w.condition}</div>
          </div>
        </div>
        <div className="flex-1 min-w-[220px] grid grid-cols-3 lg:grid-cols-5 gap-2 text-center">
          {[
            { icon: Wind, label: "باد", value: w.windFa },
            { icon: Droplets, label: "رطوبت", value: w.humidityFa },
            { icon: Snowflake, label: "خط برف", value: w.snowLineFa },
            { icon: Sunrise, label: "طلوع", value: w.sunrise ?? "—" },
            { icon: Sunset, label: "غروب", value: w.sunset ?? "—" },
          ].map(({ icon: I, label, value }) => (
            <div key={label} className="bg-card rounded-xl border border-line py-3 px-2">
              <I className="size-4.5 text-lake mx-auto" />
              <div className="text-[13px] font-bold text-ink mt-1">{value}</div>
              <div className="text-[11px] text-smoke">{label}</div>
            </div>
          ))}
        </div>
      </div>
      {w.daily && w.daily.length > 0 && (
        <div className="mt-4 pt-4 border-t border-line grid grid-cols-5 gap-2">
          {w.daily.map((d) => {
            const DIcon = WICON[d.icon] ?? Sun;
            return (
              <div key={d.label} className="text-center bg-card border border-line rounded-lg py-2" title={`${d.label}: بیشینه ${d.tMaxFa} · کمینه ${d.tMinFa}`}>
                <span className="block text-[10px] font-medium text-smoke leading-none">{d.label}</span>
                <DIcon className="size-4.5 mx-auto mt-1.5 text-lake" />
                <span className="block text-[11px] font-bold text-ink mt-1.5 leading-none" dir="ltr">
                  {d.tMaxFa} / {d.tMinFa}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {w.advisory && (
        <div
          className={cn(
            "mt-4 rounded-xl border p-3.5 flex items-start gap-3",
            w.advisory.level === "danger" && "border-bad/30 bg-bad/10",
            w.advisory.level === "caution" && "border-sun/40 bg-sun/10",
            w.advisory.level === "good" && "border-ok/30 bg-ok/10"
          )}
          role="status"
        >
          {w.advisory.level === "danger" ? (
            <TriangleAlert className="size-5 shrink-0 text-bad mt-0.5" />
          ) : w.advisory.level === "caution" ? (
            <CloudSun className="size-5 shrink-0 text-[#a8760c] mt-0.5" />
          ) : (
            <BadgeCheck className="size-5 shrink-0 text-ok mt-0.5" />
          )}
          <div>
            <div
              className={cn(
                "text-sm font-bold",
                w.advisory.level === "danger" && "text-bad",
                w.advisory.level === "caution" && "text-[#8a5f0a]",
                w.advisory.level === "good" && "text-ok"
              )}
            >
              {w.advisory.title}
            </div>
            <p className="text-[13px] text-ink/80 leading-6 mt-0.5">{w.advisory.text}</p>
          </div>
        </div>
      )}
      <p className="text-[11px] text-smoke mt-3 flex items-center gap-1.5">
        <Gauge className="size-3.5" />
        باد (کیلومتر/ساعت) · رطوبت (٪) · خط برف (متر) — {w.source === "open-meteo" ? "دادهٔ زندهٔ Open-Meteo" : "داده نمایشی روزانه"}
      </p>
    </section>
  );
}

/** Peak detail page — #/peaks/<encoded-name>. */
export function PeakDetailView({ slug }: { slug: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["peak", slug],
    queryFn: () => fetch(`/api/peaks/${slug}`).then((r) => (r.ok ? (r.json() as Promise<PeakBundle>) : Promise.reject(new Error("404")))),
  });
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
        <div className="h-[320px] -mt-16 lg:-mt-20 skeleton-fa" />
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
  const hasCoords = peak.lat !== 0 || peak.lng !== 0;
  const mapQuery = hasCoords ? `${peak.lat},${peak.lng}` : encodeURIComponent(`${peak.province} ${peak.name}`);

  const facts = [
    { icon: Mountain, label: "ارتفاع", value: `${faNumber(peak.height)} متر` },
    { icon: Layers, label: "رده کوهستان", value: peak.range },
    { icon: MapPin, label: "استان", value: peak.province },
    { icon: CalendarCheck2, label: "بهترین فصل صعود", value: peak.bestSeason },
  ];

  return (
    <div className="animate-in-fa">
      {/* ── HERO ── */}
      <section className="relative h-[320px] md:h-[400px] -mt-16 lg:-mt-20 overflow-hidden">
        <Image src={peak.image} alt={`قله ${peak.name}`} fill priority className="object-cover" sizes="100vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/45 to-ink/25" />
        <div className="relative h-full mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col justify-end pb-8">
          <Breadcrumb
            onDark
            items={[
              { label: "خانه", href: "/" },
              { label: "قله‌ها", href: "/peaks" },
              { label: peak.name },
            ]}
          />
          <div className="flex items-center gap-2 mt-4 flex-wrap">
            <DifficultyBadge difficulty={peak.difficulty} className="shadow-sm" />
            <StatusBadge status={peak.status} className="shadow-sm" />
          </div>
          <div className="flex items-end justify-between gap-4 flex-wrap mt-2">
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

            {/* Weather */}
            <PeakWeather name={peak.name} />

            {/* Map — real Google Maps embed */}
            <section>
              <h2 className="text-xl font-bold text-forest-ink mb-4">موقعیت روی نقشه</h2>
              <iframe
                src={`https://maps.google.com/maps?q=${mapQuery}&z=${hasCoords ? 11 : 9}&hl=fa&output=embed`}
                className="w-full h-[380px] rounded-2xl border border-line bg-sand"
                loading="lazy"
                title={hasCoords ? `موقعیت قله ${peak.name} روی نقشه گوگل` : `موقعیت تقریبی قله ${peak.name} روی نقشه گوگل`}
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={`https://www.google.com/maps?q=${mapQuery}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-4 h-10 text-white text-sm font-bold hover:bg-forest-deep transition-colors"
                >
                  <Map className="size-4" />
                  مشاهده در گوگل‌مپ
                </a>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${mapQuery}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-4 h-10 text-forest-ink text-sm font-bold hover:bg-forest-tint transition-colors"
                >
                  <Navigation className="size-4" />
                  مسیر یابی
                </a>
                {!hasCoords && <span className="text-[11px] text-smoke">مختصات دقیق این قله ثبت نشده — موقعیت تقریبی نمایش داده می‌شود.</span>}
              </div>
            </section>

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
                  <Link href="/gallery" className="text-sm font-medium text-forest-ink hover:text-forest-ink-strong transition-colors inline-flex items-center gap-1">
                    مشاهده در گالری
                    <ArrowLeft className="size-4" />
                  </Link>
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
              <Link href="/membership" className="mt-2.5 flex items-center justify-center gap-2 h-12 rounded-lg border border-white/40 text-white hover:bg-white/10 font-bold text-sm transition-colors">
                عضویت در گروه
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
                  ["درجه سختی", peak.difficulty],
                  ["بهترین فصل", peak.bestSeason],
                  ["وضعیت برنامه", peak.status],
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
