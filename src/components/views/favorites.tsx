"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bookmark, BookmarkX, BookOpen, CalendarDays, Compass, FileText, Trash2 } from "lucide-react";
import { AppLink as Link } from "@/components/site/app-link";
import { ProgramCard, ProgramRowCard } from "@/components/site/cards";
import { ReportGridCard } from "@/components/site/report-cards";
import { ArticleGridCard } from "@/components/site/article-cards";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { useBookmarks, useBookmarksSync } from "@/lib/bookmarks";
import { useUi } from "@/lib/store";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { navigate } from "@/hooks/use-hash-route";
import type { Article, Program, ProgramListResponse, Report } from "@/lib/types";

interface BookmarksResponse {
  ok?: boolean;
  slugs?: string[];
  items?: Program[];
  reportSlugs?: string[];
  reportItems?: Report[];
  articleSlugs?: string[];
  articleItems?: Article[];
  total?: number;
}

type CategoryTab = "all" | "programs" | "reports" | "articles";

const SUGGEST_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "به‌زودی"];

function SectionHeader({
  title,
  count,
  href,
  hrefLabel,
}: {
  title: string;
  count: number;
  href: string;
  hrefLabel: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-6 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake" />
        <h2 className="text-lg font-black leading-snug text-forest-ink md:text-xl">{title}</h2>
        <span className="text-xs font-semibold text-smoke tabular-fa">({toFa(count)} مورد)</span>
      </div>
      <Link
        href={href}
        className="inline-flex items-center gap-1 text-xs font-bold text-sky-brand hover:underline underline-offset-4"
      >
        {hrefLabel}
        <ArrowLeft className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * علاقه‌مندی‌ها (نشان‌شده‌ها) — برنامه‌ها، گزارش سفرها و مقالات نشان‌شده
 * با تب دسته‌بندی، تیترهای مجزا بالای هر شبکه (هم‌ترازی دقیق کارت‌ها) و حذف فضای اضافه.
 */
export function FavoritesView() {
  useBookmarksSync();
  const user = useUi((s) => s.user);
  const authHydrated = useUi((s) => s.authHydrated);
  const openLogin = useUi((s) => s.openLogin);
  const slugs = useBookmarks((s) => s.slugs);
  const reportSlugs = useBookmarks((s) => s.reportSlugs);
  const articleSlugs = useBookmarks((s) => s.articleSlugs);

  const [tab, setTab] = useState<CategoryTab>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["bookmarks-view", user?.phone],
    queryFn: () => fetch("/api/bookmarks").then((r) => r.json() as Promise<BookmarksResponse>),
    enabled: !!user,
  });

  const { data: allData } = useQuery({
    queryKey: ["programs", "suggest-for-favorites"],
    queryFn: () => fetch("/api/programs?scope=upcoming&pageSize=24").then((r) => r.json() as Promise<ProgramListResponse>),
    enabled: !!user,
  });

  const items = (data?.items ?? []).filter((p) => slugs.includes(p.slug));
  const reportItems = (data?.reportItems ?? []).filter((r) => reportSlugs.includes(r.slug));
  const articleItems = (data?.articleItems ?? []).filter((a) => articleSlugs.includes(a.slug));
  const totalCount = items.length + reportItems.length + articleItems.length;

  const suggestions = (allData?.items ?? [])
    .filter((p) => SUGGEST_STATUSES.includes(p.status) && !slugs.includes(p.slug))
    .slice(0, 2);

  const activeTab: CategoryTab =
    tab === "programs" && items.length === 0
      ? "all"
      : tab === "reports" && reportItems.length === 0
        ? "all"
        : tab === "articles" && articleItems.length === 0
          ? "all"
          : tab;

  if (!authHydrated) {
    return (
      <div className="animate-in-fa">
        <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10 pb-14">
          <GridSkeleton count={3} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="animate-in-fa">
        <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10 pb-14">
          <EmptyState
            title="برای ذخیرهٔ علاقه‌مندی‌ها وارد شوید"
            text="نشان (بوکمارک) برنامه‌ها، گزارش سفرها و مقالات به حساب کاربری شما متصل است و از هر دستگاهی در دسترس می‌ماند."
            actionLabel="ورود / ثبت‌نام"
            onAction={() => openLogin("login")}
          />
        </div>
      </div>
    );
  }

  const tabs: { id: CategoryTab; label: string; count: number; Icon: typeof Bookmark }[] = [
    { id: "all", label: "همه", count: totalCount, Icon: Bookmark },
    ...(items.length > 0 ? [{ id: "programs" as const, label: "برنامه‌ها", count: items.length, Icon: CalendarDays }] : []),
    ...(reportItems.length > 0 ? [{ id: "reports" as const, label: "گزارش سفرها", count: reportItems.length, Icon: Compass }] : []),
    ...(articleItems.length > 0 ? [{ id: "articles" as const, label: "مقالات", count: articleItems.length, Icon: BookOpen }] : []),
  ];

  const showPrograms = (activeTab === "all" || activeTab === "programs") && items.length > 0;
  const showReports = (activeTab === "all" || activeTab === "reports") && reportItems.length > 0;
  const showArticles = (activeTab === "all" || activeTab === "articles") && articleItems.length > 0;

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8 pb-14">
        {/* سرصفحهٔ یکپارچه — عنوان + شمارش + پاک‌سازی سریع */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
          <div className="flex items-center gap-3.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-bad-tint text-mark">
              <Bookmark className="size-6 fill-mark" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-[26px] md:text-[32px] font-black text-forest-ink leading-tight">
                علاقه‌مندی‌های من
              </h1>
              <p className="mt-1 text-sm text-smoke tabular-fa">
                {totalCount === 0
                  ? "برنامه‌ها، گزارش‌ها و مقالات نشان‌شده شما اینجا نمایش داده می‌شوند."
                  : [
                      `${toFa(totalCount)} مورد ذخیره‌شده`,
                      items.length > 0 ? `${toFa(items.length)} برنامه` : "",
                      reportItems.length > 0 ? `${toFa(reportItems.length)} گزارش` : "",
                      articleItems.length > 0 ? `${toFa(articleItems.length)} مقاله` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </p>
            </div>
          </div>

          {totalCount > 0 ? (
            <div className="flex items-center gap-2">
              {confirmClear ? (
                <div className="flex items-center gap-2 rounded-xl border border-bad/30 bg-bad-tint/40 px-3 py-1.5">
                  <span className="text-xs font-bold text-ink">همه پاک شوند؟</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      void useBookmarks.getState().clearAll();
                    }}
                    className="cursor-pointer rounded-lg bg-bad px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
                  >
                    بله، پاک کن
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold text-smoke hover:text-ink"
                  >
                    انصراف
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-4 text-xs font-bold text-bad transition-colors hover:border-bad/35 hover:bg-bad-tint/40 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  پاک کردن همه نشان‌ها
                </button>
              )}
            </div>
          ) : null}
        </div>

        {/* تب‌های فیلتر دسته‌بندی — نمایش وقتی بیش از یک دسته ذخیره شده */}
        {!isLoading && totalCount > 0 && tabs.length > 2 ? (
          <div
            role="tablist"
            aria-label="فیلتر علاقه‌مندی‌ها بر اساس نوع"
            className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {tabs.map(({ id, label, count, Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(id)}
                  className={cn(
                    "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border px-4 text-xs font-bold transition-colors",
                    selected
                      ? "border-forest bg-forest text-white shadow-card"
                      : "border-line bg-card text-smoke hover:border-forest/35 hover:text-forest-ink"
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {label}
                  <span className={cn("tabular-fa text-[11px]", selected ? "text-white/80" : "text-smoke")}>
                    ({toFa(count)})
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {isLoading ? (
          <div className="mt-8">
            <GridSkeleton count={3} />
          </div>
        ) : totalCount === 0 ? (
          <div className="mt-8 space-y-10">
            <div className="rounded-3xl border border-dashed border-line bg-card p-10 text-center">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-sand text-smoke">
                <BookmarkX className="size-6" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-extrabold text-forest-ink">هنوز موردی را نشان نکرده‌اید</h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-smoke">
                با زدن آیکون بوکمارک روی کارت برنامه‌ها، گزارش‌های سفر یا مقالات آموزشی، می‌توانید فهرست شخصی صعودهایتان را بسازید.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate("/programs")}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-forest px-5 text-sm font-bold text-white transition-colors hover:bg-forest-deep"
                >
                  <CalendarDays className="size-4" aria-hidden="true" />
                  مشاهده برنامه‌ها
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/articles")}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-5 text-sm font-bold text-forest-ink transition-colors hover:bg-sand/60"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  خواندن مقالات
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-10">
            {showPrograms ? (
              <section aria-label="برنامه‌های نشان‌شده">
                <SectionHeader
                  title="برنامه‌ها"
                  count={items.length}
                  href="/programs"
                  hrefLabel="همهٔ برنامه‌ها"
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((p) => (
                    <ProgramCard key={p.id} program={p} />
                  ))}
                </div>
              </section>
            ) : null}

            {showReports ? (
              <section aria-label="گزارش سفرهای نشان‌شده">
                <SectionHeader
                  title="گزارش سفرها"
                  count={reportItems.length}
                  href="/reports"
                  hrefLabel="همهٔ گزارش‌ها"
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {reportItems.map((r) => (
                    <ReportGridCard key={r.slug} report={r} />
                  ))}
                </div>
              </section>
            ) : null}

            {showArticles ? (
              <section aria-label="مقالات نشان‌شده">
                <SectionHeader
                  title="مقالات آموزشی"
                  count={articleItems.length}
                  href="/articles"
                  hrefLabel="همهٔ مقالات"
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {articleItems.map((a) => (
                    <ArticleGridCard key={a.slug} article={a} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}

        {/* برنامه‌های پیشنهادی */}
        {suggestions.length > 0 && (
          <section className="mt-12 border-t border-line pt-8" aria-label="برنامه‌های پیشنهادی">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="h-6 w-1.5 shrink-0 rounded-full bg-sun" />
                <h2 className="text-lg font-black text-forest-ink md:text-xl">برنامه‌های پیشنهادی</h2>
              </div>
              <Link href="/programs" className="inline-flex items-center gap-1 text-xs font-bold text-sky-brand hover:underline">
                تقویم و همهٔ برنامه‌ها
                <ArrowLeft className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {suggestions.map((p) => (
                <ProgramRowCard key={p.id} program={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
