"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, ChevronLeft, ChevronRight, Clock, FileText, Flame, ListTree, Loader2, MessageCircle, MessagesSquare, Send, Share2, Sparkles, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { ArticleCard } from "@/components/site/cards";
import { RichHtml } from "@/components/site/rich-html";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { faNumber, toFa } from "@/lib/fa";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useRecent } from "@/lib/recent";
import { useReading } from "@/lib/reading";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { iconFor } from "@/lib/category-icons";
import type { LucideIcon } from "lucide-react";
import { OwnCommentActions, useEditWindowTicker } from "@/components/site/comment-actions";
import type { Article, CommentItem } from "@/lib/types";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { type SeoData } from "@/lib/seo";

const PAGE_SIZE = 7;

interface Payload {
  items: Article[];
  popular: Article[];
  headerSlug?: string;
  /** تب‌های دسته‌بندی با آیکون — رجیستری پنل ∪ دسته‌های واقعی (سمت سرور) */
  categories?: { name: string; icon: string }[];
}

export function ArticlesListView() {
  const [tab, setTab] = useState("همه");
  const [page, setPage] = useState(0);
  const { data, isLoading } = useQuery({
    queryKey: ["articles", tab],
    queryFn: () =>
      fetch(`/api/articles?tab=${encodeURIComponent(tab)}`).then((r) => r.json() as Promise<Payload>),
  });

  const items = data?.items ?? [];
  // تب‌ها = دسته‌های رجیستری پنل با آیکون — از پاسخ سرور می‌آیند تا با فیلترشدن فهرست کوچک نشوند
  const TABS = useMemo<{ name: string; Icon?: LucideIcon }[]>(
    () => [{ name: "همه" }, ...(data?.categories ?? []).map((c) => ({ name: c.name, Icon: iconFor(c.icon) }))],
    [data?.categories]
  );

  const headerSlug = data?.headerSlug ?? "";
  const header = headerSlug ? items.find((a) => a.slug === headerSlug) : undefined;
  // همهٔ مقاله‌ها (مقالهٔ پین‌شده همیشه اول) — ۷ تا در هر صفحه
  const ordered = header ? [header, ...items.filter((a) => a.slug !== headerSlug)] : items;

  const pageCount = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = ordered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  // جدیدترین — بر اساس تاریخ انتشار (مستقل از پین)
  const newest = [...items]
    .sort((a, b) => (b.publishedISO || "").localeCompare(a.publishedISO || ""))
    .slice(0, 5);

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "مقالات" }]} />
      <PageHero pageKey="articles" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {/* Tabs — دسته‌بندی‌ها */}
        <div className="flex gap-1 border-b border-line overflow-x-auto no-scrollbar mb-8" role="tablist" aria-label="دسته‌بندی مقالات">
          {TABS.map((t) => (
            <button
              key={t.name}
              role="tab"
              aria-selected={tab === t.name}
              onClick={() => {
                setTab(t.name);
                setPage(0);
              }}
              className={cn(
                "relative flex items-center gap-1.5 px-4 py-2.5 text-[15px] font-medium whitespace-nowrap transition-colors",
                tab === t.name ? "text-forest-ink font-bold" : "text-smoke hover:text-ink"
              )}
            >
              {t.Icon ? <t.Icon className="size-4" /> : null}
              {t.name}
              {tab === t.name && <span className="absolute bottom-0 right-2 left-2 h-[3px] rounded-full bg-forest" />}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-8 items-start">
          {/* Main — همهٔ مقاله‌ها به سبک کارت مستطیلی، زیر هم، ۷ تا در صفحه */}
          <div className="min-w-0 space-y-6 lg:order-2">
            {isLoading ? (
              <GridSkeleton count={4} />
            ) : ordered.length === 0 ? (
              <EmptyState
                title="مقاله‌ای یافت نشد"
                text="از سربرگ‌های دیگر استفاده کنید یا همه مقالات را ببینید."
                actionLabel="مشاهده همه"
                onAction={() => setTab("همه")}
              />
            ) : (
              pageItems.map((a) => (
                <ArticleCard key={a.slug} article={a} featured pinned={a.slug === headerSlug} />
              ))
            )}
          </div>

          {/* Sidebar — سمت راست مقاله‌ها: پربازدیدترین + جدیدترین */}
          <aside className="space-y-6 lg:order-1 lg:sticky lg:top-36">
            <div className="bg-card rounded-2xl border border-line shadow-card p-5">
              <h3 className="font-bold text-forest-ink flex items-center gap-2 mb-4">
                <Flame className="size-5 text-sun" />
                پربازدیدترین
              </h3>
              <ol className="space-y-4">
                {(data?.popular ?? []).map((a) => (
                  <li key={a.slug}>
                    <a href={`/articles/${a.slug}`} className="group flex items-start gap-3">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-forest-tint text-forest-ink">
                        <FileText className="size-4" />
                      </span>
                      <div>
                        <h4 className="text-sm font-normal leading-6 group-hover:text-forest-ink transition-colors line-clamp-2">
                          {a.title}
                        </h4>
                        <span className="text-xs text-smoke mt-1 block">{faNumber(a.views)} بازدید</span>
                      </div>
                    </a>
                  </li>
                ))}
              </ol>
            </div>

            <div className="bg-card rounded-2xl border border-line shadow-card p-5">
              <h3 className="font-bold text-forest-ink flex items-center gap-2 mb-4">
                <Sparkles className="size-5 text-sun" />
                جدیدترین
              </h3>
              <ol className="space-y-4">
                {newest.map((a) => (
                  <li key={a.slug}>
                    <a href={`/articles/${a.slug}`} className="group flex items-start gap-3">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-forest-tint text-forest-ink">
                        <FileText className="size-4" />
                      </span>
                      <div>
                        <h4 className="text-sm font-normal leading-6 group-hover:text-forest-ink transition-colors line-clamp-2">
                          {a.title}
                        </h4>
                        <span className="text-xs text-smoke mt-1 block">{a.publishedLabel}</span>
                      </div>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>

        {/* صفحه‌بندی — ۷ مقاله در هر صفحه، پایین کل محتوا */}
        {ordered.length > 0 && pageCount > 1 ? (
          <div className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage === 0}
              onClick={() => setPage(safePage - 1)}
              className="gap-1"
            >
              <ChevronRight className="size-4" />
              قبلی
            </Button>
            {Array.from({ length: pageCount }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPage(i)}
                aria-label={`صفحهٔ ${toFa(i + 1)}`}
                className={`grid size-9 place-items-center rounded-lg text-sm font-bold transition-colors ${
                  i === safePage ? "bg-forest text-white" : "border border-line text-smoke hover:border-forest hover:text-forest-ink"
                }`}
              >
                {toFa(i + 1)}
              </button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage(safePage + 1)}
              className="gap-1"
            >
              بعدی
              <ChevronLeft className="size-4" />
            </Button>
          </div>
        ) : null}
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
          <img src={a.cover} alt={a.title} className="absolute inset-0 h-full w-full object-cover" />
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
