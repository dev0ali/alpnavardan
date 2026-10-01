"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ReportCard } from "@/components/site/cards";
import { SectionHeaderlessHero } from "./view-helpers";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { Report } from "@/lib/types";

const REPORT_TABS = ["همه", "کوهنوردی", "طبیعت‌گردی"] as const;

export function ReportsListView() {
  const [tab, setTab] = useState<string>("همه");
  const { data, isLoading } = useQuery({
    queryKey: ["reports", "list"],
    queryFn: () => fetch("/api/reports").then((r) => r.json() as Promise<{ items: Report[] }>),
  });
  const items = (data?.items ?? []).filter((r) => tab === "همه" || (r.type ?? "کوهنوردی") === tab);

  return (
    <div className="animate-in-fa">
      <SectionHeaderlessHero
        title="گزارش سفرها"
        subtitle="روایت‌های واقعی از کوهنوردی و طبیعت‌گردی، از قلم همراهان و سرپرستان"
        imageKey="reportsHero"
      />
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {/* B4 — dual-type tabs: کوهنوردی / طبیعت‌گردی */}
        <div className="flex flex-wrap items-center gap-2 mb-6" role="tablist" aria-label="نوع گزارش">
          {REPORT_TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "h-10 rounded-full border px-5 text-sm font-bold transition-colors",
                tab === t
                  ? "bg-forest text-white border-forest shadow-card"
                  : "bg-card text-smoke border-line hover:border-forest/40 hover:text-forest-ink"
              )}
            >
              {t}
            </button>
          ))}
          <span className="text-xs text-smoke mr-1 tabular-fa">{toFa(items.length)} گزارش</span>
        </div>

        {isLoading ? (
          <GridSkeleton count={4} />
        ) : items.length === 0 ? (
          <EmptyState title="گزارشی در این دسته نیست" text="به‌زودی نخستین گزارش‌های این بخش منتشر می‌شود." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {items.map((r) => (
              <ReportCard key={r.id} report={r} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
