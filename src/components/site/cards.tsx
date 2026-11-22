"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { CalendarDays, Clock3, Mountain, MapPin, ArrowLeft, Bookmark, BookMarked, Gauge, Pin, Leaf, Star, Route, Map, CheckCircle2, Clock, PenLine, Hourglass, Users, Radio, X, Check, type LucideIcon } from "lucide-react";
import { navigate } from "@/hooks/use-hash-route";
import { isProgramEnded } from "@/lib/status";
import { cn } from "@/lib/utils";
import { iconFor } from "@/lib/category-icons";
import { peakUrlName } from "@/lib/slug";
import { isNatureCategory, tripCategoryIconName, useTripCategories } from "@/lib/use-trip-categories";
import type { ManagedCategory } from "@/lib/category-registry";
import { faNumber, faPrice, toFa, difficultyColor, isHardDifficulty, faDateParts, faWeekdayDate } from "@/lib/fa";
import { useBookmarks, type BookmarkKind } from "@/lib/bookmarks";
import { useUi } from "@/lib/store";
import { useSettings } from "@/lib/use-settings";
import { parseMenuSideButtons } from "@/lib/site-settings";
import { PEAK_FALLBACK_IMAGE } from "@/lib/images";
import { cardThumbSrc } from "@/lib/media-preview";
import { DifficultyBadge } from "./ui-bits";
import type { Program, Peak } from "@/lib/types";

/* تصویر جایگزین برنامه‌های بدون کاور — از یک استخرِ تصاویر تمیز با هشِ اسلاگ،
   تا دو برنامهٔ بدون عکس کنار هم تکراری دیده نشوند (بدون تغییر دیتابیس). */
const PROGRAM_FALLBACK_POOL = [
  "/uploads/media/2026-11/damavand-sunrise.jpg",
  "/uploads/media/2026-11/alamkuh-wall.jpg",
  "/uploads/media/2026-11/sabalan-crater.jpg",
  "/uploads/media/2026-11/azadkuh-pyramid.jpg",
  "/uploads/media/2026-11/zagros-dena.jpg",
  "/uploads/media/2026-11/shirkuh-massif.jpg",
];
export function programFallbackImage(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return PROGRAM_FALLBACK_POOL[h % PROGRAM_FALLBACK_POOL.length];
}

/* ── دکمهٔ نشان (بوکمارک) روی لبهٔ پایین عکس کارت — عیناً از رفرنس
      bookmark-program-cards: نصف دایره روی عکس، نصف روی بدنهٔ کارت؛ دو لایه
      آیکون (خط ضخیم به رنگ کارت + آیکون پر با رنگ جاری) و هالهٔ icon-halo.
      اعضای واردشده: روشن/خاموش‌کردن نشان با ذخیره در دیتابیس per-member.
      مهمان‌ها هم آیکون را می‌بینند (خواستهٔ کاربر) اما کلیکشان به صفحهٔ
      علاقه‌مندی‌ها می‌رود؛ همان‌جا دعوت به ورود نمایش داده می‌شود.
      وقتی «آیکون علاقه‌مندی‌ها» از پنل خاموش شود، نشان روی کارت‌ها هم مخفی
      می‌شود — کلید تنظیم: menuSideButtons.favorites */
/* ── دکمهٔ نشان (بوکمارک) مشترک کارت‌های برنامه/گزارش/مقاله — عین رفرنس
      trail-degree-adventure-cards: دایرهٔ شیشه‌ای روی لبهٔ پایین عکس،
      لایهٔ پشتِ ضخیم به رنگ کارت (هاله) + آیکون پرِ رویی؛ فعال = قرمز برند. ── */
const BOOKMARK_NOUN: Record<BookmarkKind, string> = {
  program: "برنامه",
  report: "گزارش",
  article: "مقاله",
};

export function BookmarkButton({
  slug,
  kind = "program",
  className,
}: {
  slug: string;
  kind?: BookmarkKind;
  className?: string;
}) {
  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست
  const settings = useSettings();
  const slugs = useBookmarks((s) =>
    kind === "program" ? s.slugs : kind === "report" ? s.reportSlugs : s.articleSlugs,
  );
  const pending = useBookmarks((s) => s.pending);
  const toggle = useBookmarks((s) => s.toggle);
  const user = useUi((s) => s.user);
  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;
  const noun = BOOKMARK_NOUN[kind];
  const active = !!user && slugs.includes(slug);
  const busy = pending.includes(`${kind}:${slug}`);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        // مهمان — به صفحهٔ علاقه‌مندی‌ها هدایت می‌شود (آن‌جا نیاز به ورود دارد)
        if (!user) {
          navigate("/favorites");
          return;
        }
        void toggle(kind, slug);
      }}
      aria-label={user ? (active ? `برداشتن نشان ${noun}` : `نشان کردن ${noun}`) : `نشان کردن ${noun} (نیاز به ورود)`}
      aria-pressed={active}
      title={user ? undefined : `برای نشان کردن ${noun} وارد شوید`}
      disabled={busy}
      className={cn(
        "absolute bottom-0 left-2 z-10 grid size-11 translate-y-1/2 place-items-center rounded-full transition-transform duration-200 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 icon-halo",
        active ? "text-mark" : "text-smoke opacity-50 hover:opacity-90",
        busy && "cursor-wait",
        className
      )}
    >
      <span className="relative inline-grid size-8 place-items-center">
        {/* لایهٔ پشت — خط ضخیم به رنگ پس‌زمینهٔ کارت: هالهٔ سفید دور آیکون */}
        <Bookmark className="absolute inset-0 size-full text-card" strokeWidth={4} fill="none" aria-hidden="true" />
        {/* لایهٔ روی — آیکون پر با رنگ جاری (قرمز mark در حالت فعال) */}
        <Bookmark className="relative size-full" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
      </span>
    </button>
  );
}

/* ── سلّول «دسته/ارتفاع» متای کارت‌ها (برنامه + گزارش) — طبق درخواست:
      طبیعت‌گردی → آیکون برگ سبز + نام دسته؛
      کوهنوردی (با ارتفاع ثبت‌شده) → قله + ارتفاع مثل قبل (رفرنس کارت گزارش)؛
      سایر دسته‌ها → آیکون رجیستری + نام دسته، جای ارتفاع قله ── */
/** متادیتای دسته — آیکون از رجیستری مشترک؛ ساخت آیکون داخل تابع ماژول (خارج از رندر) */
export function tripCategoryMeta(name: string, registry: ManagedCategory[]) {
  const iconName = tripCategoryIconName(name, registry);
  return { iconName, Icon: iconFor(iconName), nature: isNatureCategory(name, iconName) };
}

export function CategoryMetaCell({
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

/* ── پیکربندی وضعیت‌های کارت برنامه — عیناً از رفرنس bookmark-program-cards ──
      caption: برچسب ریز بالای قیمت/وضعیت
      note: متن وضعیت جای قیمت · cta: متن و استایل دکمه (توپر/خط‌دار) */
const CARD_STATUS: Record<
  string,
  {
    caption?: string;
    note?: string;
    noteClass?: string;
    cta: { label: string; primary: boolean };
  }
> = {
  "در حال ثبت‌نام": {
    cta: { label: "جزئیات و ثبت‌نام", primary: true },
  },
  "به‌زودی": {
    caption: "وضعیت",
    cta: { label: "جزئیات و اطلاع‌رسانی", primary: false },
  },
  "تکمیل ظرفیت": {
    cta: { label: "جزئیات و ثبت‌نام", primary: true },
  },
  "در حال اجرا": {
    caption: "وضعیت",
    note: "برنامه در حال برگزاری است",
    noteClass: "text-info",
    cta: { label: "جزئیات برنامه", primary: false },
  },
  "لغو شده": {
    caption: "وضعیت",
    note: "این برنامه لغو شد",
    noteClass: "text-mark",
    cta: { label: "جزئیات برنامه", primary: false },
  },
  "پایان یافته": {
    caption: "وضعیت",
    note: "با موفقیت برگزار شد",
    noteClass: "text-smoke",
    cta: { label: "جزئیات برنامه", primary: false },
  },
};

const CARD_STATUS_FALLBACK = {
  caption: "وضعیت",
  cta: { label: "جزئیات برنامه", primary: false },
};

/* ── چیپ وضعیت روی عکس (بالا-راست) — الگوبرداری عیناً از رفرنس
      trail-degree-adventure-cards: قرص شیشه‌ای تیره + دایرهٔ آیکون رنگی؛
      پینگ موج‌دار فقط برای وضعیت‌های زنده (ثبت‌نام/اجرا).
      tone = کلاس رنگ، Icon = آیکون داخل دایره، ping = انیمیشن موج */
const STATUS_CHIP: Record<string, { tone: string; Icon: LucideIcon; ping?: boolean }> = {
  "در حال ثبت‌نام": { tone: "status-ok", Icon: PenLine, ping: true },
  "به‌زودی": { tone: "status-soon", Icon: Hourglass },
  "تکمیل ظرفیت": { tone: "status-full", Icon: Users },
  "در حال اجرا": { tone: "status-live", Icon: Radio, ping: true },
  "لغو شده": { tone: "status-bad", Icon: X },
  "پایان یافته": { tone: "status-done", Icon: Check },
};
const STATUS_CHIP_FALLBACK = { tone: "status-soon", Icon: Hourglass };

/** نشان وضعیت برنامه — همسان روی کارت‌ها و هیروی صفحهٔ جزئیات برنامه */
export function ProgramStatusChip({ status, className }: { status: string; className?: string }) {
  const chip = STATUS_CHIP[status] ?? STATUS_CHIP_FALLBACK;
  return (
    <span className={cn("status-chip", chip.tone, className)}>
      <span className="status-icon">
        {chip.ping ? <span className="status-ping" aria-hidden="true" /> : null}
        <chip.Icon className="relative size-3" strokeWidth={2.75} aria-hidden="true" />
      </span>
      {status}
    </span>
  );
}

/* ── Program card — مطابق رفرنس bookmark-program-cards.lovable.app.
      تصویر ۱۶:۹ روی باکس خاکستری (placeholder تا لود)، چیپ وضعیت شیشه‌ای
      بالا-راست (الگوی trail-degree-adventure-cards)، نشان بوکمارک روی لبهٔ پایین عکس (فقط عضو)،
      تیتر یک‌سطر، خلاصهٔ دو سطر (با رزرو جای سطر دوم)، گرید مشخصات ۲×۲ با
      جداکننده، و ردیف پایانی قیمت/وضعیت + دکمهٔ CTA وضعیتی. ── */
export function ProgramCard({ program }: { program: Program }) {
  /* درجهٔ سختی سخت (دشوار/دشوار-فنی) → آیکون قرمز در گرید مشخصات (خواستهٔ کاربر) */
  const hardDiff = isHardDifficulty(program.difficulty);
  const tripCategories = useTripCategories();
  const catName = (program.category ?? "").trim() || "کوهنوردی";
  const catMeta = tripCategoryMeta(catName, tripCategories);
  const cfg = CARD_STATUS[program.status] ?? CARD_STATUS_FALLBACK;
  /* قیمت فقط در وضعیت‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» نمایش داده می‌شود؛
     سایر وضعیت‌ها جای قیمت را متن وضعیت می‌گیرد (رفرنس کارت‌ها) */
  const showPrice = program.status === "در حال ثبت‌نام" || program.status === "تکمیل ظرفیت";
  /* برنامه‌های لغوشده/پایان‌یافته: عکس بی‌رنگ و کم‌جان مثل رفرنس */
  const faded = program.status === "لغو شده" || program.status === "پایان یافته";
  /* تاریخ سطر مشخصات — همیشه «روز ماه سال» تاریخ شروع برنامه (مثل «۲۲ آذر ۱۴۰۵»).
     ستون لیبلِ قدیمی دیتابیس ناهم‌فرمت است (بعضی ردیف‌ها «۱۸ دی» بدون سالند)؛
     مبنا تاریخ ISO است: faDateParts(startISO).yearLabel.
     «به‌زودی» و «لغو شد» مثل نمونهٔ رفرنس می‌مانند. */
  const dateCell =
    program.status === "به‌زودی"
      ? "به‌زودی"
      : program.status === "لغو شده"
        ? "لغو شد"
        : (faDateParts(program.startISO)?.yearLabel ?? program.startDateLabel);
  return (
    <article
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover"
    >
      <div className="relative shrink-0">
        {/* عکس → لینک صفحهٔ جزئیات برنامه (خواستهٔ کاربر). باکس خاکستری
            هم‌اندازهٔ عکس تا لحظهٔ لود تصویر دیده می‌شود (عین رفرنس) */}
        <Link
          href={`/programs/${program.slug}`}
          aria-label={`مشاهده جزئیات برنامه ${program.title}`}
          className="img-sweep relative block aspect-[16/9] w-full overflow-hidden bg-muted"
        >
          <Image
            src={cardThumbSrc(program.image || programFallbackImage(program.slug))}
            alt={program.title}
            fill
            sizes="(max-width:768px) 100vw, 380px"
            className={cn(
              "object-cover transition-transform duration-500 group-hover:scale-[1.06]",
              faded && "grayscale-[60%] opacity-90"
            )}
          />
          {/* لایهٔ سایهٔ ملایم بالای عکس — پشت چیپ وضعیت؛ عین رفرنس
              trail-degree-adventure-cards (۴۵٪→۱۵٪ روی نصف ارتفاع، کم‌سایه) */}
          <span
            aria-hidden="true"
            className="image-top-shade pointer-events-none absolute inset-x-0 top-0 h-1/2"
          />
        </Link>
        {/* چیپ وضعیت بالا-راست — الگوبرداری عیناً از رفرنس
            trail-degree-adventure-cards: قرص شیشه‌ای تیره با دایرهٔ
            آیکون رنگی (+ پینگ برای وضعیت‌های زنده)؛ پینِ برنامهٔ سنجاق‌شده
            کنار چیپ می‌ماند */}
        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          {program.pinned ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
              title="برنامهٔ پین‌شده"
              aria-label="برنامهٔ پین‌شده"
            >
              <Pin className="size-3.5" />
            </span>
          ) : null}
          <ProgramStatusChip status={program.status} />
        </div>
        {/* نشان بوکمارک — روی لبهٔ پایین عکس، فقط برای اعضای واردشده */}
        <BookmarkButton slug={program.slug} />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs text-smoke">
          <MapPin className="size-3.5 text-primary shrink-0" />
          <span className="truncate">{[program.province, program.cityRegion || program.peakName].filter(Boolean).join(" · ")}</span>
        </div>
        {/* تیتر — یک سطر، کوچک‌تر از قبل؛ بیشترش با … (خواستهٔ ۱ و ۷) */}
        <h3 className="line-clamp-1 text-[15px] font-bold text-ink transition-colors group-hover:text-forest-ink">
          <Link href={`/programs/${program.slug}`}>{program.title}</Link>
        </h3>
        {/* خلاصه — حداکثر ۲ سطر؛ سطر خالی جای خودش را نگه می‌دارد تا کارت‌ها هم‌قد بمانند (خواستهٔ ۷) */}
        <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-xs leading-5 text-smoke">{program.summary}</p>

        {/* مشخصات — گرید ۲×۲ با جداکنندهٔ افقی (رفرنس) */}
        <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line py-2.5 text-xs text-smoke">
          <span className="inline-flex items-center gap-1.5 truncate">
            <CalendarDays className="size-3.5 text-primary shrink-0" />
            <span className="truncate">{dateCell}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock3 className="size-3.5 text-primary shrink-0" />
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
          {/* درجه سختی — به‌جای سلول فصل (خواستهٔ کاربر): آیکون گیج + متن درجه؛
              دشوار و دشوار-فنی → آیکون قرمز، در غیر این صورت آبیِ همرنگ بقیهٔ آیکون‌ها */}
          <span className="inline-flex items-center gap-1.5 truncate">
            <Gauge className={cn("size-3.5 shrink-0", hardDiff ? "text-bad" : "text-primary")} aria-hidden="true" />
            <span className="truncate">{program.difficulty || "متوسط"}</span>
          </span>
        </div>

        {/* ردیف پایانی — قیمت/وضعیت + دکمهٔ CTA وضعیتی (خواسته‌های ۵ و ۶) */}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
          <div className="min-w-0">
            <span className="block text-[10px] text-smoke">
              {cfg.caption ?? (showPrice ? "هزینه هر نفر" : "هزینه")}
            </span>
            {cfg.note ? (
              <span className={cn("block truncate text-[13px] font-bold", cfg.noteClass)}>{cfg.note}</span>
            ) : showPrice ? (
              program.isFree || !program.price ? (
                <span className="block truncate text-[15px] font-extrabold text-forest-ink">رایگان</span>
              ) : (
                <span className="block truncate text-[15px] font-extrabold text-forest-ink">
                  {faNumber(program.price)}{" "}
                  <span className="text-[11px] font-medium text-smoke">تومان</span>
                </span>
              )
            ) : (
              <span className="block text-[13px] font-bold text-smoke">به‌زودی اعلام می‌شود</span>
            )}
          </div>
          <Link
            href={`/programs/${program.slug}`}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-[13px] font-bold transition-all",
              cfg.cta.primary
                ? "bg-primary text-primary-foreground shadow-sm hover:opacity-90"
                : "border border-primary/30 bg-primary/5 text-primary hover:bg-primary/10"
            )}
          >
            {cfg.cta.label}
            <ArrowLeft className="size-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ── کارت قله — الگوی مرجع «اطلس قله‌ها» (۳ کارت در هر ردیف):
      عکس ۱۶:۹، چیپ «سیمرغی» شیشه‌ای بالا-راست (دایرهٔ کهربایی + ستاره — عین
      رفرنس)، ردیف پایین عکس: نام قله درشت سفید (راست) روبروی چیپ ارتفاع سبز
      (چپ)، سه ردیف متا و ردیف پایانی «شناسنامهٔ قله» + دکمهٔ «مشاهده قله». ── */
export function PeakCard({ peak, index = 0 }: { peak: Peak; index?: number }) {
  const href = `/peaks/${encodeURIComponent(peakUrlName(peak.name))}`;
  const programs = peak.programsCount ?? 0;
  return (
    <article
      className="atlas-fade-up group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <Link href={href} className="relative block aspect-[16/9] shrink-0 overflow-hidden" aria-label={`صفحه قله ${peak.name}`}>
        <Image
          src={cardThumbSrc(peak.image || PEAK_FALLBACK_IMAGE)}
          alt={peak.name}
          fill
          sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 380px"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
        />
        <span aria-hidden="true" className="image-top-shade pointer-events-none absolute inset-x-0 top-0 h-1/2" />
        <span aria-hidden="true" className="image-bottom-shade pointer-events-none absolute inset-x-0 bottom-0 h-2/3" />

        {/* چیپ سیمرغی — قرص شیشه‌ای تیره با دایرهٔ کهربایی و ستاره (عین رفرنس) */}
        {peak.simorgh ? (
          <span className="status-chip status-simorgh absolute right-3 top-3" title="قله سیمرغی">
            <span className="status-icon">
              <Star className="size-3" fill="currentColor" strokeWidth={2.5} aria-hidden="true" />
            </span>
            سیمرغی
          </span>
        ) : null}

        {/* ردیف پایین عکس — نام قله (راست) روبروی چیپ ارتفاع (چپ) */}
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3">
          <h3 className="peak-name truncate text-3xl font-black">{peak.name}</h3>
          <span className="status-chip status-report shrink-0 tabular-fa">
            <span className="status-icon">
              <Mountain className="size-3" aria-hidden="true" />
            </span>
            {faNumber(peak.height)} متر
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="grid gap-y-2 pb-2.5 text-xs text-smoke">
          <span className="inline-flex items-center gap-1.5 truncate">
            <MapPin className="size-3.5 shrink-0 text-sky-brand" aria-hidden="true" />
            {peak.range} · استان {peak.province}
          </span>
          <span className="inline-flex items-center gap-1.5 truncate">
            <CalendarDays className="size-3.5 shrink-0 text-sky-brand" aria-hidden="true" />
            بهترین فصل: {peak.bestSeason}
          </span>
          <span className={cn("inline-flex items-center gap-1.5 truncate", programs === 0 && "text-slate-400")}>
            <Route className={cn("size-3.5 shrink-0", programs > 0 ? "text-sky-brand" : "text-slate-400")} aria-hidden="true" />
            {programs > 0 ? `${faNumber(programs)} برنامهٔ صعود` : "برنامهٔ صعود ندارد"}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-forest-ink">
            <BookMarked className="size-4 text-sky-brand" aria-hidden="true" />
            شناسنامهٔ قله
          </span>
          <Link
            href={href}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-sky-brand/30 bg-sky-brand/5 px-4 text-[13px] font-bold text-sky-brand transition-all hover:bg-sky-brand/10"
          >
            مشاهده قله
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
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
          src={cardThumbSrc(peak.image || PEAK_FALLBACK_IMAGE)}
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
          {/* نام قله (راست) روبروی چیپ ارتفاع (چپ) — همان چیپ سبز کارت‌های قله‌ها */}
          <span className="flex w-full items-end justify-between gap-2">
            <h3 className="text-xl font-extrabold leading-7 text-white drop-shadow-sm">{peak.name}</h3>
            <span className="status-chip status-report shrink-0 tabular-fa">
              <span className="status-icon">
                <Mountain className="size-3" aria-hidden="true" />
              </span>
              {faNumber(peak.height)} متر
            </span>
          </span>
        </span>
      </Link>
    </article>
  );
}

/* ── کارت افقی برنامه (کامپوننت مشترک) — همان آیتمِ «اعزام‌های ماه» زیر تقویم:
      نوار رنگی سختی در ابتدای کارت، عکس کنار (باریک در موبایل)، بج تاریخ شمسی
      + چیپ وضعیت با نقطهٔ رنگی (یا نشان «اتمام»)، تیتر دوسطری و ردیف مشخصات
      (دشواری، استان، روزها) با قیمت فقط برای ثبت‌نام/تکمیل ظرفیت.
      تقویم سفرها و «برنامه‌های پیشنهادی» علاقه‌مندی‌ها هر دو از همین استفاده
      می‌کنند تا شکل آیتم‌ها یکسان بماند (خواستهٔ کاربر). ── */

/** وضعیت برنامه → رنگ نقطهٔ چیپ وضعیت (متن چیپ خنثی می‌ماند تا کنتراست کافی باشد). */
const ROW_STATUS_DOT: Record<string, string> = {
  "در حال ثبت‌نام": "bg-ok",
  "تکمیل ظرفیت": "bg-bad",
  "در حال اجرا": "bg-lake",
  "پایان یافته": "bg-smoke",
  "لغو شده": "bg-bad",
};

export function ProgramRowCard({ program: p }: { program: Program }) {
  const past = faDateParts(p.startISO)?.past ?? false;
  const ended = past || isProgramEnded(p) || p.status === "پایان یافته";
  const color = difficultyColor(p.difficulty);
  // برنامه‌های «به‌زودی» ممکن است هنوز تاریخ نداشته باشند — بج تاریخ خالی نماند
  const weekday = faWeekdayDate(p.startISO) || "تاریخ اعلام نشده";
  return (
    <Link
      href={`/programs/${p.slug}`}
      className={cn(
        "group relative flex overflow-hidden rounded-xl border border-line bg-card transition-all duration-200 hover:border-forest/35 hover:shadow-card",
        past && "opacity-70",
      )}
    >
      {/* نوار رنگی سختی در ابتدای کارت */}
      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 z-10 w-[3px]", color.dot)} />

      <div className="relative w-[76px] shrink-0 self-stretch overflow-hidden sm:w-32">
        <Image
          src={cardThumbSrc(p.image || programFallbackImage(p.slug))}
          alt={p.title}
          fill
          className={cn(
            "object-cover transition-transform duration-500 group-hover:scale-105",
            ended && "grayscale",
          )}
          sizes="(min-width: 640px) 128px, 76px"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-l from-transparent to-black/15" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3 sm:p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-forest-tint px-1.5 py-0.5 text-[10.5px] font-bold text-forest-ink">
            <CalendarDays className="size-3 shrink-0" aria-hidden="true" />
            {weekday}
          </span>
          {ended ? (
            <span className="inline-flex items-center gap-0.5 rounded-full border border-line bg-ink/[0.06] px-1.5 py-0.5 text-[9.5px] font-bold text-smoke">
              <CheckCircle2 className="size-2.5 shrink-0" aria-hidden="true" />
              اتمام
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-1.5 py-0.5 text-[9.5px] font-bold text-ink/70">
              <span className={cn("size-1.5 rounded-full", ROW_STATUS_DOT[p.status] ?? "bg-smoke")} />
              {p.status}
            </span>
          )}
        </div>

        <h3 className="line-clamp-2 text-[13.5px] font-bold leading-snug transition-colors group-hover:text-forest-ink sm:text-[14.5px]">
          {p.title}
        </h3>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <DifficultyBadge difficulty={p.difficulty} className="h-5 px-2 text-[10px]" />
          <span className="inline-flex items-center gap-1 text-[10.5px] text-smoke">
            <MapPin className="size-3 shrink-0" aria-hidden="true" />
            {p.province}
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] text-smoke">
            <Clock className="size-3 shrink-0" aria-hidden="true" />
            {toFa(p.durationDays)} روز
          </span>
          {(p.status === "در حال ثبت‌نام" || p.status === "تکمیل ظرفیت") ? (
            <span className="ms-auto whitespace-nowrap text-[13px] font-extrabold tabular-fa text-forest-ink">
              {p.isFree ? "رایگان" : faPrice(p.price)}
            </span>
          ) : null}
        </div>
      </div>
    </Link>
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
        <Image src={cardThumbSrc(program.image || programFallbackImage(program.slug))} alt={program.title} fill sizes="64px" className="object-cover transition-transform duration-500 group-hover:scale-110" />
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-bold leading-6 text-ink line-clamp-2 transition-colors group-hover:text-forest-ink">{program.title}</h4>
        <span className="mt-1 block text-xs font-bold text-sky-brand">
          {program.status === "در حال ثبت‌نام" || program.status === "تکمیل ظرفیت"
            ? program.isFree
              ? "رایگان"
              : faPrice(program.price)
            : program.status}
        </span>
      </div>
    </Link>
  );
}
