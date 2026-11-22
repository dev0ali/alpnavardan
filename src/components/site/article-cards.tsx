"use client";

/**
 * کارت‌های اختصاصی فهرست «مقالات آموزشی».
 *
 * چرا کارت جدا و نه ArticleCard عمومی؟ چون ریتم بصری صفحهٔ مقالات باید سه
 * لایه داشته باشد: یک «لنگر» سینمایی (مقالهٔ ویژه)، بعد شبکهٔ یکنواخت
 * مقاله‌های عادی، و در پایان باند کشف (پربازدید/جدید/موضوعات).
 * کارت عمومی برای «مقالات مرتبط» در صفحهٔ جزئیات می‌ماند.
 *
 * هر دو کارت از ArticleCover استفاده می‌کنند تا مقالهٔ بدون تصویر به‌جای
 * «مربع سفیدِ شکسته»، پس‌زمینهٔ گرادیانی برند با نقشه‌راه کوهستان داشته باشد.
 *
 * راهنمای بصری: الگوی «Editorial Grid / Magazine» — سلسله‌مراتب تیپوگرافی
 * قوی، بای‌لاین (نویسنده با عکس پروفایل)، تصاویر بزرگ و بازهٔ سفید متعادل.
 */

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { BookmarkButton } from "@/components/site/cards";
import { ArrowLeft, BookOpen, Clock, Clock3, PenLine, Pin, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { UserAvatar } from "@/components/site/ui-bits";
import { cardThumbSrc } from "@/lib/media-preview";
import type { Article } from "@/lib/types";

/* ── کاور مقاله ─────────────────────────────────────────────
   تصویر واقعی در صورت وجود؛ وگرنه گرادیان برند + سایه‌ریس کوهستان. */

export function ArticleCover({
  article,
  priority = false,
  sizes = "(max-width:768px) 100vw, 560px",
  className,
}: {
  article: Article;
  priority?: boolean;
  sizes?: string;
  className?: string;
}) {
  if (article.cover) {
    return (
      <Image
        src={cardThumbSrc(article.cover)}
        alt={article.title}
        fill
        priority={priority}
        sizes={sizes}
        className={cn(
          "object-cover transition-transform duration-700 ease-out group-hover:scale-[1.07]",
          className
        )}
      />
    );
  }
  return (
    <span className="absolute inset-0" aria-hidden="true">
      <span
        className="absolute inset-0"
        style={{ background: "linear-gradient(135deg, var(--color-forest) 0%, #0369a1 58%, var(--color-lake) 100%)" }}
      />
      <svg
        viewBox="0 0 400 120"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-1/2 w-full text-white/10"
      >
        <path d="M0,120 L70,52 L120,88 L190,28 L250,84 L310,44 L400,96 L400,120 Z" fill="currentColor" />
      </svg>
      <BookOpen className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 text-white/25" strokeWidth={1.25} />
    </span>
  );
}

/* ── کارت ویژه (لنگر صفحه) ───────────────────────────────────
   مقالهٔ پین‌شدهٔ سایت؛ ترکیب «عکس + پنل رنگی» تا هم عکس دیده شود و هم
   متن روی یک سطح تیرهٔ ثابت (نه روی عکس) خوانا بماند. */

export function ArticleFeaturedCard({ article, pinned = false }: { article: Article; pinned?: boolean }) {
  return (
    <article className="group relative overflow-hidden rounded-3xl border border-line bg-card shadow-card transition-shadow duration-300 hover:shadow-card-hover">
      <div className="grid md:grid-cols-[46%_1fr]">
        {/* ── تصویر (سمت شروع خط در RTL) ── */}
        <div className="relative aspect-[16/11] overflow-hidden md:aspect-auto md:min-h-[400px]">
          <ArticleCover article={article} priority sizes="(max-width:768px) 100vw, 560px" />
          {/* لایهٔ تیره‌کننده — متن روی پنل رنگی است، فقط تصویر را آرام می‌کند */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent md:bg-gradient-to-l md:from-black/25 md:to-transparent" />

          {pinned ? (
            <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-[11px] font-black text-ink-on-sun shadow-sm">
              <Pin className="size-3.5" aria-hidden="true" />
              مقالهٔ ویژه
            </span>
          ) : null}
        </div>

        {/* ── پنل متن — سطح تیرهٔ ثابت برند ── */}
        <div
          className="relative flex flex-col justify-center gap-4 p-6 text-white md:p-9"
          style={{
            background:
              "linear-gradient(140deg, var(--color-forest-dark) 0%, var(--color-forest-deep) 45%, var(--color-forest) 100%)",
          }}
        >
          {/* نقشه‌راه تزئینی گوشه */}
          <svg
            viewBox="0 0 400 120"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full text-white/[0.06]"
          >
            <path d="M0,120 L70,52 L120,88 L190,28 L250,84 L310,44 L400,96 L400,120 Z" fill="currentColor" />
          </svg>

          <div className="relative flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-bold text-white backdrop-blur-sm">
              <Clock3 className="size-3.5" aria-hidden="true" />
              {toFa(article.readTime)} دقیقه مطالعه
            </span>
          </div>

          <h2 className="relative text-balance-fa text-[22px] font-black leading-[1.6] text-white md:text-[30px]">
            <Link
              href={`/articles/${article.slug}`}
              className="rounded-md transition-colors hover:text-sun focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
            >
              {article.title}
            </Link>
          </h2>

          <p className="relative max-w-2xl text-[13px] leading-8 text-white/85 line-clamp-3 md:text-[15px]">
            {article.excerpt}
          </p>

          <div className="relative mt-1 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-white/85">
            <span className="inline-flex items-center gap-2">
              <UserAvatar name={article.author} size={30} src={article.authorAvatar} className="ring-2 ring-white/25" />
              <span className="font-bold text-white">{article.author}</span>
            </span>
            <Link
              href={`/articles/${article.slug}`}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 font-bold text-forest-ink transition-colors hover:bg-sun hover:text-ink-on-sun focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
            >
              مطالعهٔ مقاله
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/* ── کارت شبکه‌ای استاندارد ───────────────────────────────
   عین رفرنس trail-degree-adventure-cards (کارت مقاله):
   تصویر ۱۶:۹ + سایهٔ ملایم بالا، چیپ شیشه‌ای دسته (دایرهٔ کهربایی +
   کتاب باز) بالا-راست، نشان بوکمارک روی لبهٔ پایین عکس، دو برچسب موضوعی،
   تیتر یک‌سطر، چکیدهٔ دو سطر، گرید متای ۲ ستونه (نویسنده، زمان مطالعه)
   و ردیف پایانی آواتار نویسنده + دکمهٔ مطالعه مقاله. */

export function ArticleGridCard({ article, pinned = false }: { article: Article; pinned?: boolean }) {
  const tags = (article.tags ?? []).filter(Boolean).slice(0, 2);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
      <div className="relative shrink-0">
        {/* ── کاور ۱۶:۹ — لینک صفحهٔ مقاله؛ باکس خاکستری تا لحظهٔ لود ── */}
        <Link
          href={`/articles/${article.slug}`}
          aria-label={`مطالعه مقاله ${article.title}`}
          className="img-sweep relative block aspect-[16/9] w-full overflow-hidden bg-muted"
        >
          <ArticleCover article={article} sizes="(max-width:768px) 100vw, (max-width:1024px) 50vw, 380px" />
          {/* لایهٔ سایهٔ ملایم بالای عکس — پشت چیپ دسته (عین رفرنس) */}
          <span aria-hidden="true" className="image-top-shade pointer-events-none absolute inset-x-0 top-0 h-1/2" />
        </Link>
        {/* چیپ دسته بالا-راست — قرص شیشه‌ای تیره + دایرهٔ آیکون کهربایی (عین رفرنس)؛
            پینِ مقالهٔ سنجاق‌شده کنار چیپ می‌ماند */}
        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          {pinned ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-sun text-ink-on-sun shadow-sm"
              title="مقالهٔ پین‌شده"
              aria-label="مقالهٔ پین‌شده"
            >
              <Pin className="size-3.5" />
            </span>
          ) : null}
          <span className="status-chip status-article">
            <span className="status-icon">
              <BookOpen className="relative size-3" strokeWidth={2.75} aria-hidden="true" />
            </span>
            {article.kind?.trim() || "مقاله"}
          </span>
        </div>
        {/* نشان بوکمارک — روی لبهٔ پایین عکس، فقط برای اعضای واردشده */}
        <BookmarkButton slug={article.slug} kind="article" />
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* برچسب‌های موضوعی — حداکثر دو چیپ (عین رفرنس) */}
        {tags.length ? (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {tags.map((t) => (
              <span key={t} className="rounded-full bg-primary/5 px-2 py-0.5 text-[11px] font-medium text-primary">
                #{t}
              </span>
            ))}
          </div>
        ) : null}

        <h3 className="line-clamp-1 text-[15px] font-bold text-ink transition-colors group-hover:text-forest-ink">
          <Link
            href={`/articles/${article.slug}`}
            className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest"
          >
            {article.title}
          </Link>
        </h3>

        <p className="mt-1 line-clamp-2 text-xs leading-5 text-smoke">{article.excerpt}</p>

        {/* متا — گرید ۲ ستونه با جداکنندهٔ افقی (عین رفرنس): نویسنده، زمان مطالعه */}
        <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line py-2.5 text-xs text-smoke">
          <span className="inline-flex items-center gap-1.5 truncate">
            <PenLine className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{article.author}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{toFa(article.readTime)} دقیقه مطالعه</span>
          </span>
        </div>

        {/* ردیف پایانی — آواتار + «نویسنده» + دکمهٔ مطالعه مقاله (عین رفرنس) */}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <UserAvatar
              name={article.author}
              size={32}
              src={article.authorAvatar ?? undefined}
              className="bg-forest-ink bg-none text-primary-foreground"
            />
            <div className="min-w-0">
              <span className="block text-[10px] text-smoke">نویسنده</span>
              <span className="block truncate text-[13px] font-bold text-forest-ink">{article.author}</span>
            </div>
          </div>
          <Link
            href={`/articles/${article.slug}`}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 text-[13px] font-bold text-primary transition-all hover:bg-primary/10"
          >
            مطالعه مقاله
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/* ── ردیف فشردهٔ باند کشف (پربازدیدترین / جدیدترین) ────────── */

export function ArticleMiniRow({
  article,
  rank,
  meta,
  rankClass,
}: {
  article: Article;
  /** رتبه (۱، ۲، ۳…) — اگر داده نشود، شماره نشان داده نمی‌شود */
  rank?: number;
  /** متن فراداده (اختیاری) */
  meta?: React.ReactNode;
  /** رنگ نشان رتبه */
  rankClass?: string;
}) {
  return (
    <Link
      href={`/articles/${article.slug}`}
      className="group flex cursor-pointer items-start gap-3 rounded-xl p-1.5 transition-colors hover:bg-sand/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
    >
      {rank !== undefined ? (
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg text-[12px] font-black tabular-fa",
            rankClass ?? "bg-sand text-ink/60"
          )}
          aria-hidden="true"
        >
          {toFa(rank)}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <h4 className="line-clamp-2 text-[13px] font-medium leading-6 text-ink transition-colors group-hover:text-forest-ink">
          {article.title}
        </h4>
        {meta ? <span className="mt-1 flex items-center gap-1 text-[11px] text-smoke">{meta}</span> : null}
      </div>
    </Link>
  );
}

/* ── کاشی آمار صفحه ────────────────────────────────────────
   نوار آمار زیر داشبورد جست‌وجو — عدد بزرگ + برچسب + آیکون. */

export function ArticleStatTile({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[17px] font-black leading-6 text-forest-ink tabular-fa">{value}</span>
        <span className="block truncate text-[11px] text-smoke">{label}</span>
      </span>
    </div>
  );
}
