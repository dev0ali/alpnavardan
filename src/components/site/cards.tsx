"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { toast } from "sonner";
import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Heart, Scale, Flower2, Sun, Wind, Snowflake } from "lucide-react";
import { cn } from "@/lib/utils";
import { faNumber, faPrice, toFa, isoToJalali, seasonOfJalaliMonth, type FaSeasonTone } from "@/lib/fa";
import { useWishlist } from "@/lib/wishlist";
import { useCompare, MAX_COMPARE } from "@/lib/compare";
import { PEAK_FALLBACK_IMAGE } from "@/lib/images";
import { DifficultyBadge, StatusBadge, Stars } from "./ui-bits";
import type { Program, Peak, Article, Report } from "@/lib/types";

/* ── Wishlist heart toggle (over the image, bottom-left) ── */
export function WishlistButton({ slug, className }: { slug: string; className?: string }) {
  const { slugs, toggle } = useWishlist();
  const active = slugs.includes(slug);
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(slug);
      }}
      aria-label={active ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
      aria-pressed={active}
      className={cn(
        "absolute bottom-2.5 left-2.5 z-10 size-9 rounded-full grid place-items-center backdrop-blur transition-all",
        active
          ? "bg-bad text-white shadow-card-hover"
          : "bg-white/85 text-[#1a1a1a]/70 hover:bg-white hover:text-bad shadow-card", // fixed ink — plate stays white in dark mode
        className
      )}
    >
      <Heart className={cn("size-4.5", active && "fill-white")} />
    </button>
  );
}

/* ── مقایسه — compare toggle (over the image, bottom-right) ── */
export function CompareButton({ slug, className }: { slug: string; className?: string }) {
  const { slugs, toggle } = useCompare();
  const active = slugs.includes(slug);
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const result = toggle(slug);
        if (result === "full") {
          toast.info(`حداکثر ${toFa(MAX_COMPARE)} برنامه را هم‌زمان می‌توان مقایسه کرد.`);
        } else if (result === "added") {
          toast.success("به فهرست مقایسه افزوده شد.");
        }
      }}
      aria-label={active ? "حذف از مقایسه" : "افزودن به مقایسه"}
      aria-pressed={active}
      title={active ? "حذف از مقایسه" : "مقایسهٔ برنامه‌ها"}
      className={cn(
        "absolute bottom-2.5 right-2.5 z-10 size-9 rounded-full grid place-items-center backdrop-blur transition-all",
        active
          ? "bg-forest text-white shadow-card-hover"
          : "bg-white/85 text-[#1a1a1a]/70 hover:bg-white hover:text-[#1e3a63] shadow-card", // fixed ink — plate stays white in dark mode
        className
      )}
    >
      <Scale className="size-4.5" />
    </button>
  );
}

/* ── Season chip — Jalali-month tone (بهاره/تابستانه/پاییزه/زمستانه) ── */
const SEASON_FA: Record<FaSeasonTone, string> = {
  spring: "bg-ok-tint text-ok",
  summer: "bg-sun-tint text-sun-deep",
  autumn: "bg-warn-tint text-warn",
  winter: "bg-lake-tint text-lake",
};
const SEASON_ICON: Record<FaSeasonTone, React.ComponentType<{ className?: string }>> = {
  spring: Flower2,
  summer: Sun,
  autumn: Wind,
  winter: Snowflake,
};

/* ── Program card (LG grid / SM sidebar) — badge top-LEFT of image per spec ── */
export function ProgramCard({ program, size = "lg" }: { program: Program; size?: "lg" | "sm" }) {
  const sm = size === "sm";
  const jm = isoToJalali(program.startISO)?.jm;
  const season = jm ? seasonOfJalaliMonth(jm) : null;
  const SeasonIcon = season ? SEASON_ICON[season.tone] : null;
  return (
    <article
      className={cn(
        "group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1 flex flex-col h-full",
        sm && "flex-row"
      )}
    >
      <Link
        href={`/programs/${program.slug}`}
        className={cn("img-sweep relative overflow-hidden shrink-0", sm ? "w-36 h-28" : "aspect-[16/9] w-full")}
        aria-label={program.title}
      >
        <Image
          src={program.image}
          alt={program.title}
          fill
          sizes={sm ? "144px" : "(max-width:768px) 100vw, 380px"}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        />
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 items-start">
          <DifficultyBadge difficulty={program.difficulty} className="shadow-sm" />
        </div>
        <StatusBadge status={program.status} className="absolute top-2.5 right-2.5 shadow-sm" />
        {!sm && <WishlistButton slug={program.slug} />}
        {!sm && <CompareButton slug={program.slug} />}
      </Link>

      <div className={cn("flex flex-col flex-1", sm ? "p-3.5" : "p-5")}>
        <div className="flex items-center gap-1.5 text-xs text-smoke mb-2">
          <MapPin className="size-3.5" />
          {program.province} · {program.peakName}
        </div>
        <h3 className={cn("font-bold text-ink leading-7 group-hover:text-forest-ink transition-colors", sm ? "text-[15px] line-clamp-2" : "text-lg")}>
          <Link href={`/programs/${program.slug}`}>{program.title}</Link>
        </h3>

        {!sm && <p className="text-sm text-smoke leading-7 mt-2 line-clamp-2">{program.summary}</p>}

        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-smoke mt-3", sm && "hidden")}>
          {season && SeasonIcon && (
            <span
              className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold", SEASON_FA[season.tone])}
              title="فصل برگزاری برنامه"
            >
              <SeasonIcon className="size-3" />
              سفر {season.label}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 text-forest-ink" />
            {program.startDateLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-4 text-forest-ink" />
            {toFa(program.durationDays)} روز / {toFa(program.nights)} شب
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Mountain className="size-4 text-forest-ink" />
            {faNumber(program.maxAlt)} متر
          </span>
        </div>

        <div className={cn("flex items-center gap-1.5 mt-3", sm && "hidden")}>
          <Stars rating={program.rating} />
          <span className="text-xs text-smoke">
            {toFa(program.rating.toFixed(1))} ({toFa(program.reviewsCount)} دیدگاه)
          </span>
        </div>

        <div className={cn("mt-auto pt-4", sm && "pt-2")}>
          <div className={cn("flex items-baseline justify-between gap-2", sm && "flex-col items-start gap-0.5")}>
            <span className="text-forest-ink font-extrabold text-[15px]">{faPrice(program.priceMember)}</span>
            {!sm && <span className="text-xs text-smoke">مهمان: {faPrice(program.priceGuest)}</span>}
          </div>
          <span className="sr-only">هزینه برای اعضای گروه</span>
          <Link href={`/programs/${program.slug}`} className="block mt-3">
            <span
              className={cn(
                "flex items-center justify-center gap-2 w-full rounded-lg bg-sun hover:bg-sun-deep text-ink-on-sun font-bold transition-colors",
                sm ? "h-9 text-[13px]" : "h-11 text-[15px]"
              )}
            >
              جزئیات و ثبت‌نام
              <ArrowLeft className="size-4" />
            </span>
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ── Peak card — whole image + title link to the peak page ── */
export function PeakCard({ peak }: { peak: Peak }) {
  const href = `/peaks/${encodeURIComponent(peak.name)}`;
  return (
    <article className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1">
      <Link href={href} className="img-sweep relative block aspect-[4/3] overflow-hidden" aria-label={`صفحه قله ${peak.name}`}>
        <Image
          src={peak.image || PEAK_FALLBACK_IMAGE}
          alt={peak.name}
          fill
          sizes="(max-width:768px) 100vw, 300px"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        />
        <div className="absolute top-2.5 left-2.5">
          <DifficultyBadge difficulty={peak.difficulty} className="shadow-sm" />
        </div>
        <span
          className={cn(
            "absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-xs font-bold shadow-sm",
            peak.status === "برنامه فعال دارد" ? "bg-ok-tint text-ok" : "bg-white/85 text-[#6b6b66]" // fixed smoke — plate stays white in dark mode
          )}
        >
          {peak.status}
        </span>
      </Link>
      <div className="p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-bold text-ink group-hover:text-forest-ink transition-colors">
            <Link href={href}>{peak.name}</Link>
          </h3>
          <span className="shrink-0 inline-flex items-center gap-1 text-forest-ink font-extrabold text-[15px]" title="ارتفاع قله">
            <Mountain className="size-4" />
            {faNumber(peak.height)}
          </span>
        </div>
        <p className="text-[13px] text-smoke mt-1.5">
          {peak.range} · استان {peak.province}
        </p>
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-line">
          <span className="text-xs text-smoke">بهترین فصل: {peak.bestSeason}</span>
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-[13px] font-bold text-forest-ink hover:text-forest-ink-strong transition-colors"
          >
            جزئیات قله
            <ArrowLeft className="size-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ── Article card (MD grid + featured split with image on RIGHT) ── */
export function ArticleCard({ article, featured = false }: { article: Article; featured?: boolean }) {
  const meta = (
    <>
      <span className="font-medium text-ink">{article.author}</span>
      <span className="mx-1.5 opacity-40">|</span>
      <span>{article.publishedLabel}</span>
      <span className="mx-1.5 opacity-40">|</span>
      <span className="inline-flex items-center gap-1">
        <Clock3 className="size-3.5" />
        {toFa(article.readTime)} دقیقه مطالعه
      </span>
    </>
  );
  const categoryChip = (
    <span className="inline-flex items-center rounded-full bg-forest-tint text-forest-ink px-2.5 py-0.5 text-xs font-bold h-6">
      {article.category}
    </span>
  );

  if (featured) {
    return (
      <article className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col md:flex-row-reverse">
        <Link href={`/articles/${article.slug}`} className="img-sweep relative md:w-[46%] shrink-0 aspect-[16/10] md:aspect-auto overflow-hidden">
          {article.cover ? (
            <Image src={article.cover} alt={article.title} fill sizes="(max-width:768px) 100vw, 480px" className="object-cover transition-transform duration-500 group-hover:scale-[1.05]" />
          ) : (
            <span className="absolute inset-0 bg-sand" aria-hidden="true" />
          )}
        </Link>
        <div className="p-6 md:p-8 flex flex-col flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-3">
            {categoryChip}
            <span className="text-xs text-smoke">{article.level}</span>
          </div>
          <h3 className="text-xl md:text-2xl font-bold text-ink group-hover:text-forest-ink transition-colors leading-9">
            <Link href={`/articles/${article.slug}`}>{article.title}</Link>
          </h3>
          <p className="text-smoke text-[15px] leading-8 mt-3 line-clamp-3">{article.excerpt}</p>
          <div className="flex items-center gap-1 text-[13px] text-smoke mt-auto pt-5">{meta}</div>
        </div>
      </article>
    );
  }

  return (
    <article className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1 flex flex-col h-full">
      <Link href={`/articles/${article.slug}`} className="img-sweep relative aspect-[16/9] overflow-hidden">
        {article.cover ? (
          <Image src={article.cover} alt={article.title} fill sizes="(max-width:768px) 100vw, 380px" className="object-cover transition-transform duration-500 group-hover:scale-[1.06]" />
        ) : (
          <span className="absolute inset-0 bg-sand" aria-hidden="true" />
        )}
        <span className="absolute top-2.5 right-2.5">{categoryChip}</span>
      </Link>
      <div className="p-5 flex flex-col flex-1">
        <h3 className="text-[17px] font-bold text-ink leading-7 group-hover:text-forest-ink transition-colors line-clamp-2">
          <Link href={`/articles/${article.slug}`}>{article.title}</Link>
        </h3>
        <p className="text-smoke text-sm leading-7 mt-2 line-clamp-2">{article.excerpt}</p>
        <div className="flex items-center text-[13px] text-smoke mt-auto pt-4">{meta}</div>
      </div>
    </article>
  );
}

/* ── Trip report card (masonry) ── */
export function ReportCard({ report }: { report: Report }) {
  return (
    <article className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1">
      <Link href={`/reports/${report.slug}`} className="img-sweep relative block overflow-hidden" style={{ height: report.id.length % 2 === 0 ? 300 : 230 }}>
        {report.cover ? (
          <Image src={report.cover} alt={report.title} fill sizes="(max-width:768px) 100vw, 560px" className="object-cover transition-transform duration-500 group-hover:scale-[1.05]" />
        ) : (
          <span className="absolute inset-0 bg-sand" aria-hidden="true" />
        )}
        <span className="absolute top-2.5 right-2.5 rounded-full bg-white/92 backdrop-blur px-2.5 py-0.5 text-[11px] font-bold text-forest-ink shadow-sm">
          {report.type ?? "کوهنوردی"}
        </span>
        <DifficultyBadge difficulty={report.difficulty} className="absolute top-2.5 left-2.5 shadow-sm" />
      </Link>
      <div className="p-5">
        <h3 className="text-[17px] font-bold text-ink leading-7 group-hover:text-forest-ink transition-colors line-clamp-2">
          <Link href={`/reports/${report.slug}`}>{report.title}</Link>
        </h3>
        <p className="text-[13px] text-smoke mt-2.5 flex items-center flex-wrap gap-x-1.5">
          <span className="font-medium text-ink">{report.author}</span>
          <span className="opacity-40">·</span>
          {report.dateLabel}
          <span className="opacity-40">·</span>
          {report.durationLabel}
        </p>
        <Link
          href={`/reports/${report.slug}`}
          className="mt-3.5 inline-flex items-center gap-1 text-sm font-bold text-forest-ink hover:text-forest-ink-strong transition-colors group/l"
        >
          ادامه مطلب
          <ArrowLeft className="size-4 transition-transform group-hover/l:-translate-x-1" />
        </Link>
      </div>
    </article>
  );
}

/* ── Small horizontal program card for sidebars ── */
export function ProgramMiniCard({ program }: { program: Program }) {
  return (
    <Link
      href={`/programs/${program.slug}`}
      className="group flex gap-3 items-center bg-card rounded-xl border border-line p-2.5 hover:shadow-card hover:border-forest/30 transition-all"
    >
      <div className="relative w-20 h-16 rounded-lg overflow-hidden shrink-0">
        <Image src={program.image} alt={program.title} fill sizes="80px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="text-[13px] font-bold text-ink leading-6 line-clamp-2 group-hover:text-forest-ink transition-colors">{program.title}</h4>
        <span className="text-xs text-forest-ink font-bold mt-1 block">{faPrice(program.priceMember)}</span>
      </div>
    </Link>
  );
}
