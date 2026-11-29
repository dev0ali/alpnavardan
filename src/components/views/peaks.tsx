"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutGrid,
  Table2,
  MapPinned,
  Mountain,
  CalendarDays,
  Compass,
  ArrowLeft,
  ArrowUpDown,
  ChevronLeft,
  Route,
} from "lucide-react";
import { PeakCard } from "@/components/site/cards";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { AppLink } from "@/components/site/app-link";
import { PageHero } from "./view-helpers";
import { EmptyState, GridSkeleton, ActiveChips, PaginationRTL } from "@/components/site/ui-bits";
import {
  UnderHeroBox,
  UnderHeroSearch,
  type UnderHeroStat,
} from "@/components/site/under-hero";
import { IranMap, PeakTable } from "@/components/site/iran-map";
import { FilterSelect } from "@/components/ui/filter-select";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { Peak } from "@/lib/types";

/** تعداد قله‌های هر صفحه — ۳ کارت در هر ردیف × ۲ ردیف.
 *  صفحه‌بندی سمت سرور است: با هر کلیک فقط همین تعداد از سرور می‌آید. */
const PAGE_SIZE = 6;

const SORT_OPTIONS = [
  { value: "height-desc", label: "بلندترین قله" },
  { value: "height-asc", label: "کم ارتفاع ترین" },
  { value: "name", label: "الفبایی" },
  { value: "tracks-desc", label: "بیشترین پیمایش" },
  { value: "tracks-asc", label: "کمترین پیمایش" },
] as const;

type SortKey = (typeof SORT_OPTIONS)[number]["value"];

interface PeaksMeta {
  totalPeaks: number;
  simorghCount: number;
  programsCount: number;
  tracksCount: number;
  provinces: { name: string; count: number }[];
}

interface PeaksList {
  items: Peak[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
  meta: PeaksMeta;
}

/* ── باکس یکپارچهٔ زیر هیرو — آمار + جستجو و فیلتر در یک کارت واحد ── */
function PeaksStatsAndFilters({
  meta,
  query,
  onQueryChange,
  province,
  onProvinceChange,
  sort,
  onSortChange,
  activeChips,
  onClearAll,
}: {
  meta: PeaksMeta | undefined;
  query: string;
  onQueryChange: (v: string) => void;
  province: string;
  onProvinceChange: (v: string) => void;
  sort: SortKey;
  onSortChange: (v: SortKey) => void;
  activeChips: { key: string; label: string; onRemove: () => void }[];
  onClearAll: () => void;
}) {
  const provinces = useMemo(() => (meta?.provinces ?? []).map((p) => p.name), [meta]);
  const stats: UnderHeroStat[] = [
    { icon: Mountain, value: toFa(meta?.totalPeaks ?? 0), label: "قله ثبت‌شده" },
    { icon: CalendarDays, value: toFa(meta?.programsCount ?? 0), label: "برنامه‌های صعود" },
    { icon: MapPinned, value: toFa(provinces.length), label: "استان" },
    { icon: Route, value: toFa(meta?.tracksCount ?? 0), label: "ترک‌های مسیر ثبت‌شده" },
  ];

  return (
    <UnderHeroBox
      stats={stats}
      filters={
        <>
          <UnderHeroSearch
            value={query}
            onChange={onQueryChange}
            placeholder="نام قله، استان یا رشته‌کوهستان…"
            label="جستجوی قله"
          />

          <FilterSelect
            value={province}
            onValueChange={onProvinceChange}
            placeholder="همهٔ استان‌ها"
            aria-label="فیلتر استان"
            className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none sm:w-44"
            options={[
              { value: "all", label: "همهٔ استان‌ها" },
              ...provinces.map((p) => ({ value: p, label: p })),
            ]}
          />

          <FilterSelect
            value={sort}
            onValueChange={(v) => onSortChange(v as SortKey)}
            placeholder="مرتب‌سازی"
            aria-label="مرتب‌سازی قله‌ها"
            icon={<ArrowUpDown className="size-4 shrink-0 text-smoke" aria-hidden="true" />}
            className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none sm:w-48"
            options={SORT_OPTIONS}
          />

          {activeChips.length > 0 ? (
            <div className="w-full border-t border-line pt-3">
              <ActiveChips chips={activeChips} onClearAll={onClearAll} />
            </div>
          ) : null}
        </>
      }
    />
  );
}

/* ── کشوی نقشه — داده‌ها به‌صورت تنبل و وابسته به نما از سرور می‌آیند ── */
function PeaksMapDrawer({
  meta,
  q,
  province,
}: {
  meta: PeaksMeta | undefined;
  q: string;
  province: string;
}) {
  const [open, setOpen] = useState(false);
  /** نقشه بعد از اولین باز کردن mount می‌ماند تا انیمیشن بسته شدن هم دیده شود. */
  const [mounted, setMounted] = useState(false);
  const [loadId, setLoadId] = useState(0);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setLoadId((n) => n + 1);
    setMounted(true);
    setOpen(true);
  };
  return (
    <section
      className={cn(
        "overflow-hidden rounded-3xl border bg-card shadow-panel transition-colors duration-300",
        open ? "border-sky-brand/50 ring-1 ring-sky-brand/15" : "border-line hover:border-sky-brand/40"
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="peaks-map-panel"
        className={cn(
          "group flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-right transition-colors duration-300",
          open ? "bg-forest-tint/55" : "hover:bg-forest-tint/60"
        )}
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-sky-brand/20 bg-gradient-to-br from-forest-tint to-card shadow-xs">
          <img src="/iran-map-blue.svg" alt="" className="size-7 object-contain" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-base font-extrabold text-forest-ink">نقشهٔ تعاملی قله‌ها</span>
            <span className="text-[11.5px] font-bold text-sky-brand tabular-fa">
              {toFa(meta?.totalPeaks ?? 0)} قله در {toFa(meta?.provinces.length ?? 0)} استان
              {(meta?.simorghCount ?? 0) > 0 ? ` · ${toFa(meta?.simorghCount ?? 0)} قلهٔ سیمرغی` : ""}
            </span>
          </span>
          <span className="mt-0.5 block text-xs text-smoke">
            پراکنش جغرافیایی قله‌های ایران را با تفکیک طرح سیمرغ و فیلتر ارتفاعی روی نقشه ببینید
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2.5">
          <span className="hidden rounded-xl border border-line/80 bg-card/80 px-3 py-1.5 text-xs font-bold text-forest-ink transition-colors group-hover:border-sky-brand/30 sm:inline-block">
            {open ? "بستن نقشه" : "نمایش روی نقشه"}
          </span>
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full transition-all duration-300",
              open ? "bg-forest text-white" : "bg-forest-tint text-sky-brand group-hover:-translate-x-0.5"
            )}
          >
            <ChevronLeft
              className={cn("size-5 transition-transform duration-500", open ? "-rotate-90" : "rotate-0")}
              aria-hidden="true"
            />
          </span>
        </span>
      </button>

      <div
        id="peaks-map-panel"
        className={cn(
          "grid transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden">
          {mounted ? (
            <div className="border-t border-line">
              <IranMap key={loadId} flush q={q} province={province} active={open} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function PeaksView() {
  const [q, setQ] = useState("");
  const [province, setProvince] = useState("all");
  const [sort, setSort] = useState<SortKey>("height-desc");
  const [view, setView] = useState<"grid" | "table">("grid");

  /** با تغییر هر فیلتر/مرتب‌سازی/نما، شمارهٔ صفحه خودکار به ۱ برمی‌گردد (بدون effect). */
  const filterKey = `${q}|${province}|${sort}|${view}`;
  const [pager, setPager] = useState<{ key: string; page: number }>({ key: filterKey, page: 1 });
  const page = pager.key === filterKey ? pager.page : 1;
  const setPage = (p: number) => setPager({ key: filterKey, page: p });

  const params = useMemo(() => {
    const p = new URLSearchParams({ view: "list", page: String(page), pageSize: String(PAGE_SIZE), sort });
    if (q.trim()) p.set("q", q.trim());
    if (province !== "all") p.set("province", province);
    return p.toString();
  }, [q, province, sort, page]);

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ["peaks", "list", params],
    queryFn: () =>
      fetch(`/api/peaks?${params}`).then((r) => {
        if (!r.ok) throw new Error("peaks");
        return r.json() as Promise<PeaksList>;
      }),
    staleTime: 60_000,
    // هنگام رفتن به صفحهٔ بعد، فهرست قبلی تا رسیدن پاسخ جدید می‌ماند (بدون پرش/سفید شدن صفحه)
    placeholderData: (prev) => prev,
  });

  const peaks = data?.items ?? [];
  const meta = data?.meta;
  const pages = data?.pages ?? 1;
  const total = data?.total ?? 0;

  const activeChips = [
    ...(q.trim() ? [{ key: "q", label: `جستجو: ${q.trim()}`, onRemove: () => setQ("") }] : []),
    ...(province !== "all" ? [{ key: "province", label: `استان ${province}`, onRemove: () => setProvince("all") }] : []),
  ];

  const clearAll = () => {
    setQ("");
    setProvince("all");
    setSort("height-desc");
  };

  return (
    <div className="animate-in-fa">
      <PageHero breadcrumbItems={[HOME_CRUMB, { label: "قله‌ها" }]} pageKey="peaks" overlap="peaks" />

      <PeaksStatsAndFilters
        meta={meta}
        query={q}
        onQueryChange={setQ}
        province={province}
        onProvinceChange={setProvince}
        sort={sort}
        onSortChange={setSort}
        activeChips={activeChips}
        onClearAll={clearAll}
      />

      <div className="mx-auto max-w-[1200px] px-4 pt-10 md:px-6">
        <PeaksMapDrawer meta={meta} q={q} province={province} />

        <section aria-labelledby="peaks-list-title" className="pb-4 pt-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="peaks-list-title"
                className="flex items-center gap-3 text-2xl font-black text-forest-ink"
              >
                <span aria-hidden="true" className="h-7 w-1.5 rounded-full bg-sky-brand" />
                فهرست قله‌ها
              </h2>
              <p className="mt-2 text-sm text-smoke">
                قله‌ای را انتخاب کنید تا شناسنامه، مسیرها و وضعیت هوای آن را ببینید.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span role="status" aria-live="polite" className="text-xs font-medium text-smoke">
                {isLoading
                  ? "در حال بارگذاری…"
                  : isError
                    ? "خطا در بارگذاری — دوباره تلاش کنید"
                    : `${toFa(total)} قله یافت شد${isFetching && !isLoading ? " — به‌روزرسانی…" : ""}`}
              </span>
              <div
                className="flex rounded-full border border-line bg-card p-1"
                role="group"
                aria-label="نوع نمایش فهرست"
              >
                <button
                  type="button"
                  onClick={() => setView("grid")}
                  aria-pressed={view === "grid"}
                  className={cn(
                    "grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-200",
                    view === "grid" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
                  )}
                  aria-label="نمایش شبکه‌ای"
                  title="نمایش شبکه‌ای"
                >
                  <LayoutGrid className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setView("table")}
                  aria-pressed={view === "table"}
                  className={cn(
                    "grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-200",
                    view === "table" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
                  )}
                  aria-label="نمایش جدولی"
                  title="نمایش جدولی"
                >
                  <Table2 className="size-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6">
            {isLoading ? (
              <GridSkeleton count={PAGE_SIZE} />
            ) : peaks.length === 0 ? (
              <EmptyState
                title="قله‌ای با این مشخصات یافت نشد"
                text="نام دیگری را جستجو کنید، استان یا فیلتر برنامهٔ صعود را تغییر دهید و یا همهٔ فیلترها را پاک کنید."
                actionLabel="پاک کردن فیلترها"
                onAction={clearAll}
              />
            ) : view === "grid" ? (
              <div className={cn("grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3", isFetching && "opacity-70")}>
                {peaks.map((p, i) => (
                  <PeakCard key={p.id} peak={p} index={i} />
                ))}
              </div>
            ) : (
              <div className={cn(isFetching && "opacity-70")}>
                <PeakTable peaks={peaks} />
              </div>
            )}
          </div>

          {/* شمارهٔ صفحه فقط وقتی بیش از یک صفحه داریم */}
          <PaginationRTL page={page} totalPages={pages} onChange={setPage} alwaysShow />
        </section>

        <div className="mb-12 mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-gradient-to-l from-forest-tint via-card to-card p-6 md:p-8">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-sun/15 text-sun-deep"
            >
              <Compass className="size-5.5" />
            </span>
            <div>
              <h3 className="text-[16px] font-bold text-ink md:text-[18px]">
                آمادهٔ صعود به قلهٔ بعدی هستید؟
              </h3>
              <p className="mt-0.5 text-[13px] text-smoke">
                برنامه‌های صعود گروه را بر اساس قله و تاریخ مرور کنید.
              </p>
            </div>
          </div>
          <AppLink
            href="/programs"
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-forest px-5 text-[14px] font-bold text-white shadow-card transition-colors duration-200 hover:bg-forest-deep"
          >
            مشاهدهٔ برنامه‌ها
            <ArrowLeft className="size-4" aria-hidden="true" />
          </AppLink>
        </div>
      </div>
    </div>
  );
}
