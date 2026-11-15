"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Heart, Flower2, Sun, Wind, Snowflake, Pin, Leaf, Star, Route, Map, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { iconFor } from "@/lib/category-icons";
import { peakUrlName } from "@/lib/slug";
import { isNatureCategory, tripCategoryIconName, useTripCategories } from "@/lib/use-trip-categories";
import type { ManagedCategory } from "@/lib/category-registry";
import { faNumber, faPrice, toFa, isoToJalali, seasonOfJalaliMonth, type FaSeasonTone } from "@/lib/fa";
import { useWishlist } from "@/lib/wishlist";
import { useSettings } from "@/lib/use-settings";
import { parseMenuSideButtons } from "@/lib/site-settings";
import { PEAK_FALLBACK_IMAGE } from "@/lib/images";
import { DifficultyBadge, StatusBadge, Stars } from "./ui-bits";
import type { Program, Peak, Article, Report } from "@/lib/types";

/* تصویر جایگزین برنامه‌های بدون کاور — از یک استخرِ تصاویر تمیز با هشِ اسلاگ،
   تا دو برنامهٔ بدون عکس کنار هم تکراری دیده نشوند (بدون تغییر دیتابیس). */
const PROGRAM_FALLBACK_POOL = [
  "/uploads/media/migrated/32cb136c6d3f.jpg",
  "/uploads/media/migrated/7f12aa9d1bb9.jpg",
  "/uploads/media/migrated/0e7ed3660f94.jpg",
  "/uploads/media/migrated/0455acb9443d.jpg",
  "/uploads/media/migrated/91fe28a2b724.jpg",
  "/uploads/media/migrated/e25821d2dfd4.jpg",
];
export function programFallbackImage(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return PROGRAM_FALLBACK_POOL[h % PROGRAM_FALLBACK_POOL.length];
}

/* ── Wishlist heart toggle (over the image, bottom-left) ──
      وقتی «آیکون علاقه‌مندی‌ها» از پنل خاموش شود، نشان قلب روی همهٔ کارت‌های سایت
      هم مخفی می‌شود (خواستهٔ کاربر) — کلید تنظیم: menuSideButtons.favorites */
export function WishlistButton({ slug, className }: { slug: string; className?: string }) {
  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست
  const settings = useSettings();
  const { slugs, toggle } = useWishlist();
  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;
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

/* ── سلّول «دسته/ارتفاع» متای کارت‌ها (برنامه + گزارش) — طبق درخواست:
      طبیعت‌گردی → آیکون برگ سبز + نام دسته؛
      کوهنوردی (با ارتفاع ثبت‌شده) → قله + ارتفاع مثل قبل (رفرنس کارت گزارش)؛
      سایر دسته‌ها → آیکون رجیستری + نام دسته، جای ارتفاع قله ── */
/** متادیتای دسته — آیکون از رجیستری مشترک؛ ساخت آیکون داخل تابع ماژول (خارج از رندر) */
function tripCategoryMeta(name: string, registry: ManagedCategory[]) {
  const iconName = tripCategoryIconName(name, registry);
  return { iconName, Icon: iconFor(iconName), nature: isNatureCategory(name, iconName) };
}

function CategoryMetaCell({
  name,
  nature,
  Icon,
  altitude,
}: {
  name: string;
  nature: boolean;
  Icon?: LucideIcon;
  altitude?: string;
}) {
  const altitudeText = (altitude ?? "").trim();

  if (nature) {
    return (
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <Leaf className="size-3.5 shrink-0 text-green-600 dark:text-green-400" aria-hidden="true" />
        <span className="truncate">{name}</span>
      </span>
    );
  }
  if (altitudeText && name === "کوهنوردی") {
    return (
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <Mountain className="size-3.5 text-lake shrink-0" aria-hidden="true" />
        <span className="truncate">{altitudeText}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      {Icon ? <Icon className="size-3.5 text-lake shrink-0" aria-hidden="true" /> : null}
      <span className="truncate">{name}</span>
    </span>
  );
}

/* ── Season icon — Jalali-month tone (بهاره/تابستانه/پاییزه/زمستانه) ── */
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
  const tripCategories = useTripCategories();
  const catName = (program.category ?? "").trim() || "کوهنوردی";
  const catMeta = tripCategoryMeta(catName, tripCategories);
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
          src={program.image || programFallbackImage(program.slug)}
          alt={program.title}
          fill
          sizes={sm ? "144px" : "(max-width:768px) 100vw, 380px"}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        />
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 items-start">
          <DifficultyBadge difficulty={program.difficulty} className="shadow-sm" />
        </div>
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {program.pinned ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
              title="برنامهٔ پین‌شده"
              aria-label="برنامهٔ پین‌شده"
            >
              <Pin className="size-3.5" />
            </span>
          ) : null}
          <StatusBadge status={program.status} className="shadow-sm" />
        </div>
        {!sm && <WishlistButton slug={program.slug} />}
      </Link>

      <div className={cn("flex flex-col flex-1", sm ? "p-3.5" : "p-5")}>
        <div className="flex items-center gap-1.5 text-xs text-smoke mb-1.5">
          <MapPin className="size-3 text-lake shrink-0" />
          <span className="truncate">{[program.province, program.cityRegion || program.peakName].filter(Boolean).join(" · ")}</span>
        </div>
        <h3
          className={cn(
            "font-bold text-ink leading-snug group-hover:text-forest-ink transition-colors",
            sm ? "text-[14px] line-clamp-2" : "text-[17px] line-clamp-2"
          )}
        >
          <Link href={`/programs/${program.slug}`}>{program.title}</Link>
        </h3>

        {!sm && <p className="text-[11px] md:text-xs text-smoke leading-6 mt-1 line-clamp-2">{program.summary}</p>}

        {/* مشخصات — گرید ۲×۲ با جداکنندهٔ افقی (رفرنس) */}
        <div className={cn("grid grid-cols-2 gap-y-2 gap-x-3 text-xs text-smoke py-3 my-3 border-y border-line", sm && "hidden")}>
          <span className="inline-flex items-center gap-1.5 truncate">
            <CalendarDays className="size-3.5 text-lake shrink-0" />
            <span className="truncate">{program.startDateLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock3 className="size-3.5 text-lake shrink-0" />
            <span className="truncate">
              {toFa(program.durationDays)} روز / {toFa(program.nights)} شب
            </span>
          </span>
          <CategoryMetaCell
            name={catName}
            nature={catMeta.nature}
            Icon={catMeta.Icon}
            altitude={program.maxAlt > 0 ? `${faNumber(program.maxAlt)} متر` : ""}
          />
          <span className="inline-flex items-center gap-1.5 truncate">
            {season && SeasonIcon ? <SeasonIcon className="size-3.5 text-lake shrink-0" /> : <Sun className="size-3.5 text-lake shrink-0" />}
            <span className="truncate">{season ? `سفر ${season.label}` : "کوهنوردی"}</span>
          </span>
        </div>

        <div className={cn("flex items-center gap-1.5 mb-2", sm && "hidden")}>
          <Stars rating={program.rating} />
          <span className="text-xs text-smoke">
            {toFa(program.rating.toFixed(1))} ({toFa(program.reviewsCount)} دیدگاه)
          </span>
        </div>

        <div className={cn("mt-auto pt-2", sm && "pt-1")}>
          <div className={cn("flex items-baseline justify-between gap-2 mb-2.5", sm && "flex-col items-start gap-0.5")}>
            <div>
              <span className="text-forest-ink font-extrabold text-[16px] block">
                {program.status === "لغو شده" || program.status === "به‌زودی" ? "—" : faPrice(program.priceMember)}
              </span>
              <small className="text-[10px] text-smoke block">هزینه برای اعضای گروه</small>
            </div>
            {!sm && (
              <span className="text-xs text-smoke self-start">
                مهمان: {program.status === "لغو شده" || program.status === "به‌زودی" ? "—" : faPrice(program.priceGuest)}
              </span>
            )}
          </div>
          <Link href={`/programs/${program.slug}`} className="block">
            <span
              className={cn(
                "flex items-center justify-center gap-2 w-full rounded-xl bg-primary hover:bg-forest text-white font-bold transition-all shadow-sm hover:shadow",
                sm ? "h-9 text-[12px]" : "h-10 text-[14px]"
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

/* ── کارت قله — الگوی مرجع «اطلس قله‌ها» (۳ کارت در هر ردیف):
      عکس ۴:۳، نام قله پایین-راست روی عکس، بج گرد ارتفاع پایین-چپ (کهربایی)،
      بج سیمرغی بالا-راست (سفید شیشه‌ای با ستارهٔ کهربایی)، سه ردیف متا و
      ردیف پایانی «شناسنامهٔ قله» با فلش دایره‌ای. ── */
export function PeakCard({ peak, index = 0 }: { peak: Peak; index?: number }) {
  const href = `/peaks/${encodeURIComponent(peakUrlName(peak.name))}`;
  const programs = peak.programsCount ?? 0;
  return (
    <article
      className="atlas-fade-up group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-atlas-soft transition duration-300 hover:-translate-y-1 hover:shadow-atlas-lift"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden" aria-label={`صفحه قله ${peak.name}`}>
        <Image
          src={peak.image || PEAK_FALLBACK_IMAGE}
          alt={peak.name}
          fill
          sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 380px"
          className="object-cover transition duration-700 group-hover:scale-110"
        />
        <span aria-hidden="true" className="atlas-card-fade pointer-events-none absolute inset-0" />

        {/* بج سیمرغی — سفید شیشه‌ای، بالا گوشهٔ راست */}
        {peak.simorgh ? (
          <span
            className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-card/90 px-3 py-1 text-xs font-bold text-forest-ink shadow-sm backdrop-blur"
            title="قله سیمرغی"
          >
            <Star className="size-3.5 text-sun-deep" aria-hidden="true" />
            سیمرغی
          </span>
        ) : null}

        {/* بج ارتفاع — پایین گوشهٔ چپ */}
        <span className="tabular-fa absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun shadow-sm">
          <Mountain className="size-3.5" aria-hidden="true" />
          {faNumber(peak.height)} متر
        </span>

        <h3 className="absolute bottom-4 right-5 max-w-[70%] text-2xl font-black leading-tight text-white drop-shadow-sm">
          {peak.name}
        </h3>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <ul className="space-y-3 text-sm text-smoke">
          <li className="flex items-center gap-2.5">
            <MapPin className="size-4 shrink-0 text-sky-brand" aria-hidden="true" />
            <span className="truncate">
              {peak.range} · استان {peak.province}
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <CalendarDays className="size-4 shrink-0 text-sky-brand" aria-hidden="true" />
            <span className="truncate">بهترین فصل: {peak.bestSeason}</span>
          </li>
          <li className={cn("flex items-center gap-2.5", programs === 0 && "text-slate-400")}>
            <Route className={cn("size-4 shrink-0", programs > 0 ? "text-sky-brand" : "text-slate-400")} aria-hidden="true" />
            <span>{programs > 0 ? `${faNumber(programs)} برنامهٔ صعود` : "برنامهٔ صعود ندارد"}</span>
          </li>
        </ul>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-sm font-bold text-forest-ink">
          <span className="inline-flex items-center gap-1.5">
            <Map className="size-4 text-sky-brand" aria-hidden="true" />
            شناسنامهٔ قله
          </span>
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-full bg-forest-tint text-forest-ink transition group-hover:bg-forest group-hover:text-white"
          >
            <ArrowLeft className="size-4" />
          </span>
        </div>
      </div>
    </article>
  );
}

/* ── Home peak card (رفرنس: design-dewdrop-dashboard) — کارت تمام‌عکس پرتره با
      گرادیان تیرهٔ پایین، پین استان، نام قله و بج کهربایی ارتفاع.
      فقط برای سکشن «قله‌های قابل صعود» صفحهٔ اصلی؛ صفحهٔ قله‌ها PeakCard قبلی را دارد ── */
export function HomePeakCard({ peak }: { peak: Peak }) {
  const href = `/peaks/${encodeURIComponent(peakUrlName(peak.name))}`;
  return (
    <article className="group relative aspect-[7/10] overflow-hidden rounded-2xl bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
      <Link href={href} className="absolute inset-0 block" aria-label={`صفحه قله ${peak.name}`}>
        <Image
          src={peak.image || PEAK_FALLBACK_IMAGE}
          alt={peak.name}
          fill
          sizes="(max-width:640px) 50vw, (max-width:1024px) 50vw, 280px"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        />
        <span
          className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
          aria-hidden="true"
        />
        <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 p-4">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-white/85">
            <MapPin className="size-3.5" aria-hidden="true" />
            {peak.province}
          </span>
          <h3 className="text-xl font-extrabold leading-7 text-white drop-shadow-sm">{peak.name}</h3>
          <span className="mt-0.5 inline-flex items-center rounded-full bg-sun px-2.5 py-1 text-[11px] font-extrabold text-ink-on-sun shadow-sm tabular-fa">
            {faNumber(peak.height)} متر
          </span>
        </span>
      </Link>
    </article>
  );
}

/* ── Article card (MD grid + featured split with image on RIGHT) ── */
export function ArticleCard({ article, featured = false, pinned = false }: { article: Article; featured?: boolean; pinned?: boolean }) {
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

  if (featured) {
    return (
      <article className="group relative bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col md:flex-row-reverse">
        {pinned ? (
          <span
            className="absolute top-2.5 right-2.5 z-10 grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
            title="مقالهٔ پین‌شده"
            aria-label="مقالهٔ پین‌شده"
          >
            <Pin className="size-3.5" />
          </span>
        ) : null}
        <Link href={`/articles/${article.slug}`} className="img-sweep relative md:w-[46%] shrink-0 aspect-[16/10] md:aspect-auto overflow-hidden">
          {article.cover ? (
            <Image src={article.cover} alt={article.title} fill sizes="(max-width:768px) 100vw, 480px" className="object-cover transition-transform duration-500 group-hover:scale-[1.05]" />
          ) : (
            <span className="absolute inset-0 bg-sand" aria-hidden="true" />
          )}
        </Link>
        <div className="p-6 md:p-8 flex flex-col flex-1 min-w-0">
          <h3 className="text-xl md:text-2xl font-bold text-ink group-hover:text-forest-ink transition-colors leading-9">
            <Link href={`/articles/${article.slug}`}>{article.title}</Link>
          </h3>
          <p className="text-smoke text-[15px] leading-8 mt-3 line-clamp-2">{article.excerpt}</p>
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
        {pinned ? (
          <span className="absolute top-2.5 right-2.5 grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
            title="مقالهٔ پین‌شده"
            aria-label="مقالهٔ پین‌شده"
          >
            <Pin className="size-3.5" />
          </span>
        ) : null}
      </Link>
      <div className="p-5 flex flex-col flex-1">
        <h3 className="text-[17px] font-bold text-ink leading-snug group-hover:text-forest-ink transition-colors line-clamp-2">
          <Link href={`/articles/${article.slug}`}>{article.title}</Link>
        </h3>
        <p className="text-smoke text-[11px] md:text-xs leading-6 mt-2 line-clamp-2">{article.excerpt}</p>
        <div className="flex items-center text-[13px] text-smoke mt-auto pt-4">{meta}</div>
      </div>
    </article>
  );
}

/* ── Trip report card — چیدمان طبق رفرنس کاربر:
      لوکیشن و عنوان، ستاره/دیدگاه زیر عنوان، و ردیف پایانی: متای فشرده
      (تاریخ | مدت | دسته/ارتفاع) با جداکنندهٔ عمودی + فلش دایره‌ای جزئیات ── */
export function ReportCard({ report, pinned = false }: { report: Report; pinned?: boolean }) {
  const tripCategories = useTripCategories();
  const catName = (report.type ?? "").trim() || "کوهنوردی";
  const catMeta = tripCategoryMeta(catName, tripCategories);
  // لوکیشن کارت: استان · منطقه؛ گزارش‌های قدیمیِ بدون لوکیشن → نام برنامه/قلهٔ مرتبط
  const location = [report.province, report.cityRegion].filter(Boolean).join(" · ") || report.programTitle;
  // ارتفاع فقط برای گزارش‌های کوهنوردی (طبق دسته‌بندی)
  const isMountaineering = (report.type ?? "کوهنوردی") === "کوهنوردی";
  const altitude = isMountaineering ? report.stats?.altitude?.trim() : "";
  return (
    <article className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-1 flex flex-col">
      <Link href={`/reports/${report.slug}`} className="img-sweep relative block overflow-hidden" style={{ height: report.id.length % 2 === 0 ? 300 : 230 }}>
        {report.cover ? (
          <Image src={report.cover} alt={report.title} fill sizes="(max-width:768px) 100vw, 560px" className="object-cover transition-transform duration-500 group-hover:scale-[1.05]" />
        ) : (
          <span className="absolute inset-0 bg-sand" aria-hidden="true" />
        )}
        <span className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {pinned ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
              title="گزارش پین‌شده"
              aria-label="گزارش پین‌شده"
            >
              <Pin className="size-3.5" />
            </span>
          ) : null}
          <span className="rounded-full bg-white/92 backdrop-blur px-2.5 py-0.5 text-[11px] font-bold text-forest-ink shadow-sm">
            {report.type ?? "کوهنوردی"}
          </span>
        </span>
        <DifficultyBadge difficulty={report.difficulty} className="absolute top-2.5 left-2.5 shadow-sm" />
      </Link>
      <div className="p-5 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 text-xs text-smoke mb-1.5">
          <MapPin className="size-3 text-lake shrink-0" />
          <span className="truncate">{location}</span>
        </div>
        <h3 className="text-[17px] font-bold text-ink leading-snug min-h-[46px] group-hover:text-forest-ink transition-colors line-clamp-2">
          <Link href={`/reports/${report.slug}`}>{report.title}</Link>
        </h3>
        {/* ستاره و دیدگاه — زیر عنوان (رفرنس) */}
        <div className="flex items-center gap-1.5 mt-1.5 mb-3">
          <Stars rating={report.rating ?? 0} />
          <span className="text-xs text-smoke whitespace-nowrap">
            {toFa((report.rating ?? 0).toFixed(1))} ({toFa(report.reviewsCount ?? 0)} دیدگاه)
          </span>
        </div>
        {/* ردیف پایانی — متای فشرده با جداکنندهٔ عمودی (رفرنس) + فلش جزئیات */}
        <div className="flex items-center justify-between gap-3 mt-auto border-t border-line pt-3">
          <div className="flex items-center gap-x-2.5 min-w-0 text-xs text-smoke">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <CalendarDays className="size-3.5 text-lake shrink-0" />
              <span className="truncate">{report.dateLabel}</span>
            </span>
            <span className="w-px h-3.5 bg-line shrink-0" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Clock3 className="size-3.5 text-lake shrink-0" />
              <span className="truncate">{report.durationLabel}</span>
            </span>
            <span className="w-px h-3.5 bg-line shrink-0" aria-hidden="true" />
            <CategoryMetaCell name={catName} nature={catMeta.nature} Icon={catMeta.Icon} altitude={altitude} />
          </div>
          <Link
            href={`/reports/${report.slug}`}
            aria-label={`مشاهده گزارش ${report.title}`}
            className="size-8 rounded-full bg-forest-tint text-forest-ink group-hover:bg-forest group-hover:text-white transition-colors grid place-items-center shrink-0"
          >
            <ArrowLeft className="size-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ── Small horizontal program card for sidebars ── */
export function ProgramMiniCard({ program }: { program: Program }) {
  return (
    <Link
      href={`/programs/${program.slug}`}
      className="group flex items-center gap-3 rounded-2xl border border-line p-2.5 transition-colors hover:bg-sand/60"
    >
      <div className="relative size-16 shrink-0 overflow-hidden rounded-xl">
        <Image src={program.image || programFallbackImage(program.slug)} alt={program.title} fill sizes="64px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-bold leading-6 text-ink line-clamp-2 transition-colors group-hover:text-forest-ink">{program.title}</h4>
        <span className="mt-1 block text-xs font-bold text-sky-brand">
          {faPrice(program.priceMember)}
        </span>
      </div>
    </Link>
  );
}
