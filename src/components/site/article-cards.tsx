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
import { ArrowLeft, BookOpen, Clock3, Sparkles, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { InitialsAvatar } from "@/components/site/ui-bits";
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
        src={article.cover}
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
              <Sparkles className="size-3.5" aria-hidden="true" />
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
              <InitialsAvatar name={article.author} size={30} src={article.authorAvatar} className="ring-2 ring-white/25" />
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
   چیپ دسته روی کاور + خلاصه + بای‌لاین نویسنده +
   نوار متا (زمان مطالعه) + برچسب‌ها. */

export function ArticleGridCard({ article }: { article: Article }) {
  const tags = (article.tags ?? []).slice(0, 2);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-forest/25 hover:shadow-card-hover">
      {/* لینک کاور — نام دسترس‌پذیر از alt تصویر (عنوان مقاله) می‌آید؛
          aria-label نمی‌گذاریم چون متنِ چیپ‌های داخل لینک باید در نام باشد. */}
      <Link
        href={`/articles/${article.slug}`}
        className="img-sweep relative block aspect-[16/10] overflow-hidden"
      >
        <ArticleCover article={article} sizes="(max-width:768px) 100vw, (max-width:1280px) 50vw, 380px" />
        {/* دکمهٔ «خواندن» — روی hover ظاهر می‌شود */}
        <span
          aria-hidden="true"
          className="absolute bottom-3 left-3 grid size-9 -translate-x-2 place-items-center rounded-full bg-white/90 text-forest-ink opacity-0 shadow-card transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
        >
          <ArrowLeft className="size-4" />
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-balance-fa text-[17px] font-bold leading-8 text-ink line-clamp-2 transition-colors group-hover:text-forest-ink">
          <Link
            href={`/articles/${article.slug}`}
            className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest"
          >
            {article.title}
          </Link>
        </h3>

        <p className="mt-2 text-[13px] leading-7 text-smoke line-clamp-2">{article.excerpt}</p>

        {tags.length ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span key={t} className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] text-ink/70">
                #{t}
              </span>
            ))}
          </div>
        ) : null}

        {/* بای‌لاین — نویسنده (با عکس پروفایل، اگر عضو سایت باشد) */}
        <div className="mt-auto flex items-center gap-2 pt-4 text-[12px] text-smoke">
          <InitialsAvatar name={article.author} size={24} src={article.authorAvatar} />
          <span className="font-bold text-ink/85">{article.author}</span>
        </div>

        {/* نوار متا — زمان مطالعه */}
        <div className="mt-2.5 flex items-center gap-4 border-t border-line pt-3 text-[12px] text-smoke">
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5 text-lake" aria-hidden="true" />
            {toFa(article.readTime)} دقیقه مطالعه
          </span>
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
