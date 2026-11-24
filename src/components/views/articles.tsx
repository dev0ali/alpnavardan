"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  Backpack,
  BookOpen,
  CalendarDays,
  Clock,
  Clock3,
  Compass,
  Layers,
  ListTree,
  Loader2,
  MessagesSquare,
  Mountain,
  Pin,
  Send,
  ShieldCheck,
  Sparkles,
  Tags,
  Trees,
  type LucideIcon,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AppLink as Link } from "@/components/site/app-link";
import { UserAvatar } from "@/components/site/ui-bits";
import {
  ArticleCover,
  ArticleGridCard,
} from "@/components/site/article-cards";
import {
  UnderHeroBox,
  UnderHeroSearch,
  type UnderHeroStat,
} from "@/components/site/under-hero";
import {
  ArticleBackLink,
  ArticleByline,
  ArticleFeedback,
  ArticleHero,
  ArticleNextReadCard,
  ArticleSectionTitle,
  ArticleTagsSidebarCard,
  ArticleTocRail,
  ArticleTopicChips,
} from "@/components/site/article-story";
import { ShareBox } from "@/components/site/share-box";
import { RichHtml } from "@/components/site/rich-html";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { EmptyState, PaginationRTL } from "@/components/site/ui-bits";
import { toFa } from "@/lib/fa";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useRecent } from "@/lib/recent";
import { useReading } from "@/lib/reading";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { OwnCommentActions, useEditWindowTicker } from "@/components/site/comment-actions";
import type { Article, CommentItem } from "@/lib/types";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { type SeoData } from "@/lib/seo";

const PAGE_SIZE = 6;

interface Payload {
  items: Article[];
  headerSlug?: string;
  /** آمار کلی سایت — نوار آمار صفحه */
  stats?: { articles: number; readTime: number; topics: number; tagTotal: number };
}

/** دسته‌بندی موضوعی ساختاریافته برای انتخاب سریع موضوع مقالات */
interface ArticleTopicCategory {
  id: string;
  title: string;
  subtitle: string;
  Icon: LucideIcon;
  keywords: string[];
}

const ARTICLE_TOPICS: ArticleTopicCategory[] = [
  {
    id: "all",
    title: "همه موضوعات",
    subtitle: "کل آرشیو مجله",
    Icon: BookOpen,
    keywords: [],
  },
  {
    id: "safety",
    title: "ایمنی و امداد",
    subtitle: "تصمیم‌گیری و کمک‌های اولیه",
    Icon: ShieldCheck,
    keywords: ["ایمنی", "امداد کوهستان", "کمک‌های اولیه", "تصمیم‌گیری", "سلامت زانو", "سلامت"],
  },
  {
    id: "winter",
    title: "زمستانی و ارتفاع",
    subtitle: "هم‌هوایی، برف و یخ",
    Icon: Mountain,
    keywords: ["صعود زمستانی", "ارتفاع", "هم‌هوایی", "کرامپون", "کلنگ", "برف و یخ", "سرما"],
  },
  {
    id: "gear",
    title: "تجهیزات و فنی",
    subtitle: "کفش، پوشاک و گره‌ها",
    Icon: Backpack,
    keywords: ["تجهیزات شخصی", "تجهیزات", "کفش", "پوشاک", "لایه‌بندی", "خرید هوشمند", "چک‌لیست", "طناب", "گره", "صعود فنی"],
  },
  {
    id: "navigation",
    title: "ناوبری و هوا",
    subtitle: "GPS و هواشناسی",
    Icon: Compass,
    keywords: ["ناوبری", "GPS", "هواشناسی", "برنامه‌ریزی"],
  },
  {
    id: "fitness",
    title: "تغذیه و آمادگی",
    subtitle: "تمرین و آب‌رسانی",
    Icon: Activity,
    keywords: ["تغذیه", "آب‌رسانی", "انرژی", "بدنسازی", "استقامت", "تمرین"],
  },
  {
    id: "nature",
    title: "طبیعت و سیمرغ",
    subtitle: "قله‌ها و محیط زیست",
    Icon: Trees,
    keywords: ["محیط زیست", "اخلاق کوهنوردی", "طرح سیمرغ", "قله‌های ایران", "کمپینگ", "دماوند", "زاگرس", "اشترانکوه", "پیمایش بهاری"],
  },
];

function articleMatchesTopic(article: Article, topicId: string): boolean {
  if (topicId === "all") return true;
  const topic = ARTICLE_TOPICS.find((t) => t.id === topicId);
  if (!topic) return true;
  const tags = (article.tags ?? []).map((t) => t.trim());
  const hay = `${article.title} ${article.excerpt} ${tags.join(" ")}`;
  return topic.keywords.some((kw) => tags.includes(kw) || hay.includes(kw));
}

/** اسکلتون هماهنگ با شبکهٔ سه‌ستونهٔ کارت‌ها */
function ArticleGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-line bg-card">
          <div className="aspect-[16/10] skeleton-fa" />
          <div className="space-y-3 p-5">
            <div className="h-5 w-4/5 rounded skeleton-fa" />
            <div className="h-4 w-full rounded skeleton-fa" />
            <div className="h-4 w-2/3 rounded skeleton-fa" />
            <div className="h-9 w-full rounded-lg skeleton-fa" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** کارت ویژهٔ دو‌بخشی در ویترین بالای مجله (تمام‌عرض ۱۲۰۰px — بدون شمارش بازدید و بدون شلوغی) */
function EditorialSpotlightCard({ article, pinned }: { article: Article; pinned: boolean }) {
  return (
    <article className="group relative overflow-hidden rounded-3xl border border-line bg-card shadow-card transition-shadow duration-300 hover:shadow-card-hover sm:grid sm:grid-cols-[44%_1fr]">
      <div className="relative aspect-[16/10] overflow-hidden sm:aspect-auto sm:min-h-[340px]">
        <ArticleCover article={article} priority sizes="(max-width:768px) 100vw, 520px" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent sm:bg-gradient-to-l sm:from-black/25 sm:to-transparent" />
      </div>

      <div
        className="relative flex flex-col justify-between gap-5 p-6 text-white md:p-9"
        style={{
          background:
            "linear-gradient(145deg, var(--color-forest-dark) 0%, var(--color-forest-deep) 52%, var(--color-forest) 100%)",
        }}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/85">
            <span className="inline-flex items-center gap-1.5 font-bold text-sun">
              {pinned ? (
                <>
                  <Pin className="size-3.5" aria-hidden="true" />
                  پیشنهاد سردبیر
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  مقالهٔ برگزیده
                </>
              )}
            </span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock3 className="size-3.5 text-sun" aria-hidden="true" />
              {toFa(article.readTime)} دقیقه مطالعه
            </span>
            {article.publishedLabel ? (
              <>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span>{article.publishedLabel}</span>
              </>
            ) : null}
          </div>

          <h2 className="text-balance-fa text-xl font-black leading-[1.55] text-white md:text-[28px]">
            <Link
              href={`/articles/${article.slug}`}
              className="rounded-md transition-colors hover:text-sun focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
            >
              {article.title}
            </Link>
          </h2>

          <p className="line-clamp-3 max-w-2xl text-[13px] leading-7 text-white/85 md:text-[15px]">
            {article.excerpt}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-xs">
          <span className="inline-flex items-center gap-2 text-white/90">
            <UserAvatar name={article.author} size={32} src={article.authorAvatar} className="ring-2 ring-white/25" />
            <span className="font-bold">{article.author}</span>
          </span>
          <Link
            href={`/articles/${article.slug}`}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-forest-ink transition-colors hover:bg-sun hover:text-ink-on-sun"
          >
            مطالعهٔ مقاله
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function ArticlesListView() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("tag")?.trim() ?? "";
  });
  const [selectedTopic, setSelectedTopic] = useState<string>("all");

  const { data, isLoading } = useQuery({
    queryKey: ["articles"],
    queryFn: () => fetch(`/api/articles`).then((r) => r.json() as Promise<Payload>),
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const headerSlug = data?.headerSlug ?? "";
  const stats = data?.stats;

  const q = query.trim().toLowerCase();

  const featured = useMemo(
    () => items.find((a) => a.slug === headerSlug) ?? items[0] ?? null,
    [items, headerSlug]
  );

  const showSpotlight = !q && selectedTopic === "all" && page === 1 && !!featured;

  const topicCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const topic of ARTICLE_TOPICS) {
      map.set(
        topic.id,
        topic.id === "all"
          ? items.length
          : items.filter((a) => articleMatchesTopic(a, topic.id)).length
      );
    }
    return map;
  }, [items]);

  const activeTopicMeta = ARTICLE_TOPICS.find((t) => t.id === selectedTopic);

  const filtered = useMemo(() => {
    let list = items;
    if (q) {
      list = list.filter((a) =>
        [a.title, a.excerpt, a.author, ...(a.tags ?? [])].join(" ").toLowerCase().includes(q)
      );
    }
    if (selectedTopic !== "all") {
      list = list.filter((a) => articleMatchesTopic(a, selectedTopic));
    }
    const sorted = [...list].sort((a, b) =>
      (b.publishedISO || "").localeCompare(a.publishedISO || "")
    );
    if (showSpotlight && featured) {
      return sorted.filter((a) => a.slug !== featured.slug);
    }
    return sorted;
  }, [items, q, selectedTopic, showSpotlight, featured]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetAll = () => {
    setQuery("");
    setSelectedTopic("all");
    setPage(1);
  };

  /* آمار صفحه — چهار خانهٔ باکس زیر هیرو (بدون تغییر) */
  const statTiles: UnderHeroStat[] = [
    { icon: BookOpen, value: toFa(stats?.articles ?? 0), label: "مقالهٔ آموزشی" },
    { icon: Clock, value: `${toFa(stats?.readTime ?? 0)} دقیقه`, label: "میانگین مطالعه" },
    { icon: Layers, value: toFa(stats?.topics ?? 0), label: "دستهٔ موضوعی" },
    { icon: Tags, value: toFa(stats?.tagTotal ?? 0), label: "برچسب‌ها" },
  ];

  return (
    <div className="animate-in-fa">
      {/* ── هیرو و باکس زیر هیرو (کاور، آمار و سرچ دست‌نخورده — فقط برچسب تعداد کنار سرچ حذف شده) ── */}
      <PageHero pageKey="articles" overlap="sm" breadcrumbItems={[HOME_CRUMB, { label: "مقالات" }]} />

      <UnderHeroBox
        stats={statTiles}
        liftClassName="-mt-10 md:-mt-12"
        filters={
          <UnderHeroSearch
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
            placeholder="جست‌وجو در مقالات — عنوان، خلاصه یا برچسب…"
            label="جست‌وجو در مقالات آموزشی"
          />
        }
      />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8 pb-14">
        {/* ── بخش ۱: مقالهٔ برگزیده / سردبیر (تمام‌عرض، بدون باکس پربازدیدها) ── */}
        {isLoading ? (
          <div className="mt-4 h-[340px] rounded-3xl skeleton-fa" />
        ) : showSpotlight && featured ? (
          <section className="mt-4" aria-label="مقاله برگزیده">
            <EditorialSpotlightCard article={featured} pinned={featured.slug === headerSlug} />
          </section>
        ) : null}

        {/* ── بخش ۲: دسته‌بندی موضوعی جذاب + شبکهٔ کارت‌های کوچک ── */}
        <section className="mt-10" aria-labelledby="articles-catalog-title">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="h-7 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake" />
              <div>
                <h2 id="articles-catalog-title" className="text-[22px] leading-snug text-forest-ink md:text-[26px]">
                  {q
                    ? "نتایج جست‌وجو"
                    : selectedTopic !== "all" && activeTopicMeta
                      ? `مقالات دستهٔ ${activeTopicMeta.title}`
                      : "همهٔ مقالات آموزشی"}
                </h2>
                <p className="mt-0.5 text-xs text-smoke tabular-fa">
                  {toFa(filtered.length)} مقاله برای مطالعه
                </p>
              </div>
            </div>

            {q || selectedTopic !== "all" ? (
              <button
                type="button"
                onClick={resetAll}
                className="cursor-pointer text-xs font-bold text-bad hover:underline underline-offset-4 whitespace-nowrap"
              >
                پاک کردن فیلترها
              </button>
            ) : null}
          </div>

          {/* انتخابگر دسته‌بندی موضوعی — کارت‌های تعاملی مرتب و خوانا */}
          <div
            role="tablist"
            aria-label="دسته‌بندی موضوعی مقالات"
            className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7"
          >
            {ARTICLE_TOPICS.map(({ id, title, subtitle, Icon }) => {
              const count = topicCounts.get(id) ?? 0;
              if (id !== "all" && count === 0 && !isLoading) return null;
              const active = selectedTopic === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedTopic(active && id !== "all" ? "all" : id);
                    setPage(1);
                  }}
                  className={cn(
                    "group flex cursor-pointer flex-col items-start justify-between gap-2.5 rounded-2xl border p-3.5 text-right transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                    active
                      ? "border-forest bg-forest text-white shadow-card"
                      : "border-line bg-card text-ink hover:-translate-y-0.5 hover:border-forest/40 hover:shadow-card"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl transition-colors",
                        active
                          ? "bg-white/15 text-sun"
                          : "bg-forest-tint text-sky-brand group-hover:bg-forest group-hover:text-white"
                      )}
                    >
                      <Icon className="size-4.5" aria-hidden="true" />
                    </span>
                    <span
                      className={cn(
                        "text-xs font-black tabular-fa",
                        active ? "text-sun" : "text-smoke"
                      )}
                    >
                      {toFa(count)}
                    </span>
                  </div>
                  <div className="min-w-0 w-full">
                    <span className={cn("block truncate text-[13px] font-extrabold", active ? "text-white" : "text-forest-ink")}>
                      {title}
                    </span>
                    <span className={cn("mt-0.5 block truncate text-[11px]", active ? "text-white/80" : "text-smoke")}>
                      {subtitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* شبکهٔ کارت‌های کوچک — بدون تغییر */}
          <div className="mt-7">
            {isLoading ? (
              <ArticleGridSkeleton count={6} />
            ) : pageItems.length === 0 ? (
              <EmptyState
                title="مقاله‌ای با این مشخصات یافت نشد"
                text="عبارت جست‌وجو یا دستهٔ موضوعی انتخاب‌شده را تغییر دهید."
                actionLabel="نمایش همهٔ مقالات"
                onAction={resetAll}
              />
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {pageItems.map((a) => (
                  <ArticleGridCard key={a.slug} article={a} />
                ))}
              </div>
            )}
          </div>

          {!isLoading && filtered.length > 0 ? (
            <PaginationRTL page={safePage} totalPages={totalPages} onChange={setPage} alwaysShow />
          ) : null}
        </section>

        {/* ── دعوت به اقدام ── */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-gradient-to-l from-forest-tint via-card to-card p-6 md:p-8">
          <div className="flex items-center gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sun/15 text-sun-deep">
              <Compass className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-forest-ink md:text-lg">
                تجربهٔ واقعی صعود را در گزارش سفرها بخوانید
              </h3>
              <p className="mt-0.5 text-xs leading-6 text-smoke">
                پس از مرور مقالات آموزشی، روایت صعودها و فایل‌های GPS مسیرها را در بخش گزارش سفرها ببینید.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/reports"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-forest px-5 text-xs font-bold text-white shadow-card transition-colors hover:bg-forest-deep"
            >
              گزارش سفرها
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/programs"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-card px-5 text-xs font-bold text-forest-ink transition-colors hover:bg-sand/60"
            >
              تقویم برنامه‌ها
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function ArticleStatValue({ value, unit }: { value: string; unit: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      {value}
      <span className="text-xs font-semibold text-smoke">{unit}</span>
    </span>
  );
}

/* ── Article detail ── */
export function ArticleDetailView({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["article", slug],
    queryFn: () => fetch(`/api/articles/${slug}`).then((r) => r.json() as Promise<{ article: Article; related: Article[]; seo?: SeoData | null }>),
  });
  const art = data?.article;
  const seoPath = `/articles/${encodePathSegment(art?.slug ?? slug)}`;
  useSeoMeta({
    type: "article",
    seo: data?.seo,
    title: art?.title || slug,
    description: art?.excerpt || "",
    image: art?.cover,
    path: seoPath,
    breadcrumbTrail: art
      ? [
          { name: "خانه", url: "/" },
          { name: "مقالات", url: "/articles" },
          { name: art.title, url: seoPath },
        ]
      : undefined,
    schema: art ? { kind: "article", datePublished: art.publishedISO || undefined, authorName: art.author } : undefined,
  });
  useEffect(() => {
    if (art && decodePathSegment(slug) !== art.slug) navigate(seoPath, { replace: true });
  }, [art, slug, seoPath]);

  const recordRecent = useRecent((s) => s.record);
  const user = useUi((s) => s.user);
  const recordArticleRead = useReading((s) => s.recordArticle);

  useEffect(() => {
    if (data?.article) {
      recordRecent({
        kind: "article",
        slug: data.article.slug,
        title: data.article.title,
        image: data.article.cover,
        meta: `${toFa(data.article.readTime)} دقیقه مطالعه`,
      });
      recordArticleRead(data.article.slug);
    }
  }, [data, recordRecent, recordArticleRead]);

  const { data: commentsData } = useQuery({
    queryKey: ["article-comments", slug],
    queryFn: () => fetch(`/api/articles/${slug}/comments`).then((r) => r.json() as Promise<{ comments: CommentItem[] }>),
  });
  const comments = commentsData?.comments ?? [];
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const session = useAuth((st) => st.user);
  useEditWindowTicker();

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const autoGrow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useEffect(() => {
    autoGrow(bodyRef.current);
  }, [body]);

  /* ── فهرست عناوین — تیترهای h2 متن مقاله ── */
  const storyRef = useRef<HTMLDivElement>(null);
  const [toc, setToc] = useState<{ id: string; text: string }[]>([]);
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    const root = storyRef.current;
    if (!root) return;
    const items: { id: string; text: string }[] = [];
    root.querySelectorAll("h2").forEach((h, i) => {
      if (!h.id) h.id = `sec-${i + 1}`;
      const text = (h.textContent ?? "").trim();
      if (text) items.push({ id: h.id, text });
    });
    setToc(items);
  }, [data?.article?.content]);

  useEffect(() => {
    const ids = ["article-body", ...toc.map((t) => t.id), "comments"];
    const onScroll = () => {
      const threshold = Math.max(130, Math.round(window.innerHeight * 0.4));
      let current = "";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= threshold) current = id;
      }
      setActiveId(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [toc]);

  const submitComment = async (e?: React.MouseEvent) => {
    if (e && !useUi.getState().requireAuth(e, "ثبت دیدگاه")) return;
    const finalName = name.trim() || user?.name?.trim() || "";
    if (!finalName || body.trim().length < 5) {
      toast.error("نام و متن دیدگاه (حداقل ۵ نویسه) را وارد کنید.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch(`/api/articles/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: finalName, body }),
      });
      const out = await res.json();
      if (out.ok) {
        toast.success("دیدگاه شما ثبت شد؛ پس از تایید مدیر نمایش داده می‌شود.");
        setName("");
        setBody("");
        qc.invalidateQueries({ queryKey: ["article-comments", slug] });
      } else {
        toast.error(out.error ?? "ثبت دیدگاه انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setSending(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 space-y-4 md:px-6">
        <div className="h-9 w-2/3 rounded skeleton-fa" />
        <div className="aspect-[16/7] rounded-2xl skeleton-fa" />
        <div className="h-64 rounded-2xl skeleton-fa" />
      </div>
    );
  }
  if (!data?.article) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-24 text-center md:px-6">
        <h1 className="text-2xl text-forest-ink">مقاله یافت نشد</h1>
        <a href="/articles" className="text-forest-ink underline underline-offset-4 mt-4 inline-block">بازگشت به مقالات</a>
      </div>
    );
  }

  const a = data.article;
  const tocItems = [
    ...(toc.length > 0 ? toc : [{ id: "article-body", text: "متن مقاله" }]),
    { id: "comments", text: "دیدگاه‌ها" },
  ];

  const detailStats: UnderHeroStat[] = [
    {
      icon: Clock3,
      value: <ArticleStatValue value={toFa(a.readTime)} unit="دقیقه" />,
      label: "زمان تقریبی مطالعه",
    },
    {
      icon: ListTree,
      value: <ArticleStatValue value={toFa(Math.max(1, toc.length))} unit="سرفصل" />,
      label: "ساختار مقاله",
      href: "#article-body",
    },
    {
      icon: CalendarDays,
      value: a.publishedLabel || "منتشرشده",
      valueClassName: "text-[15px] sm:text-base leading-snug",
      label: a.kind ? `دسته: ${a.kind}` : "تاریخ انتشار",
    },
    {
      icon: MessagesSquare,
      value: <ArticleStatValue value={toFa(comments.length)} unit="دیدگاه" />,
      label: "گفتگو و نظرات خوانندگان",
      href: "#comments",
    },
  ];

  return (
    <div className="animate-in-fa">
      {/* ── هیرو ادیتوریال ── */}
      <ArticleHero article={a} commentCount={comments.length} />

      {/* ── باکس ۴آیتمی مشترک زیر هیرو ── */}
      <UnderHeroBox liftClassName="-mt-10 md:-mt-12" stats={detailStats} />

      {/* ── بدنهٔ دوستونه — هم‌تراز دقیق با عنوان هیرو و کانتینر ۱۲۰۰px ── */}
      <div className="mx-auto grid max-w-[1200px] items-start gap-8 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ستون اصلی — بدون mx-auto تا باکس سفید و تیتر دقیقاً هم‌تراز با هیرو باشند */}
        <article className="w-full min-w-0 space-y-6">
          <section aria-labelledby="article-body">
            <ArticleSectionTitle id="article-body" icon={BookOpen}>
              متن مقاله
            </ArticleSectionTitle>
            <div className="rounded-3xl border border-line bg-card p-6 shadow-card md:p-10">
              <div id="content" ref={storyRef} className="article-story-scope max-w-[72ch] scroll-mt-28">
                <RichHtml
                  html={a.content}
                  className="text-[15px] leading-8 text-ink/90"
                  plainClassName="space-y-5 text-[15px] leading-8 text-ink/90"
                />
              </div>

              <div className="mt-8">
                <ArticleTopicChips tags={a.tags} />
              </div>
            </div>
          </section>

          {/* نویسنده + بازخورد */}
          <div className="grid gap-6 md:grid-cols-2">
            <ArticleByline article={a} />
            <ArticleFeedback slug={a.slug} />
          </div>

          {/* اشتراک‌گذاری + موضوعات + پیشنهاد مطالعه در موبایل */}
          <div className="space-y-4 lg:hidden">
            <ArticleTagsSidebarCard tags={a.tags} />
            <ArticleNextReadCard articles={data.related} />
            <ShareBox
              title={a.title}
              text={`${a.title} | گروه کوهنوردی آلپ نوردان تهران`}
            />
          </div>

          {/* ── دیدگاه‌ها ── */}
          <section id="comments" className="scroll-mt-28 space-y-4 pt-4">
            <ArticleSectionTitle icon={MessagesSquare} meta={`${toFa(comments.length)} دیدگاه ثبت‌شده`}>
              دیدگاه‌ها
            </ArticleSectionTitle>

            {comments.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line bg-card p-6 text-center text-sm text-smoke">
                هنوز دیدگاهی ثبت نشده؛ نخستین نفر باشید.
              </p>
            ) : (
              <div className="space-y-3">
                {comments.map((c) => (
                  <div key={c.id} className="flex gap-3 rounded-2xl border border-line bg-card p-4 shadow-card">
                    <UserAvatar name={c.name} size={40} src={c.avatar} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <b className="text-sm">{c.name}</b>
                        <span className="text-xs text-smoke">{c.dateLabel}</span>
                        <OwnCommentActions
                          comment={c}
                          className="ms-auto"
                          onEdited={(id, body, dateLabel) =>
                            qc.setQueryData<{ comments: CommentItem[] }>(["article-comments", slug], (old) =>
                              old
                                ? { comments: old.comments.map((x) => (x.id === id ? { ...x, body, dateLabel } : x)) }
                                : old
                            )
                          }
                          onDeleted={(id) =>
                            qc.setQueryData<{ comments: CommentItem[] }>(["article-comments", slug], (old) =>
                              old ? { comments: old.comments.filter((x) => x.id !== id) } : old
                            )
                          }
                        />
                      </div>
                      <p className="mt-1 text-sm leading-7 text-ink/85">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* فرم دیدگاه */}
            <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
              <h3 className="mb-3 font-bold">دیدگاه خود را بنویسید...</h3>
              {user ? (
                <div className="grid gap-3 sm:grid-cols-[260px_1fr]">
                  <div className="flex items-center gap-2">
                    <UserAvatar name={user.name} size={40} src={session?.avatar} />
                    <Input
                      value={name || user.name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="نام شما"
                      className="h-11 min-w-0 flex-1 bg-sand/60"
                      aria-label="نام شما"
                      readOnly
                      tabIndex={-1}
                    />
                  </div>
                  <div className="flex items-start gap-2">
                    <Textarea
                      ref={bodyRef}
                      value={body}
                      onChange={(e) => {
                        setBody(e.target.value);
                        autoGrow(e.target);
                      }}
                      placeholder="متن دیدگاه…"
                      rows={1}
                      className="min-h-11 resize-none overflow-y-auto py-2.5"
                      aria-label="متن دیدگاه"
                    />
                    <Button
                      onClick={(e) => submitComment(e)}
                      disabled={sending}
                      className="h-11 shrink-0 bg-forest px-5 hover:bg-forest-deep"
                      aria-label="ارسال دیدگاه"
                    >
                      {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={(e) => useUi.getState().requireAuth(e, "ثبت دیدگاه")}
                  className="w-full cursor-pointer rounded-xl border border-dashed border-forest/35 bg-forest-tint/50 p-4 text-center text-sm font-bold text-forest-ink transition-colors hover:bg-forest-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                >
                  برای ثبت دیدگاه، ابتدا وارد حساب خود شوید
                </button>
              )}
            </div>
          </section>
        </article>

        {/* ── سایدبار چسبان سمت چپ — فهرست عناوین + موضوعات این مقاله + پیشنهاد مطالعه (۲ مقاله) + اشتراک‌گذاری ── */}
        <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block lg:self-start">
          <ArticleTocRail sections={tocItems} activeId={activeId} />
          <ArticleTagsSidebarCard tags={a.tags} />
          <ArticleNextReadCard articles={data.related} />
          <ShareBox
            title={a.title}
            text={`${a.title} | گروه کوهنوردی آلپ نوردان تهران`}
          />
        </aside>
      </div>

      {/* ── مقالات مرتبط — هم‌تراز دقیق با کانتینر ۱۲۰۰px ── */}
      <div className="mx-auto max-w-[1200px] px-4 pb-14 md:px-6">
        <ArticleSectionTitle icon={Sparkles} meta={<ArticleBackLink href="/articles" label="همهٔ مقالات" />}>
          مقالات مرتبط
        </ArticleSectionTitle>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data.related.map((rel) => (
            <ArticleGridCard key={rel.slug} article={rel} />
          ))}
        </div>
      </div>
    </div>
  );
}
