"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, FileText, Flame, Sparkles, ThumbsUp, ThumbsDown, Send, Loader2, MessagesSquare } from "lucide-react";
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

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "مقالات", href: "/articles" }, { label: a.title }]} />

      <header className="mx-auto max-w-[820px] px-4 md:px-6 pt-4 text-center">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="rounded-full bg-forest-tint text-forest-ink px-3 py-1 text-xs font-bold">{a.category}</span>
          <span className="text-xs text-smoke">{a.level}</span>
        </div>
        <h1 className="text-[28px] md:text-[38px] text-forest-ink leading-snug">{a.title}</h1>
        <p className="text-sm text-smoke mt-3 flex flex-wrap items-center justify-center gap-x-2.5">
          <b className="text-ink">{a.author}</b>
          <span className="opacity-40">|</span>
          {a.authorRole}
          <span className="opacity-40">|</span>
          {a.publishedLabel}
          <span className="opacity-40">|</span>
          {toFa(a.readTime)} دقیقه مطالعه
        </p>
      </header>

      {/* تصویر شاخص — وقتی مقاله کاور ندارد رندر نشود (src خالی خطای کنسول می‌سازد) */}
      {a.cover ? (
        <div className="mx-auto max-w-[1100px] px-4 md:px-6 mt-8">
          <div className="relative aspect-[16/7] rounded-2xl overflow-hidden shadow-card">
            <img src={a.cover} alt={a.title} className="absolute inset-0 w-full h-full object-cover" />
          </div>
        </div>
      ) : null}

      {/* Body — rich HTML از ادیتور یا رندر سازگارِ متن سادهٔ قدیمی */}
      <RichHtml
        html={a.content}
        className="mx-auto max-w-[720px] px-4 md:px-6 mt-10 text-[15.5px] leading-9 text-ink/90 text-right"
        plainClassName="mx-auto max-w-[720px] px-4 md:px-6 mt-10 space-y-5 text-[15.5px] leading-9 text-ink/90 text-right"
      />

      {/* Tags */}
      <div className="mx-auto max-w-[720px] px-4 md:px-6 mt-8 flex flex-wrap gap-2">
        {a.tags.map((t) => (
          <span key={t} className="rounded-full bg-sand text-ink/75 px-3.5 py-1 text-[13px]">
            #{t}
          </span>
        ))}
      </div>

      {/* Feedback widget */}
      <div className="mx-auto max-w-[720px] px-4 md:px-6 mt-8">
        <div className="bg-card rounded-2xl border border-line p-5 text-center">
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
              <ThumbsUp className="size-4" />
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
              <ThumbsDown className="size-4" />
              خیر
            </button>
          </div>
        </div>
      </div>

      {/* Comments (دیدگاه‌ها) */}
      <div className="mx-auto max-w-[820px] px-4 md:px-6 mt-12">
        <h2 className="text-2xl text-forest-ink mb-5 flex items-center gap-2">
          <MessagesSquare className="size-5 text-sun" />
          دیدگاه‌ها ({toFa(comments.length)})
        </h2>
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
      </div>

      {/* Related */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 mt-12">
        <h2 className="text-2xl text-forest-ink mb-5">مقالات مرتبط</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {data.related.map((rel) => (
            <ArticleCard key={rel.slug} article={rel} />
          ))}
        </div>
      </div>
    </div>
  );
}
