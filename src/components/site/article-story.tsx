"use client";

/**
 * اجزای صفحهٔ جزئیات مقاله («داستان» / story page).
 *
 * چرا فایل جدا از article-cards.tsx؟ کارت‌های فهرست، ریتم «کارت روی کارت»
 * دارند؛ صفحهٔ خواندن باید ریتم «کاغذ» داشته باشد: یک برگهٔ سفیدِ خوانا،
 * بای‌لاینِ نویسنده، ستون کناریِ چسبان و نوار پرشِ چسبان. این اجزا فقط
 * در صفحهٔ جزئیات به‌کار می‌روند.
 *
 * راهنمای بصری: الگوی «Editorial Grid / Magazine» — تایپوگرافی ادیتوریال،
 * بای‌لاین، تصویر بزرگ و بازهٔ سفید متعادل.
 */

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import {
  ArrowRight,
  Clock3,
  ListTree,
  MessageCircle,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { FeedbackBox } from "@/components/site/feedback-box";
import { AuthorCard } from "@/components/site/author-card";
import type { Article } from "@/lib/types";

/* ── هیرو ادیتوریال ──────────────────────────────────────────
   عکس تمام‌عرض با دو لایهٔ گرادیان (یکی برای خوانایی متن، یکی برای عمق).
   متن روی سطح تیرهٔ ثابت می‌نشیند تا روی هر عکسی خوانا بماند. */

export function ArticleHero({
  article,
  commentCount,
}: {
  article: Article;
  commentCount: number;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-forest-dark">
      {/* عکس کاور — بدون کاور، گرادیان برند */}
      {article.cover ? (
        <Image
          src={article.cover}
          alt={article.title}
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(105deg, var(--color-forest) 15%, #0369a1 55%, var(--color-lake) 110%)" }}
        />
      )}

      {/* لایه‌های تیره‌کننده — یکی عمق، یکی خوانایی متن پایین کادر */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/50 to-black/10" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-l from-black/40 via-transparent to-transparent" aria-hidden="true" />

      {/* نقشه‌راه تزئینی لبهٔ پایین */}
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full text-white/[0.07]"
      >
        <path d="M0,120 L120,52 L210,88 L330,28 L440,84 L540,44 L700,96 L820,60 L960,100 L1080,56 L1200,92 L1200,120 Z" fill="currentColor" />
      </svg>

      <div className="relative mx-auto flex min-h-[420px] max-w-[1152px] flex-col justify-end gap-4 px-4 pb-9 text-white md:min-h-[520px] md:gap-5 md:px-6 md:pb-12">
        {/* چیپ سرتیتر — زمان مطالعه */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-bold text-white backdrop-blur-sm">
            <Clock3 className="size-3.5" aria-hidden="true" />
            {toFa(article.readTime)} دقیقه مطالعه
          </span>
        </div>

        <h1 className="text-balance-fa max-w-4xl text-[26px] font-black leading-[1.5] text-white md:text-[44px] md:leading-[1.45]">
          {article.title}
        </h1>

        <p className="max-w-2xl text-[13.5px] leading-8 text-white/85 md:text-[16px]">{article.excerpt}</p>

        {/* ردیف فراداده */}
        <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-white/90">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="inline-flex items-center gap-2">
              <InitialsAvatar
                name={article.author}
                size={30}
                src={article.authorAvatar}
                className="ring-2 ring-white/25"
              />
              <span className="font-bold text-white">{article.author}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle className="size-3.5" aria-hidden="true" />
              {toFa(commentCount)} دیدگاه
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── نوار راهنمای مطالعه (چسبان) ─────────────────────────────
   به‌جای فهرست تکراری: مسیر بازگشت به فهرست مقالات + نشانگر زندهٔ
   «کجای مقاله هستید» (از همان scroll-spy موجود، بدون دادهٔ تکراری:
   نه آمار، نه چیپ، نه شمارنده). زیر هدر چسبان سایت می‌چسبد. */

export function ArticleUtilityBar({
  sections,
  activeId,
}: {
  sections: { id: string; text: string }[];
  activeId: string;
}) {
  const current = sections.find((s) => s.id === activeId);
  return (
    <div className="sticky top-16 z-30 border-b border-line bg-card/92 backdrop-blur-md lg:top-20">
      <div className="mx-auto flex max-w-[1152px] items-center justify-between gap-3 px-4 py-2 md:px-6">
        <Link
          href="/articles"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold text-forest-ink transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
          بازگشت به مقالات
        </Link>

        {current ? (
          <p className="flex min-w-0 items-center gap-2 text-[12px] text-smoke" aria-live="polite">
            <span aria-hidden="true" className="relative flex size-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lake opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-lake" />
            </span>
            <span className="truncate">
              در حال مطالعه: <b className="font-bold text-forest-ink">{current.text}</b>
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* ── بای‌لاین نویسنده ──────────────────────────────────────── */

export function ArticleByline({ article }: { article: Article }) {
  return (
    <AuthorCard
      name={article.author}
      role={article.authorTeamRole || article.authorRole}
      avatar={article.authorAvatar}
    />
  );
}

/* ── موضوعات مقاله ─────────────────────────────────────────── */

export function ArticleTopicChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-smoke">
        <Tag className="size-3.5" aria-hidden="true" />
        موضوعات
      </span>
      {tags.map((t) => (
        <span
          key={t}
          className="rounded-full border border-forest/12 bg-forest-tint/60 px-3 py-1 text-[12px] font-medium text-forest-ink"
        >
          {t}
        </span>
      ))}
    </div>
  );
}

/* ── بند بازخورد ───────────────────────────────────────────── */

/**
 * کادر «آیا این مقاله برای شما مفید بود؟»
 *
 * رأی کاربر (بدون نیاز به ورود به حساب) سمت سرور ثبت می‌شود و شمارش آن در
 * ستون «بازخورد» جدول مقالات پنل مدیریت دیده می‌شود. انتخاب کاربر در
 * sessionStorage و کوکی نگه‌داری می‌شود تا با رفرش صفحه پاک نشود.
 *
 * پیاده‌سازی مشترک با صفحهٔ گزارش سفر (components/site/feedback-box) — تا ظاهر
 * هر دو باکس دقیقاً یکسان بماند.
 */
export function ArticleFeedback({ slug }: { slug: string }) {
  return (
    <FeedbackBox
      key={slug}
      kind="article"
      slug={slug}
      title="آیا این مقاله مفید بود؟"
    />
  );
}

/* ── تیتر بخش (هم‌سبک با صفحه‌های جزئیات) ────────────────────
   نوار طلایی در لبهٔ آغاز (راست در RTL) + آیکون آبی برند + تیتر؛
   فرادادهٔ بخش در سمت مقابل. هم‌ریشه با «سطح» مشترک سایت. */

export function ArticleSectionTitle({
  children,
  icon: Icon,
  meta,
  id,
}: {
  children: React.ReactNode;
  icon?: LucideIcon;
  meta?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2
        id={id}
        className="flex items-center gap-2.5 border-s-4 border-sun ps-3 text-2xl font-extrabold text-forest-ink"
      >
        {Icon ? <Icon className="size-5.5 shrink-0 text-sky-brand" aria-hidden="true" /> : null}
        {children}
      </h2>
      {meta ? <div className="text-sm text-smoke">{meta}</div> : null}
    </div>
  );
}

/* ── ستون کناری: فهرست عناوین ──────────────────────────────── */

export function ArticleTocRail({
  sections,
  activeId,
}: {
  sections: { id: string; text: string }[];
  activeId: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4 shadow-card">
      <h3 className="mb-3 flex items-center gap-1.5 font-black text-forest">
        <ListTree className="size-4" aria-hidden="true" />
        فهرست عناوین
      </h3>
      <nav className="space-y-0.5 text-xs" aria-label="فهرست عناوین مقاله">
        {sections.map((t, i) => {
          const active = activeId === t.id;
          return (
            <a
              key={t.id}
              href={`#${t.id}`}
              aria-current={active ? "true" : undefined}
              className={cn(
                "relative flex items-start gap-2.5 rounded-lg py-2 ps-3 pe-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                active
                  ? "bg-forest-tint font-bold text-forest"
                  : "text-smoke hover:bg-sand hover:text-forest"
              )}
            >
              {/* نشانگر سمت شروع خط — در RTL سمت راست */}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-y-1 start-0 w-1 rounded-full transition-colors",
                  active ? "bg-forest" : "bg-transparent"
                )}
              />
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold tabular-fa",
                  active ? "bg-forest text-white" : "bg-sand text-ink/60"
                )}
                aria-hidden="true"
              >
                {toFa(i + 1)}
              </span>
              <span className="min-w-0">{t.text}</span>
            </a>
          );
        })}
      </nav>
    </div>
  );
}

/* ── لینک «مقالات مرتبط» در پایان مقاله ──────────────────── */

export function ArticleBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-[13px] font-bold text-forest-ink transition-colors hover:text-lake focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest"
    >
      {label}
    </Link>
  );
}
