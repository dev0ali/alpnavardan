"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Clock, Flame, Layers, Loader2, MessagesSquare, Search, Send, Sparkles, Tags, X } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/site/ui-bits";
import {
  ArticleFeaturedCard,
  ArticleGridCard,
  ArticleMiniRow,
  ArticleStatTile,
} from "@/components/site/article-cards";
import {
  ArticleBackLink,
  ArticleByline,
  ArticleFeedback,
  ArticleHero,
  ArticleSectionTitle,
  ArticleTocRail,
  ArticleTopicChips,
  ArticleUtilityBar,
} from "@/components/site/article-story";
import { ShareBox } from "@/components/site/share-box";
import { RichHtml } from "@/components/site/rich-html";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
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
  stats?: { articles: number; readTime: number; topics: number };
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
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["articles"],
    queryFn: () => fetch(`/api/articles`).then((r) => r.json() as Promise<Payload>),
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const headerSlug = data?.headerSlug ?? "";
  const stats = data?.stats;

  // جست‌وجوی زنده روی عنوان، خلاصه، نویسنده و برچسب‌ها
  const q = query.trim().toLowerCase();
  const searched = useMemo(() => {
    if (!q) return items;
    return items.filter((a) =>
      [a.title, a.excerpt, a.author, ...(a.tags ?? [])].join(" ").toLowerCase().includes(q)
    );
  }, [items, q]);

  /* لنگر بصری صفحه: مقالهٔ پین‌شدهٔ سایت، وگرنه نخستین نتیجهٔ فهرست. */
  const featured = searched.find((a) => a.slug === headerSlug) ?? searched[0];
  const rest = featured ? searched.filter((a) => a.slug !== featured.slug) : [];

  const totalPages = Math.max(1, Math.ceil(rest.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = rest.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  /* ریل‌های کشف — پربازدیدترین و جدیدترینِ همهٔ مقالات */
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
                  <>{toFa(items.length)} مقاله</>
                )}
              </p>
            </div>

            {/* ── نوار آمار صفحه ── */}
            {stats ? (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
                <ArticleStatTile icon={BookOpen} value={toFa(stats.articles)} label="مقالهٔ آموزشی" />
                <ArticleStatTile icon={Clock} value={`${toFa(stats.readTime)} دقیقه`} label="میانگین مطالعه" />
                <ArticleStatTile icon={Layers} value={toFa(stats.topics)} label="دستهٔ موضوعی" />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8 pb-14">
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
              {toFa(rest.length)} مقاله
            </p>
          </div>

          {isLoading ? (
            <ArticleGridSkeleton count={6} />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title="مقاله‌ای یافت نشد"
              text="عبارت جست‌وجو را تغییر دهید."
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

        {/* شماره‌گذاری پایین فهرست — تا وقتی مقاله‌ای هست می‌ماند (حتی تک‌صفحه‌ای، مثل /reports)؛
            در حالت خالی (جست‌وجوی بی‌نتیجه) چیز اضافه‌ای نشان نمی‌دهیم */}
        {!isLoading && rest.length > 0 ? (
          <PaginationRTL page={safePage} totalPages={totalPages} onChange={setPage} alwaysShow />
        ) : null}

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
                          <Clock className="size-3" aria-hidden="true" />
                          {toFa(a.readTime)} دقیقه مطالعه
                        </>
                      }
                    />
                  </li>
                ))}
              </ol>
            </div>

            {/* جدیدترین — با زمان مطالعه */}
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
                          <Clock className="size-3" aria-hidden="true" />
                          {toFa(a.readTime)} دقیقه مطالعه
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
export function ArticleDetailView({ slug }: { slug: string }) {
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
        meta: `${toFa(data.article.readTime)} دقیقه مطالعه`,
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

  /* کادر متن دیدگاه — با هر خط جدید بزرگ می‌شود (اسکرول داخلی ندارد) */
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const autoGrow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };
  useEffect(() => {
    autoGrow(bodyRef.current);
  }, [body]);

  /* ── فهرست عناوین — تیترهای h2 متن مقاله پس از رندر شناسه‌گذاری می‌شوند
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
  // آستانهٔ فعال‌شدن عمداً بالاتر از بالای صفحه است: کافی است تیتر کمی از
  // وسط صفحه بالاتر رسیده باشد تا آیتم فهرست هایلایت شود.
  useEffect(() => {
    const ids = [...toc.map((t) => t.id), "comments"];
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

  const tocItems = [...toc, { id: "comments", text: "دیدگاه‌ها" }];

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "مقالات", href: "/articles" }, { label: a.title }]} />

      {/* ── هیرو ادیتوریال ── */}
      <ArticleHero article={a} commentCount={comments.length} />

      {/* ── نوار راهنمای مطالعه (چسبان) — بازگشت + موقعیت زنده ── */}
      <ArticleUtilityBar sections={tocItems} activeId={activeId} />

      {/* ── بدنهٔ دوستونه — ستون مقاله + سایدبار چسبان ── */}
      <div className="mx-auto grid max-w-[1152px] items-start gap-8 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_290px]">
        {/* ستون اصلی — «برگهٔ کاغذ»؛ عرض ستون دقیقاً اندازهٔ متن + بالشتک کارت
            است تا فاصلهٔ خالیِ چپ و راستِ متن داخل کارت برابر شود. */}
        <article className="mx-auto w-full min-w-0 max-w-[calc(68ch+5rem)] space-y-6">
          {/* برگهٔ سفیدِ خواندن — عرض متن محدود است (حدود ۶۸ کاراکتر) */}
          <div className="rounded-3xl border border-line bg-card p-6 shadow-card md:p-10">
            <div id="content" ref={storyRef} className="article-story-scope max-w-[68ch] scroll-mt-28">
              <RichHtml
                html={a.content}
                className="text-[15px] leading-8 text-ink/90"
                plainClassName="space-y-5 text-[15px] leading-8 text-ink/90"
              />
            </div>
          </div>

          <ArticleTopicChips tags={a.tags} />

          {/* باکس نویسنده — انتهای مقاله */}
          <ArticleByline article={a} />

          <ArticleFeedback slug={a.slug} />

          {/* اشتراک‌گذاری — در موبایل داخل ستون متن؛ در دسکتاپ سایدبار */}
          <div className="lg:hidden">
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
                    <InitialsAvatar name={c.name} size={40} src={c.avatar} />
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
                    <InitialsAvatar name={user.name} size={40} src={session?.avatar} />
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

        {/* ── سایدبار چسبان — فهرست عناوین + اشتراک‌گذاری (فقط دسکتاپ) ── */}
        <aside className="hidden space-y-4 lg:sticky lg:top-36 lg:block lg:self-start">
          <ArticleTocRail sections={tocItems} activeId={activeId} />
          <ShareBox
            title={a.title}
            text={`${a.title} | گروه کوهنوردی آلپ نوردان تهران`}
          />
        </aside>
      </div>

      {/* ── مقالات مرتبط ── */}
      <div className="mx-auto max-w-[1152px] px-4 pb-14 md:px-6">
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
