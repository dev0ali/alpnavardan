"use client";

import { useQuery } from "@tanstack/react-query";
import { Bookmark, BookmarkX } from "lucide-react";
import { ProgramCard, ProgramRowCard } from "@/components/site/cards";
import { ReportGridCard } from "@/components/site/report-cards";
import { ArticleGridCard } from "@/components/site/article-cards";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { useBookmarks, useBookmarksSync } from "@/lib/bookmarks";
import { useUi } from "@/lib/store";
import { toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";
import type { Article, Program, ProgramListResponse, Report } from "@/lib/types";

/** پاسخ GET /api/bookmarks — فهرست نشان‌شده‌ها در سه دسته
 *  (items همان شکل api/programs، reportItems همان api/reports،
 *   articleItems همان api/articles تا کارت‌های مشترک بی‌تغییر کار کنند) */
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

/** وضعیت‌های مجاز در «برنامه‌های پیشنهادی» — فقط برنامه‌های قابل پیگیری؛
 *  پایان‌یافته، لغوشده و در حال اجرا پیشنهاد نمی‌شوند (خواستهٔ کاربر). */
const SUGGEST_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "به‌زودی"];

/** تیتر دسته — میلهٔ رنگی + عنوان؛ داخل خانهٔ اولین کارتِ همان دسته می‌نشیند
 *  (چیدمان جریانی: تیتر بالای کارت، نه بالای کل ردیف) */
function GroupHeading({ title }: { title: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg font-black leading-snug text-forest-ink md:text-xl">
      <span aria-hidden="true" className="h-6 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake" />
      {title}
    </h2>
  );
}

/** خانهٔ آغازگر هر دسته — تیتر بالای اولین کارت؛ بقیهٔ کارت‌های همان دسته
 *  به‌عنوان خانه‌های عادی ادامه می‌یابند تا ردیف‌ها پیوسته و بی‌جای‌خالی
 *  پر شوند (هر ردیف سه کارت، به ترتیب نشان‌زدن). */
function GroupStartCell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <GroupHeading title={title} />
      <div className="flex-1">{children}</div>
    </div>
  );
}

/**
 * علاقه‌مندی‌ها (نشان‌شده‌ها) — برنامه‌ها، گزارش سفرها و مقالاتی که عضو
 * نشان (بوکمارک) کرده است؛ همه در یک شبکهٔ جریانی پیوسته: تیتر هر دسته
 * بالای اولین کارتِ خودش و کارت‌ها ردیف به ردیف (سه کارت در هر ردیف) تا
 * جای خالی پر شود (خواستهٔ کاربر).
 * منبع دیتابیس است (memberBookmark) نه کوکی؛ مهمان‌ها اعلان ورود می‌بینند.
 */
export function FavoritesView() {
  useBookmarksSync();
  const user = useUi((s) => s.user);
  const authHydrated = useUi((s) => s.authHydrated);
  const openLogin = useUi((s) => s.openLogin);
  const slugs = useBookmarks((s) => s.slugs);
  const reportSlugs = useBookmarks((s) => s.reportSlugs);
  const articleSlugs = useBookmarks((s) => s.articleSlugs);

  const { data, isLoading } = useQuery({
    queryKey: ["bookmarks-view", user?.phone],
    queryFn: () => fetch("/api/bookmarks").then((r) => r.json() as Promise<BookmarksResponse>),
    enabled: !!user,
  });

  // پیشنهادها — فقط برنامه‌های پیش‌رو از سرور (لغوشده/پایان‌یافته حذف می‌شوند)؛
  // «در حال اجرا» هم در فیلتر suggestions کنار گذاشته می‌شود
  const { data: allData } = useQuery({
    queryKey: ["programs", "suggest-for-favorites"],
    queryFn: () => fetch("/api/programs?scope=upcoming&pageSize=24").then((r) => r.json() as Promise<ProgramListResponse>),
    enabled: !!user,
  });

  /* فهرست دادهٔ سرور + صافیِ استور — برداشتن نشان روی همین صفحه، کارت را
     همان لحظه حذف می‌کند (آپدیت خوش‌بینانهٔ استور) بدون انتظار برای refetch */
  const items = (data?.items ?? []).filter((p) => slugs.includes(p.slug));
  const reportItems = (data?.reportItems ?? []).filter((r) => reportSlugs.includes(r.slug));
  const articleItems = (data?.articleItems ?? []).filter((a) => articleSlugs.includes(a.slug));
  const totalCount = items.length + reportItems.length + articleItems.length;

  // برنامه‌های پیشنهادی — وضعیت‌های مجاز + بدون نشان‌های فعلی کاربر؛ دو آیتم
  const suggestions = (allData?.items ?? [])
    .filter((p) => SUGGEST_STATUSES.includes(p.status) && !slugs.includes(p.slug))
    .slice(0, 2);

  // ── تا هیدرات‌شدن نشست هنوز معلوم نیست مهمانیم یا عضو — اسکلت ──
  if (!authHydrated) {
    return (
      <div className="animate-in-fa">
        <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10">
          <GridSkeleton count={3} />
        </div>
      </div>
    );
  }

  // ── مهمان — دعوت به ورود؛ نشان‌ها فقط برای اعضا معنا دارند ──
  if (!user) {
    return (
      <div className="animate-in-fa">
        <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10">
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

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10">
        <div className="flex flex-wrap items-center gap-3 mb-8">
          <span className="size-12 rounded-2xl bg-bad-tint text-mark grid place-items-center">
            <Bookmark className="size-6 fill-mark" />
          </span>
          <div>
            <h1 className="text-[28px] md:text-[34px] text-forest-ink leading-snug">علاقه‌مندی‌های من</h1>
            <p className="text-smoke text-sm mt-0.5">
              {totalCount === 0
                ? "با زدن نشان روی کارت برنامه‌ها، گزارش سفرها و مقالات، آن‌ها را برای بعد ذخیره کنید."
                : `${toFa(totalCount)} مورد ذخیره شده`}
            </p>
          </div>
        </div>

        {isLoading ? (
          <GridSkeleton count={3} />
        ) : totalCount === 0 ? (
          <EmptyState
            title="هنوز چیزی نشان نکرده‌اید"
            text="در فهرست برنامه‌ها، گزارش سفرها و مقالات، نشان بوکمارک روی کارت‌ها را بزنید تا اینجا جمع شوند."
            actionLabel="مشاهده برنامه‌ها"
            onAction={() => navigate("/programs")}
          />
        ) : (
          <>
            {/* ── جریان پیوستهٔ کارت‌ها — هر سه دسته در یک شبکه؛ تیتر هر دسته
                  بالای اولین کارتِ خودش می‌نشیند و کارت‌ها ردیف به ردیف (هر
                  ردیف تا سه کارت) جای خالی را پر می‌کنند ── */}
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.length > 0 ? (
                <GroupStartCell title="برنامه‌ها">
                  <ProgramCard program={items[0]} />
                </GroupStartCell>
              ) : null}
              {items.slice(1).map((p) => (
                <ProgramCard key={p.id} program={p} />
              ))}

              {reportItems.length > 0 ? (
                <GroupStartCell title="گزارش سفرها">
                  <ReportGridCard report={reportItems[0]} />
                </GroupStartCell>
              ) : null}
              {reportItems.slice(1).map((r) => (
                <ReportGridCard key={r.slug} report={r} />
              ))}

              {articleItems.length > 0 ? (
                <GroupStartCell title="مقالات">
                  <ArticleGridCard article={articleItems[0]} />
                </GroupStartCell>
              ) : null}
              {articleItems.slice(1).map((a) => (
                <ArticleGridCard key={a.slug} article={a} />
              ))}
            </div>

            {/* Remove-all shortcut strip */}
            <div className="mt-8 bg-card rounded-2xl border border-line p-5 flex flex-wrap items-center gap-4">
              <BookmarkX className="size-5 text-smoke" />
              <p className="text-sm text-smoke flex-1 min-w-[200px]">
                می‌خواهید فهرست را خالی کنید؟ همهٔ نشان‌ها یک‌جا پاک می‌شوند.
              </p>
              <button
                onClick={() => void useBookmarks.getState().clearAll()}
                className="text-sm font-bold text-bad hover:underline underline-offset-4"
              >
                پاک کردن همه نشان‌ها
              </button>
            </div>

            {/* برنامه‌های پیشنهادی — همان کارت افقی «اعزام‌های ماه» زیر تقویم
                (کامپوننت مشترک ProgramRowCard)؛ دو آیتم در هر ردیف */}
            {suggestions.length > 0 && (
              <div className="mt-10">
                <h2 className="text-xl text-forest-ink mb-4">برنامه‌های پیشنهادی</h2>
                <div className="grid gap-3 lg:grid-cols-2">
                  {suggestions.map((p) => (
                    <ProgramRowCard key={p.id} program={p} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
