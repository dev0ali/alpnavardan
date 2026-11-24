"use client";

/**
 * اجزای صفحهٔ جزئیات مقاله («داستان» / story page).
 *
 * هم‌تراز با هیرو و باکس زیر هیرو (عرض max-w-[1200px] px-4 md:px-6)،
 * با سایدبار شامل فهرست عناوین، برچسب‌های موضوعی، پیشنهاد مطالعهٔ بعدی (هم‌سبک
 * با برنامه‌های پیشنهادی) و باکس اشتراک‌گذاری.
 */

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import {
  BookOpen,
  CalendarDays,
  Clock3,
  ListTree,
  MessageCircle,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { HeroShell } from "@/components/site/hero-shell";
import { PAGE_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { UserAvatar } from "@/components/site/ui-bits";
import { FeedbackBox } from "@/components/site/feedback-box";
import { AuthorCard } from "@/components/site/author-card";
import { cardThumbSrc } from "@/lib/media-preview";
import type { Article } from "@/lib/types";

/* ── هیرو ادیتوریال مقاله — هم‌زبان با هیروی قله و برنامه با هم‌پوشانی استاندارد ── */

export function ArticleHero({
  article,
  commentCount,
}: {
  article: Article;
  commentCount: number;
}) {
  return (
    <HeroShell
      image={article.cover}
      imageAlt={article.title}
      imageFocus={sanitizeHeroFocus(article.imageFocus, PAGE_HERO_FOCUS_DEFAULT)}
      breadcrumbItems={[HOME_CRUMB, { label: "مقالات", href: "/articles" }, { label: article.title }]}
      kicker={`مقالات آموزشی · ${article.kind || "مقاله"}`}
      title={article.title}
      subtitle={article.excerpt || undefined}
      overlap="sm"
      fallbackBackground={
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(105deg, var(--color-forest) 15%, #0369a1 55%, var(--color-lake) 110%)" }}
          aria-hidden="true"
        />
      }
      meta={
        <>
          <span className="inline-flex items-center gap-2">
            <UserAvatar
              name={article.author}
              size={24}
              src={article.authorAvatar}
              className="ring-1 ring-white/30"
            />
            <span>{article.author}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <Clock3 className="size-4 shrink-0 text-sun" aria-hidden="true" />
            {toFa(article.readTime)} دقیقه مطالعه
          </span>
          {article.publishedLabel ? (
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="size-4 shrink-0 text-sun" aria-hidden="true" />
              {article.publishedLabel}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-2">
            <MessageCircle className="size-4 shrink-0 text-sun" aria-hidden="true" />
            {toFa(commentCount)} دیدگاه
          </span>
        </>
      }
    />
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

/* ── موضوعات مقاله (زیر متن مقاله) ─────────────────────────── */

export function ArticleTopicChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4 text-xs text-smoke">
      <span className="inline-flex items-center gap-1.5 font-bold text-forest-ink">
        <Tag className="size-3.5 text-sky-brand" aria-hidden="true" />
        موضوعات مقاله:
      </span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {tags.map((t, idx) => (
          <span key={t} className="inline-flex items-center gap-2">
            {idx > 0 ? <span aria-hidden="true" className="text-line">·</span> : null}
            <span className="font-semibold text-ink/85">{t}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ── بند بازخورد ───────────────────────────────────────────── */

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

/* ── تیتر بخش — هم‌تراز دقیق با لبهٔ شروع کانتینر ۱۲۰۰px ───── */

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
        className="flex items-center gap-2.5 text-xl font-black text-forest-ink md:text-2xl"
      >
        <span aria-hidden="true" className="h-6 w-1.5 shrink-0 rounded-full bg-sun" />
        {Icon ? <Icon className="size-5 shrink-0 text-sky-brand" aria-hidden="true" /> : null}
        {children}
      </h2>
      {meta ? <div className="text-sm text-smoke">{meta}</div> : null}
    </div>
  );
}

/* ── سایدبار ۱: فهرست عناوین و دسترسی سریع به بخش‌ها ────────── */

export function ArticleTocRail({
  sections,
  activeId,
}: {
  sections: { id: string; text: string }[];
  activeId: string;
}) {
  return (
    <div className="rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6">
      <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold text-forest-ink">
        <ListTree className="size-4 text-sky-brand" aria-hidden="true" />
        فهرست عناوین
      </h3>
      <nav className="space-y-1 text-xs" aria-label="فهرست عناوین مقاله">
        {sections.map((t, i) => {
          const active = activeId === t.id;
          return (
            <a
              key={t.id}
              href={`#${t.id}`}
              aria-current={active ? "true" : undefined}
              className={cn(
                "flex items-start gap-2.5 rounded-xl px-2.5 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                active
                  ? "bg-forest-tint font-bold text-forest-ink"
                  : "text-smoke hover:bg-sand/70 hover:text-forest-ink"
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-md text-[10px] font-bold tabular-fa",
                  active ? "bg-forest text-white" : "bg-sand text-ink/60"
                )}
                aria-hidden="true"
              >
                {toFa(i + 1)}
              </span>
              <span className="min-w-0 leading-5">{t.text}</span>
            </a>
          );
        })}
      </nav>
    </div>
  );
}

/* ── سایدبار ۲: موضوعات و برچسب‌های این مقاله ──────────────── */

export function ArticleTagsSidebarCard({ tags }: { tags: string[] }) {
  const clean = (tags ?? []).filter(Boolean);
  if (clean.length === 0) return null;

  return (
    <div className="rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6">
      <h3 className="mb-3.5 flex items-center gap-2 text-base font-extrabold text-forest-ink">
        <Tag className="size-4 text-sky-brand" aria-hidden="true" />
        موضوعات این مقاله
      </h3>
      <div className="flex flex-wrap gap-2">
        {clean.map((t) => (
          <Link
            key={t}
            href={`/articles?tag=${encodeURIComponent(t)}`}
            className="inline-flex items-center rounded-xl border border-line bg-sand/60 px-3 py-1.5 text-xs font-bold text-forest-ink transition-colors hover:border-forest/35 hover:bg-forest-tint"
          >
            {t}
          </Link>
        ))}
      </div>
    </div>
  );
}

/* ── سایدبار ۳: پیشنهاد مطالعهٔ بعدی — استایل هم‌شکل با برنامه‌های پیشنهادی ── */

function SuggestedArticleRow({ article }: { article: Article }) {
  return (
    <Link
      href={`/articles/${article.slug}`}
      className="group relative flex overflow-hidden rounded-xl border border-line bg-card transition-all duration-200 hover:border-forest/35 hover:shadow-card"
    >
      {/* نوار رنگی در ابتدای کارت */}
      <span aria-hidden="true" className="absolute inset-y-0 start-0 z-10 w-[3px] bg-sky-brand" />

      <div className="relative w-[68px] shrink-0 self-stretch overflow-hidden bg-sand sm:w-28">
        {article.cover ? (
          <Image
            src={cardThumbSrc(article.cover)}
            alt={article.title}
            fill
            sizes="112px"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="grid size-full place-items-center bg-forest-tint text-forest-ink">
            <BookOpen className="size-5" aria-hidden="true" />
          </span>
        )}
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-l from-transparent to-black/15" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-2.5 sm:p-3">
        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-line bg-card px-1.5 py-0.5 text-[9px] font-bold text-ink/70">
          <span className="size-1.5 rounded-full bg-sky-brand" aria-hidden="true" />
          {toFa(article.readTime)} دقیقه مطالعه
        </span>

        <h4 className="line-clamp-2 text-[12px] font-bold leading-snug transition-colors group-hover:text-forest-ink sm:text-[12.5px]">
          {article.title}
        </h4>
      </div>
    </Link>
  );
}

export function ArticleNextReadCard({ articles }: { articles: Article[] }) {
  const list = articles.slice(0, 2);
  if (list.length === 0) return null;

  return (
    <div className="rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6">
      <h3 className="mb-4 text-base font-extrabold text-forest-ink">پیشنهاد مطالعهٔ بعدی</h3>
      <div className="space-y-3">
        {list.map((art) => (
          <SuggestedArticleRow key={art.slug} article={art} />
        ))}
      </div>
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
