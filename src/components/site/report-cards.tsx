"use client";

/**
 * کارت‌های اختصاصی فهرست «گزارش سفرها» — الگوی سایت مرجع.
 *
 * سه لایه:
 *  1) نوار آمار (چهار کاشی) — روی لبهٔ پایین هیرو شناور است؛
 *  2) کارت ویژه (گزارش پین‌شده) — تمام‌عرض، تصویر در یک سو و پنل تیره در سوی دیگر؛
 *  3) شبکهٔ سه‌ستونهٔ کارت‌های فهرست — چیپ دسته/درجه روی کاور، لوکیشن، عنوان،
 *     چکیده و نوار متای فشرده (تاریخ | مدت | ارتفاع یا دسته).
 *
 * چرا کارت جدا و نه ReportCard عمومی؟ کارت عمومی برای بخش «آخرین گزارش‌های سفرها»
 * صفحهٔ اصلی می‌ماند؛ اینجا ریتم بصری با سایت مرجع هماهنگ شده است.
 */

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { BookmarkButton, CategoryMetaCell, tripCategoryMeta } from "@/components/site/cards";
import { UserAvatar } from "@/components/site/ui-bits";
import { ArrowLeft, CalendarDays, Clock3, Gauge, MapPin, Mountain, Pin, type LucideIcon } from "lucide-react";
import { isHardDifficulty, normalizeTripDifficulty, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { useTripCategories } from "@/lib/use-trip-categories";
import { cardThumbSrc } from "@/lib/media-preview";
import type { Report } from "@/lib/types";

/* ── متادیتای مشترک کارت‌های گزارش ─────────────────────────
   دسته، لوکیشن، ارتفاع و درجهٔ سختی — از یک‌جا محاسبه می‌شود تا کارت ویژه و
   کارت شبکه‌ای دقیقاً یک روایت داشته باشند. */
export function reportMeta(report: Report) {
  const type = (report.type ?? "").trim() || "کوهنوردی";
  /** لوکیشن کارت: استان · منطقه؛ گزارش‌های قدیمیِ بدون لوکیشن → نام برنامه/قلهٔ مرتبط */
  const location = [report.province, report.cityRegion].filter(Boolean).join(" · ") || report.programTitle;
  /** ارتفاع فقط برای گزارش‌های کوهنوردی (طبق دسته‌بندی) */
  const altitude = type === "کوهنوردی" ? (report.stats?.altitude ?? "").trim() : "";
  return {
    type,
    location,
    altitude,
    difficulty: normalizeTripDifficulty(report.difficulty),
    /** لیبل‌های پنل ممکن است با ارقام لاتین ذخیره شده باشند (دادهٔ قدیمی) —
        برای یکدستی بصری کارت‌ها، ارقام همیشه فارسی نمایش داده می‌شوند */
    dateLabel: toFa((report.dateLabel ?? "").trim()),
    durationLabel: toFa((report.durationLabel ?? "").trim()),
    excerpt: (report.excerpt ?? "").trim(),
  };
}

/* ── کاشی آمار ───────────────────────────────────────────────
   آیکون کرم/کهربایی داخل مربع آبی کمرنگ (خواستهٔ کاربر). */
export function ReportStatTile({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-4 bg-card p-5">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lake-tint text-lake ring-1 ring-inset ring-lake/20">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-black leading-8 text-forest-ink tabular-fa">{value}</span>
        <span className="block truncate text-xs text-smoke">{label}</span>
      </span>
    </div>
  );
}

/* ── کارت ویژه (گزارش پین‌شده) ────────────────────────────────
   تمام‌عرض؛ تصویر در یک سو و پنل سرمه‌ای ثابت در سوی دیگر (متن روی سطح
   تیره می‌نشیند تا همیشه خوانا بماند). */
export function ReportFeaturedCard({ report, pinned = false }: { report: Report; pinned?: boolean }) {
  const meta = reportMeta(report);
  return (
    <Link
      href={`/reports/${report.slug}`}
      className="group grid overflow-hidden rounded-3xl bg-forest-dark text-white shadow-card-hover md:grid-cols-2"
    >
      {/* ── تصویر ── */}
      <div className="relative min-h-[260px] overflow-hidden">
        {report.cover ? (
          <Image
            src={cardThumbSrc(report.cover)}
            alt={report.title}
            fill
            priority
            sizes="(max-width:768px) 100vw, 560px"
            className="object-cover transition duration-700 group-hover:scale-105"
          />
        ) : (
          <span className="absolute inset-0 bg-sand" aria-hidden="true" />
        )}
        {pinned ? (
          <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun">
            <Pin className="size-3.5" aria-hidden="true" />
            گزارش ویژه
          </span>
        ) : null}
      </div>

      {/* ── پنل متن ── */}
      <div className="flex flex-col justify-center gap-4 p-8 md:p-10">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/80">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MapPin className="size-4 shrink-0 text-sun" aria-hidden="true" />
            <span className="truncate">{meta.location}</span>
          </span>
          {meta.difficulty ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Mountain className="size-4 shrink-0 text-sun" aria-hidden="true" />
                {meta.difficulty}
              </span>
            </>
          ) : null}
        </div>

        <h2 className="text-balance-fa text-2xl font-black leading-[1.6] text-white md:text-3xl">
          {report.title}
        </h2>

        <p className="max-w-2xl text-sm leading-8 text-white/85 md:text-[15px]">{meta.excerpt}</p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/80">
          {meta.dateLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {meta.dateLabel}
            </span>
          ) : null}
          {meta.durationLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {meta.durationLabel}
            </span>
          ) : null}
          {meta.altitude ? (
            <span className="inline-flex items-center gap-1.5">
              <Mountain className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {meta.altitude}
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-sm text-white/75">
            <UserAvatar name={report.author} size={30} src={report.authorAvatar} className="ring-2 ring-white/25" />
            <span className="font-bold text-white">به قلم {report.author}</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-forest-deep">
            مطالعه گزارش
            <ArrowLeft className="size-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ── کارت شبکه‌ای فهرست ──────────────────────────────────────
   عین رفرنس trail-degree-adventure-cards (کارت گزارش):
   تصویر ۱۶:۹ روی باکس خاکستری + سایهٔ ملایم بالای عکس، چیپ شیشه‌ای دسته
   (دایرهٔ آیکون سبز + نام دسته) بالا-راست، نشان بوکمارک روی لبهٔ پایین عکس،
   لوکیشن، تیتر یک‌سطر، چکیدهٔ دو سطر، گرید مشخصات ۲×۲ (تاریخ، مدت،
   ارتفاع/دسته، درجه سختی) و ردیف پایانی «به قلم» + دکمهٔ مطالعه گزارش.
   درجهٔ سختی مثل کارت برنامه‌ها: متن هم‌رنگ بقیهٔ مشخصات، فقط آیکونِ
   دشوار/دشوار-فنی قرمز می‌شود. */
export function ReportGridCard({ report, pinned = false }: { report: Report; pinned?: boolean }) {
  const meta = reportMeta(report);
  const tripCategories = useTripCategories();
  const catMeta = tripCategoryMeta(meta.type, tripCategories);
  /* درجهٔ سختی سخت (دشوار/دشوار-فنی) → فقط آیکون قرمز در گرید مشخصات (مثل کارت برنامه‌ها) */
  const hardDiff = isHardDifficulty(meta.difficulty);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
      <div className="relative shrink-0">
        {/* ── تصویر ۱۶:۹ — لینک صفحهٔ گزارش؛ باکس خاکستری تا لحظهٔ لود ── */}
        <Link
          href={`/reports/${report.slug}`}
          aria-label={`مشاهده گزارش ${report.title}`}
          className="img-sweep relative block aspect-[16/9] w-full overflow-hidden bg-muted"
        >
          {report.cover ? (
            <Image
              src={cardThumbSrc(report.cover)}
              alt={report.title}
              fill
              sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 380px"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
            />
          ) : (
            <span className="absolute inset-0 bg-sand" aria-hidden="true" />
          )}
          {/* لایهٔ سایهٔ ملایم بالای عکس — پشت چیپ دسته (عین رفرنس) */}
          <span aria-hidden="true" className="image-top-shade pointer-events-none absolute inset-x-0 top-0 h-1/2" />
        </Link>
        {/* چیپ دسته بالا-راست — قرص شیشه‌ای تیره + دایرهٔ آیکون سبز (عین رفرنس):
            کوهنوردی → قله، طبیعت‌گردی → برگ، سایر → آیکون رجیستری دسته‌ها */}
        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          {pinned ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
              title="گزارش پین‌شده"
              aria-label="گزارش پین‌شده"
            >
              <Pin className="size-3.5" />
            </span>
          ) : null}
          <span className="status-chip status-report">
            <span className="status-icon">
              {catMeta.Icon ? (
                <catMeta.Icon className="relative size-3" strokeWidth={2.75} aria-hidden="true" />
              ) : (
                <Mountain className="relative size-3" strokeWidth={2.75} aria-hidden="true" />
              )}
            </span>
            {meta.type}
          </span>
        </div>
        {/* نشان بوکمارک — روی لبهٔ پایین عکس، فقط برای اعضای واردشده */}
        <BookmarkButton slug={report.slug} kind="report" />
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* لوکیشن — استان · منطقه */}
        <div className="mb-1.5 flex items-center gap-1.5 text-xs text-smoke">
          <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{meta.location}</span>
        </div>

        <h3 className="line-clamp-1 text-[15px] font-bold text-ink transition-colors group-hover:text-forest-ink">
          <Link href={`/reports/${report.slug}`}>{report.title}</Link>
        </h3>

        <p className="mt-1 line-clamp-2 text-xs leading-5 text-smoke">{meta.excerpt}</p>

        {/* مشخصات — گرید ۲×۲ با جداکنندهٔ افقی (عین رفرنس):
            تاریخ، مدت، ارتفاع/دسته و درجه سختی */}
        <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line py-2.5 text-xs text-smoke">
          <span className="inline-flex items-center gap-1.5 truncate">
            <CalendarDays className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{meta.dateLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock3 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{meta.durationLabel}</span>
          </span>
          <CategoryMetaCell
            name={meta.type}
            nature={catMeta.nature}
            Icon={catMeta.Icon}
            altitude={meta.altitude}
          />
          {/* درجه سختی — متن عادی هم‌رنگ بقیه؛ فقط آیکون دشوار/دشوار-فنی قرمز */}
          <span className="inline-flex items-center gap-1.5 truncate">
            <Gauge
              className={cn("size-3.5 shrink-0", hardDiff ? "text-bad" : "text-primary")}
              aria-hidden="true"
            />
            <span className="truncate">{meta.difficulty || "—"}</span>
          </span>
        </div>

        {/* ردیف پایانی — «به قلم» نویسنده + دکمهٔ مطالعه گزارش (عین رفرنس) */}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <UserAvatar
              name={report.author}
              size={32}
              src={report.authorAvatar ?? undefined}
              className="bg-forest-ink bg-none text-primary-foreground"
            />
            <div className="min-w-0">
              <span className="block text-[10px] text-smoke">به قلم</span>
              <span className="block truncate text-[13px] font-bold text-forest-ink">{report.author}</span>
            </div>
          </div>
          <Link
            href={`/reports/${report.slug}`}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 text-[13px] font-bold text-primary transition-all hover:bg-primary/10"
          >
            مطالعه گزارش
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
