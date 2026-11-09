"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { BookOpen, Calendar, CalendarDays, Clock, Eye, FileText, Flame, Layers, ListTree, Loader2, MessageCircle, MessagesSquare, Search, Send, Share2, Sparkles, Star, Tags, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { ArticleCard } from "@/components/site/cards";
import {
  ArticleCategoryRail,
  ArticleFeaturedCard,
  ArticleGridCard,
  ArticleMiniRow,
  ArticleStatTile,
} from "@/components/site/article-cards";
import { RichHtml } from "@/components/site/rich-html";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { EmptyState, PaginationRTL } from "@/components/site/ui-bits";
import { faNumber, toFa } from "@/lib/fa";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useRecent } from "@/lib/recent";
import { useReading } from "@/lib/reading";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { iconFor } from "@/lib/category-icons";
import { OwnCommentActions, useEditWindowTicker } from "@/components/site/comment-actions";
import type { Article, CommentItem } from "@/lib/types";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { type SeoData } from "@/lib/seo";

const PAGE_SIZE = 9;

interface Payload {
  items: Article[];
  popular: Article[];
  headerSlug?: string;
  /** تب‌های دسته‌بندی با آیکون و شمارنده — رجیستری پنل ∪ دسته‌های واقعی (سمت سرور) */
  categories?: { name: string; icon: string; count: number }[];
  /** آمار کلی سایت (مستقل از فیلتر دسته) — نوار آمار صفحه */
  stats?: { articles: number; views: number; readTime: number; categories: number };
}

/** رنگ نشان رتبه در باند کشف — رتبهٔ اول طلایی، دوم آبی، بقیه خنثی */
const RANK_TONES = [
  "bg-sun text-ink-on-sun",
  "bg-forest text-white",
  "bg-forest-tint text-forest-ink",
  "bg-sand text-ink/60",
  "bg-sand text-ink/60",
];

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

export function ArticlesListView() {
  const [tab, setTab] = useState("همه");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["articles", tab],
    queryFn: () =>
      fetch(`/api/articles?tab=${encodeURIComponent(tab)}`).then((r) => r.json() as Promise<Payload>),
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const headerSlug = data?.headerSlug ?? "";
  const stats = data?.stats;

  /* دسته‌بندی‌ها — رجیستری پنل با آیکون و شمارنده؛ از پاسخ سرور می‌آیند تا
     با فیلترشدن فهرست کوچک نشوند. دسته‌های بدون مقاله حذف می‌شوند تا چیپ
     مرده روی صفحه نماند. */
  const options = useMemo(
    () => [
      { value: "همه", Icon: undefined, count: stats?.articles ?? items.length },
      ...(data?.categories ?? [])
        .filter((c) => c.count > 0)
        .map((c) => ({ value: c.name, Icon: iconFor(c.icon), count: c.count })),
    ],
    [data?.categories, stats?.articles, items.length]
  );

  // جست‌وجوی زنده روی عنوان، خلاصه، دسته، نویسنده و برچسب‌ها
  const q = query.trim().toLowerCase();
  const searched = useMemo(() => {
    if (!q) return items;
    return items.filter((a) =>
      [a.title, a.excerpt, a.category, a.author, ...(a.tags ?? [])].join(" ").toLowerCase().includes(q)
    );
  }, [items, q]);

  /* لنگر بصری صفحه: مقالهٔ پین‌شدهٔ سایت، وگرنه نخستین نتیجهٔ فهرست.
     با جست‌وجو یا فیلتر دسته، پین‌شده ممکن است در نتایج نباشد. */
  const featured = searched.find((a) => a.slug === headerSlug) ?? searched[0];
  const rest = featured ? searched.filter((a) => a.slug !== featured.slug) : [];

  const totalPages = Math.max(1, Math.ceil(rest.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = rest.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  /* ریل‌های کشف — محدود به دستهٔ فعال تا معنای یکسان داشته باشند */
  const popular = useMemo(() => [...items].sort((a, b) => b.views - a.views).slice(0, 5), [items]);
  const newest = useMemo(
    () =>
      [...items]
        .sort((a, b) => (b.publishedISO || "").localeCompare(a.publishedISO || ""))
        .slice(0, 5),
    [items]
  );
  const topTags = useMemo(() => {
    const counter = new Map<string, number>();
    for (const a of items) for (const t of a.tags ?? []) counter.set(t, (counter.get(t) ?? 0) + 1);
    return [...counter.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [items]);

  const resetAll = () => {
    setQuery("");
    setTab("همه");
    setPage(1);
  };

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "مقالات" }]} />
      <PageHero pageKey="articles" />

      {/* ── داشبورد جست‌وجو — روی لبهٔ پایین هیرو شناور ── */}
      <div className="relative z-20 -mt-10">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          <div className="rounded-3xl border border-line bg-card p-4 shadow-card-hover md:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute right-4 top-1/2 size-4.5 -translate-y-1/2 text-smoke"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="جست‌وجو در مقالات آموزشی — عنوان، خلاصه یا برچسب…"
                  aria-label="جست‌وجو در مقالات آموزشی"
                  className="h-12 w-full rounded-xl border border-line bg-sand/50 pr-11 pl-10 text-sm text-ink outline-none transition focus:border-forest/50 focus:ring-2 focus:ring-forest/15"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setPage(1);
                    }}
                    aria-label="پاک کردن جست‌وجو"
                    className="absolute left-3 top-1/2 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-smoke transition hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <p className="shrink-0 rounded-full bg-forest-tint px-3.5 py-1.5 text-xs font-bold text-forest-ink md:ms-2">
                {q ? (
                  <>
                    «<b>{query}</b>» — {toFa(searched.length)} نتیجه
                  </>
                ) : (
                  <>{toFa(items.length)} مقاله در «{tab}»</>
                )}
              </p>
            </div>

            {/* ── نوار آمار صفحه ── */}
            {stats ? (
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 lg:grid-cols-4">
                <ArticleStatTile icon={BookOpen} value={toFa(stats.articles)} label="مقالهٔ آموزشی" />
                <ArticleStatTile icon={Eye} value={faNumber(stats.views)} label="مجموع بازدید" />
                <ArticleStatTile icon={Clock} value={`${toFa(stats.readTime)} دقیقه`} label="میانگین مطالعه" />
                <ArticleStatTile icon={Layers} value={toFa(stats.categories)} label="دستهٔ موضوعی" />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8 pb-14">
        {/* ── دسته‌بندی‌ها با شمارنده ── */}
        <ArticleCategoryRail
          value={tab}
          options={options}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          total={stats?.articles ?? items.length}
        />

        {/* ── کارت ویژه — لنگر بصری صفحه ── */}
        <div className="mt-6">
          {isLoading ? (
            <div className="h-[380px] rounded-3xl skeleton-fa md:h-[420px]" />
          ) : featured ? (
            <ArticleFeaturedCard article={featured} pinned={featured.slug === headerSlug} />
          ) : null}
        </div>

        {/* ── شبکهٔ مقاله‌ها ── */}
        <div className="mt-10">
          {/* سرصفحهٔ بخش — تیتر + توضیح */}
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="h-7 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake" />
              <h2 className="text-[22px] leading-snug text-forest-ink md:text-[26px]">
                {q ? "نتایج جست‌وجو" : "همهٔ مقالات"}
              </h2>
            </div>
            <p className="text-xs text-smoke">
              {toFa(rest.length)} مقاله در «{tab}»
            </p>
          </div>

          {isLoading ? (
            <ArticleGridSkeleton count={6} />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title="مقاله‌ای یافت نشد"
              text="عبارت جست‌وجو را تغییر دهید یا دستهٔ دیگری را انتخاب کنید."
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

        <PaginationRTL page={safePage} totalPages={totalPages} onChange={setPage} />

        {/* ── باند کشف — سه ستون کشف (پربازدید / جدید / موضوعات) ── */}
        <section className="mt-14" aria-label="کشف مقالات">
          <div className="mb-5 flex items-center gap-3">
            <span aria-hidden="true" className="h-7 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake" />
            <h2 className="text-[22px] leading-snug text-forest-ink md:text-[26px]">بیشتر بخوانید</h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {/* پربازدیدترین — با رتبه‌بندی */}
            <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
              <h3 className="mb-4 flex items-center gap-2 font-bold text-forest-ink">
                <Flame className="size-5 text-sun" aria-hidden="true" />
                پربازدیدترین
              </h3>
              <ol className="space-y-1">
                {popular.map((a, i) => (
                  <li key={a.slug}>
                    <ArticleMiniRow
                      article={a}
                      rank={i + 1}
                      rankClass={RANK_TONES[i]}
                      meta={
                        <>
                          <Eye className="size-3" aria-hidden="true" />
                          {faNumber(a.views)} بازدید
                        </>
                      }
                    />
                  </li>
                ))}
              </ol>
            </div>

            {/* جدیدترین — با تاریخ انتشار */}
            <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
              <h3 className="mb-4 flex items-center gap-2 font-bold text-forest-ink">
                <Sparkles className="size-5 text-sun" aria-hidden="true" />
                جدیدترین
              </h3>
              <ol className="space-y-1">
                {newest.map((a) => (
                  <li key={a.slug}>
                    <ArticleMiniRow
                      article={a}
                      meta={
                        <>
                          <CalendarDays className="size-3" aria-hidden="true" />
                          {a.publishedLabel}
                        </>
                      }
                    />
                  </li>
                ))}
              </ol>
            </div>

            {/* موضوعات پربحث — ورودی جست‌وجو */}
            <div className="rounded-2xl border border-line bg-card p-5 shadow-card md:col-span-2 xl:col-span-1">
              <h3 className="mb-1 flex items-center gap-2 font-bold text-forest-ink">
                <Tags className="size-5 text-sun" aria-hidden="true" />
                موضوعات پربحث
              </h3>
              <p className="mb-4 text-[11px] leading-6 text-smoke">
                روی هر موضوع بزنید تا مقاله‌های مرتبط فیلتر شود.
              </p>
              <div className="flex flex-wrap gap-2">
                {topTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setQuery(tag);
                      setPage(1);
                    }}
                    aria-pressed={query.trim() === tag}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                      query.trim() === tag
                        ? "border-forest bg-forest text-white"
                        : "border-line bg-sand/60 text-ink/75 hover:border-forest/40 hover:text-forest-ink"
                    )}
                  >
                    {tag}
                    <span className="ms-1 text-[10px] opacity-70">{toFa(count)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ── Article detail ── */
/* ── امتیازدهی به مقاله — همان الگوی امتیاز گزارش‌ها؛ gated با requireAuth ── */
function ArticleRating({ slug }: { slug: string }) {
  const { user, authHydrated, requireAuth } = useUi();
  const qc = useQueryClient();
  const [hover, setHover] = useState(0);
  const [pending, setPending] = useState<number | null>(null);

  const cacheKey = ["ratings", "article", slug, user?.name ?? null] as const;
  const { data } = useQuery({
    queryKey: cacheKey,
    queryFn: () =>
      fetch(`/api/ratings?kind=article&slug=${encodeURIComponent(slug)}`).then(
        (r) => r.json() as Promise<{ avg: number; count: number; myRating: number }>
      ),
    enabled: authHydrated,
    staleTime: 30_000,
  });

  const avg = data?.avg ?? 0;
  const count = data?.count ?? 0;
  const myRating = data?.myRating ?? 0;

  const rate = (e: React.MouseEvent, value: number) => {
    if (!requireAuth(e, "امتیاز به مقاله")) return;
    setPending(value); // optimistic fill
    fetch("/api/ratings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "article", slug, value }),
    })
      .then((r) => r.json() as Promise<{ ok: boolean; avg: number; count: number; myRating: number; error?: string }>)
      .then((d) => {
        if (d.ok) {
          toast.success("امتیاز شما ثبت شد.");
          qc.setQueryData(cacheKey, { avg: d.avg, count: d.count, myRating: d.myRating });
        } else {
          toast.error(d.error ?? "ثبت امتیاز انجام نشد.");
        }
      })
      .catch(() => toast.error("ارتباط با سرور برقرار نشد."))
      .finally(() => setPending(null));
  };

  const baseline = (pending ?? myRating) || Math.round(avg);
  const display = hover || baseline;

  return (
    <div className="rounded-xl border border-line bg-card p-4 shadow-card" aria-label="امتیاز به مقاله">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-forest-ink">
        <Star className="size-4 text-sun" aria-hidden="true" />
        به این مقاله امتیاز بدهید
      </h3>
      <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            onMouseEnter={() => setHover(v)}
            onFocus={() => setHover(v)}
            onBlur={() => setHover(0)}
            onClick={(e) => rate(e, v)}
            aria-label={`ثبت امتیاز ${toFa(v)} از ۵`}
            className="rounded p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-forest"
          >
            <Star className={cn("size-5", v <= display ? "fill-sun text-sun" : "text-smoke/40")} aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-smoke">میانگین امتیاز: {toFa(avg)} از ۵ ({toFa(count)} رأی)</p>
    </div>
  );
}

export function ArticleDetailView({ slug }: { slug: string }) {
  const [feedback, setFeedback] = useState<"yes" | "no" | null>(null);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["article", slug],
    queryFn: () => fetch(`/api/articles/${slug}`).then((r) => r.json() as Promise<{ article: Article; related: Article[]; seo?: SeoData | null }>),
  });
  // سئوی صفحه — عنوان/توضیحات/Canonical/Robots/OG + اسکیمای Article (ناوبری درون‌برنامه‌ای)
  const art = data?.article;
  // اسلاگ زندهٔ مقاله — ورود از نشانی قدیمی (ریدایرکت‌شده) → canonical و
  // نوار آدرس بی‌درنگ به نشانی نهایی اصلاح می‌شوند (encodePathSegment ضد Double Encoding)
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
  // نشانی قدیمی در نوار آدرس (لینک کش‌شده) → جایگزینی بی‌صدا با نشانی نهایی
  useEffect(() => {
    if (art && decodePathSegment(slug) !== art.slug) navigate(seoPath, { replace: true });
  }, [art, slug, seoPath]);
  const recordRecent = useRecent((s) => s.record);
  const user = useUi((s) => s.user);
  const recordArticleRead = useReading((s) => s.recordArticle);

  // Remember this article in the visitor's «بازدیدهای اخیر» trail + reading badges.
  useEffect(() => {
    if (data?.article) {
      recordRecent({
        kind: "article",
        slug: data.article.slug,
        title: data.article.title,
        image: data.article.cover,
        meta: `${data.article.category} · ${toFa(data.article.readTime)} دقیقه مطالعه`,
      });
      recordArticleRead(data.article.slug);
    }
  }, [data, recordRecent, recordArticleRead]);

  // دیدگاه‌های مقاله — same live-posting pattern as trip reports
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

  /* ── فهرست مطالب — تیترهای h2 متن مقاله پس از رندر شناسه‌گذاری می‌شوند
     (هم برای محتوای HTML ویرایشگر و هم متن سادهٔ قدیمی) ── */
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
  // برجسته‌سازی آیتم فعال فهرست هنگام اسکرول (تیترها + دیدگاه‌ها)
  useEffect(() => {
    const ids = [...toc.map((t) => t.id), "comments"];
    const onScroll = () => {
      let current = "";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 130) current = id;
      }
      setActiveId(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [toc]);

  const submitComment = async (e?: React.MouseEvent) => {
    if (e && !useUi.getState().requireAuth(e, "ثبت دیدگاه")) return;
    // نام مؤثر — فیلد نام برای کاربر لاگین‌شده فقط‌خواندنی است و نام حساب را
    // نمایش می‌دهد؛ state فقط وقتی پر می‌شود که کاربر چیزی تایپ کرده باشد.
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
      <div className="mx-auto max-w-[1200px] px-4 py-16 space-y-4">
        <div className="h-9 w-2/3 rounded skeleton-fa" />
        <div className="aspect-[16/7] rounded-2xl skeleton-fa" />
        <div className="h-64 rounded-2xl skeleton-fa" />
      </div>
    );
  }
  if (!data?.article) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-24 text-center">
        <h1 className="text-2xl text-forest-ink">مقاله یافت نشد</h1>
        <a href="/articles" className="text-forest-ink underline underline-offset-4 mt-4 inline-block">بازگشت به مقالات</a>
      </div>
    );
  }

  const a = data.article;

  /* اشتراک‌گذاری — Web Share در صورت موجود بودن، وگرنه کپی لینک */
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: a.title, url });
        return;
      } catch {
        /* لغو شد */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("لینک مقاله کپی شد.");
    } catch {
      toast.error("کپی لینک انجام نشد.");
    }
  };

  const tocItems = [...toc, { id: "comments", text: "دیدگاه‌ها" }];

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "مقالات", href: "/articles" }, { label: a.title }]} />

      {/* هیرو تمام‌عرض — تصویر کاور با روکش گرادیانی؛ بدون کاور، گرادیان جنگلی-دریایی */}
      <section className="relative h-72 overflow-hidden md:h-80">
        {a.cover ? (
          <Image src={a.cover} alt={a.title} fill priority className="object-cover" sizes="100vw" />
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(105deg, var(--color-forest) 15%, #0369a1 55%, var(--color-lake) 110%)" }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/5" />
        <div className="relative mx-auto flex h-full max-w-[1152px] flex-col justify-end gap-3 px-4 pb-8 text-white md:px-6">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-sun px-3 py-1 font-bold text-ink-on-sun">{a.category}</span>
            <span className="rounded-full bg-card px-3 py-1 font-bold text-forest">{a.level}</span>
            <span className="flex items-center gap-1 rounded-full bg-card px-3 py-1 font-bold text-forest">
              <Clock className="size-3.5" aria-hidden="true" />
              {toFa(a.readTime)} دقیقه مطالعه
            </span>
          </div>
          <h1 className="text-2xl font-black leading-snug md:text-4xl">{a.title}</h1>
          <p className="text-sm opacity-90">{a.excerpt}</p>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs opacity-95">
            <div className="flex flex-wrap gap-4">
              <span className="flex items-center gap-1">
                <Calendar className="size-3.5" aria-hidden="true" />
                {a.publishedLabel}
              </span>
              <span className="flex items-center gap-1">
                <MessageCircle className="size-3.5" aria-hidden="true" />
                {toFa(comments.length)} دیدگاه
              </span>
            </div>
            <button
              type="button"
              onClick={share}
              className="flex items-center gap-1 rounded-full border border-white/50 px-4 py-1.5 transition-colors hover:bg-white/10"
            >
              <Share2 className="size-3.5" aria-hidden="true" />
              اشتراک‌گذاری
            </button>
          </div>
        </div>
      </section>

      {/* نوار پرش سریع — متن و دیدگاه‌ها */}
      <div className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-[1152px] gap-6 overflow-x-auto px-4 py-3 text-xs text-smoke md:px-6">
          <a href="#content" className="flex shrink-0 items-center gap-1.5 transition-colors hover:text-forest">
            <FileText className="size-3.5" aria-hidden="true" />
            متن مقاله
          </a>
          <a href="#comments" className="flex shrink-0 items-center gap-1.5 transition-colors hover:text-forest">
            <MessagesSquare className="size-3.5" aria-hidden="true" />
            دیدگاه‌ها
          </a>
        </div>
      </div>

      {/* بدنهٔ دوستونه — ستون مقاله + سایدبار چسبان (فهرست مطالب و امتیاز) */}
      <div className="mx-auto grid max-w-[1152px] gap-8 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="min-w-0 space-y-8">
          {/* کارت نویسنده */}
          <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-4 shadow-card">
            <InitialsAvatar name={a.author} size={48} />
            <div>
              <div className="text-[10px] text-smoke">نویسنده</div>
              <div className="font-bold text-forest-ink">{a.author}</div>
              <div className="text-xs text-smoke">{a.authorRole}</div>
            </div>
          </div>

          {/* Body — rich HTML از ادیتور یا رندر سازگارِ متن سادهٔ قدیمی؛
              article-story-scope تیترها و نقل‌قول‌ها را مرجع‌وار می‌کند */}
          <div id="content" ref={storyRef} className="article-story-scope scroll-mt-24">
            <RichHtml
              html={a.content}
              className="text-[15px] leading-8 text-ink/90"
              plainClassName="space-y-5 text-[15px] leading-8 text-ink/90"
            />
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-2">
            {a.tags.map((t) => (
              <span key={t} className="rounded-full bg-sand px-3 py-1 text-xs text-ink/70">
                #{t}
              </span>
            ))}
          </div>

          {/* Feedback widget — بازخورد بله/خیر */}
          <div className="rounded-xl border border-line bg-card p-5 text-center">
          <p className="font-bold text-[15px]">آیا این مقاله برای شما مفید بود؟</p>
          <div className="flex items-center justify-center gap-3 mt-4">
            <button
              onClick={() => {
                setFeedback("yes");
                toast.success("سپاس از بازخورد شما!");
              }}
              className={cn(
                "inline-flex items-center gap-2 h-11 px-6 rounded-xl border font-bold text-sm transition-colors",
                feedback === "yes" ? "bg-ok-tint border-ok/40 text-ok" : "border-line hover:border-ok hover:text-ok"
              )}
            >
              <ThumbsUp className="size-4" aria-hidden="true" />
              بله
            </button>
            <button
              onClick={() => {
                setFeedback("no");
                toast.success("نظر شما ثبت شد؛ محتوای مقالات را بهبود می‌دهیم.");
              }}
              className={cn(
                "inline-flex items-center gap-2 h-11 px-6 rounded-xl border font-bold text-sm transition-colors",
                feedback === "no" ? "bg-bad-tint border-bad/40 text-bad" : "border-line hover:border-bad hover:text-bad"
              )}
            >
              <ThumbsDown className="size-4" aria-hidden="true" />
              خیر
            </button>
          </div>
        </div>

        {/* Comments (دیدگاه‌ها) */}
        <section id="comments" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-black text-forest">دیدگاه‌ها ({toFa(comments.length)})</h2>
        <div className="space-y-3 mb-6">
          {comments.length === 0 && (
            <p className="text-smoke text-sm bg-card border border-dashed border-line rounded-xl p-5 text-center">
              هنوز دیدگاهی ثبت نشده؛ نخستین نفر باشید.
            </p>
          )}
          {comments.map((c) => (
            <div key={c.id} className="bg-card rounded-xl border border-line p-4 flex gap-3">
              <InitialsAvatar name={c.name} size={40} src={c.avatar} />
              <div className="flex-1">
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
                <p className="text-sm leading-7 mt-1 text-ink/85">{c.body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="bg-card rounded-2xl border border-line p-5">
          <h3 className="font-bold mb-3">دیدگاه خود را بنویسید...</h3>
          {user ? (
            <div className="grid sm:grid-cols-[260px_1fr] gap-3">
              <div className="flex items-center gap-2">
                {/* عکس پروفایل کنار نام کاربر — عین کارت دیدگاه‌ها */}
                <InitialsAvatar name={user.name} size={40} src={session?.avatar} />
                <Input value={name || user.name} onChange={(e) => setName(e.target.value)} placeholder="نام شما" className="h-11 bg-sand/60 flex-1 min-w-0" aria-label="نام شما" readOnly tabIndex={-1} />
              </div>
              <div className="flex gap-2">
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="متن دیدگاه…" className="min-h-11 h-11 py-2.5 resize-none" aria-label="متن دیدگاه" />
                <Button onClick={(e) => submitComment(e)} disabled={sending} className="h-11 px-5 bg-forest hover:bg-forest-deep shrink-0" aria-label="ارسال دیدگاه">
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                </Button>
              </div>
            </div>
          ) : (
            <button
              onClick={(e) => useUi.getState().requireAuth(e, "ثبت دیدگاه")}
              className="w-full rounded-xl border border-dashed border-forest/35 bg-forest-tint/50 hover:bg-forest-tint transition-colors p-4 text-center text-sm font-bold text-forest-ink"
            >
              برای ثبت دیدگاه، ابتدا وارد حساب خود شوید
            </button>
          )}
        </div>
        </section>
        </article>

        {/* سایدبار چسبان — فهرست مطالب + امتیازدهی */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-line bg-card p-4 shadow-card">
            <h3 className="mb-3 flex items-center gap-1.5 font-black text-forest">
              <ListTree className="size-4" aria-hidden="true" />
              فهرست مطالب
            </h3>
            <nav className="space-y-1 text-xs" aria-label="فهرست مطالب مقاله">
              {tocItems.map((t, i) => (
                <a
                  key={t.id}
                  href={`#${t.id}`}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-2 transition-colors",
                    activeId === t.id ? "bg-forest-tint font-bold text-forest" : "text-smoke hover:bg-sand hover:text-forest"
                  )}
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-sand text-[10px] font-bold text-ink/70">
                    {toFa(i + 1)}
                  </span>
                  {t.text}
                </a>
              ))}
            </nav>
          </div>
          <ArticleRating slug={a.slug} />
        </aside>
      </div>

      {/* Related */}
      <div className="mx-auto max-w-[1152px] px-4 pb-14 md:px-6">
        <h2 className="mb-5 text-xl font-black text-forest">مقالات مرتبط</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {data.related.map((rel) => (
            <ArticleCard key={rel.slug} article={rel} />
          ))}
        </div>
      </div>
    </div>
  );
}
