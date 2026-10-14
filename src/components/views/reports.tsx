"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pin } from "lucide-react";
import { ReportCard } from "@/components/site/cards";
import { SectionHeaderlessHero } from "./view-helpers";
import { EmptyState, GridSkeleton, PaginationRTL } from "@/components/site/ui-bits";
import { FilterChipRow, type FilterChipOption } from "@/components/site/filter-chip-row";
import { iconFor } from "@/lib/category-icons";
import type { Report } from "@/lib/types";

const PAGE_SIZE = 6;

interface CategoryResp {
  categories: { name: string; icon: string; count: number }[];
}

export function ReportsListView() {
  const [tab, setTab] = useState<string>("همه");
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["reports", "list"],
    queryFn: () =>
      fetch("/api/reports").then((r) => r.json() as Promise<{ items: Report[]; headerSlug?: string }>),
  });

  const headerSlug = data?.headerSlug ?? "";
  const orderedItems = useMemo(() => {
    const items = data?.items ?? [];
    // گزارش پین‌شده — همیشه ابتدای فهرست
    if (!headerSlug) return items;
    const header = items.find((r) => r.slug === headerSlug);
    return header ? [header, ...items.filter((r) => r.slug !== headerSlug)] : items;
  }, [data?.items, headerSlug]);

  /** تب‌ها = دسته‌های مدیریت‌شدهٔ پنل (رجیستری یکپارچه) با آیکون هر دسته */
  const { data: catData } = useQuery({
    queryKey: ["categories", "reports"],
    queryFn: () => fetch("/api/categories/reports").then((r) => r.json() as Promise<CategoryResp>),
  });

  const filtered = orderedItems.filter((r) => tab === "همه" || (r.type ?? "کوهنوردی") === tab);

  /* صفحه‌بندی شماره‌دار دقیقاً مثل /programs — هر صفحه ۶ گزارش */
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const changeTab = (v: string) => {
    setTab(v);
    setPage(1);
  };

  const options: FilterChipOption[] = useMemo(() => {
    const managed = (catData?.categories ?? []).map((c) => ({ value: c.name, Icon: iconFor(c.icon) }));
    const usedTypes = new Set(orderedItems.map((r) => r.type ?? "کوهنوردی"));
    // دسته‌های واقعی خارج از رجیستری هم بدون آیکون نشان داده شوند
    const extra = [...usedTypes].filter((t) => !managed.some((m) => m.value === t));
    return [{ value: "همه" }, ...managed, ...extra.filter(Boolean).map((value) => ({ value, Icon: undefined }))];
  }, [catData, data]);

  return (
    <div className="animate-in-fa">
      <SectionHeaderlessHero
        title="گزارش سفرها"
        subtitle="روایت‌های واقعی از کوهنوردی و طبیعت‌گردی، از قلم همراهان و سرپرستان"
        imageKey="reportsHero"
      />
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8 pb-12">
        {/* B4 — نوع گزارش: تب‌های مشابه صفحه «برنامه‌ها» (FilterChipRow مشترک) */}
        <FilterChipRow
          value={tab}
          options={options}
          onChange={changeTab}
          label="نوع گزارش"
          count={filtered.length}
          countSuffix="گزارش"
        />

        <div className="mt-8">
          {isLoading ? (
            <GridSkeleton count={4} />
          ) : filtered.length === 0 ? (
            <EmptyState title="گزارشی در این دسته نیست" text="به‌زودی نخستین گزارش‌های این بخش منتشر می‌شود." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {paged.map((r) =>
                r.slug === headerSlug ? (
                  /* نشان پین — گوشهٔ راست‌بالای کارت پین‌شده (عین مقالات) */
                  <div key={r.slug} className="relative">
                    <ReportCard report={r} />
                    <span
                      className="absolute -top-2.5 right-4 z-10 grid size-7 place-items-center rounded-full bg-sun text-ink-on-sun shadow-card"
                      title="گزارش پین‌شده"
                      aria-label="گزارش پین‌شده"
                    >
                      <Pin className="size-3.5" />
                    </span>
                  </div>
                ) : (
                  <ReportCard key={r.slug} report={r} />
                )
              )}
            </div>
          )}
        </div>

        <PaginationRTL page={safePage} totalPages={totalPages} onChange={setPage} alwaysShow />
      </div>
    </div>
  );
}
