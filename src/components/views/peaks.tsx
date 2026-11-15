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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Map,
  Route,
} from "lucide-react";
import { PeakCard } from "@/components/site/cards";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { AppLink } from "@/components/site/app-link";
import { PageHero } from "./view-helpers";
import { EmptyState, GridSkeleton, ActiveChips } from "@/components/site/ui-bits";
import {
  UnderHeroBox,
  UnderHeroSearch,
  type UnderHeroStat,
} from "@/components/site/under-hero";
import { IranMap, PeakTable } from "@/components/site/iran-map";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { Peak } from "@/lib/types";

/** تعداد قله‌های هر صفحه — ۳ کارت در هر ردیف × ۲ ردیف */
const PAGE_SIZE = 6;

const SORT_OPTIONS = [
  { value: "height-desc", label: "بلندترین قله" },
  { value: "height-asc", label: "کم ارتفاع ترین" },
  { value: "name", label: "الفبایی" },
  { value: "programs", label: "بیشترین برنامه" },
] as const;

type SortKey = (typeof SORT_OPTIONS)[number]["value"];

/* ── باکس یکپارچهٔ زیر هیرو — آمار + جستجو و فیلتر در یک کارت واحد
      (الگوی مرجع: چهار خانهٔ آمار با خط‌های جداکننده، سپس نوار فیلتر با
      ورودی‌های قرصی‌شکل). ── */
function PeaksStatsAndFilters({
  peaks,
  provinces,
  programsCount,
  tracksCount,
  query,
  onQueryChange,
  province,
  onProvinceChange,
  sort,
  onSortChange,
  activeChips,
  onClearAll,
}: {
  peaks: Peak[];
  provinces: string[];
  programsCount: number;
  tracksCount: number;
  query: string;
  onQueryChange: (v: string) => void;
  province: string;
  onProvinceChange: (v: string) => void;
  sort: SortKey;
  onSortChange: (v: SortKey) => void;
  activeChips: { key: string; label: string; onRemove: () => void }[];
  onClearAll: () => void;
}) {
  const stats: UnderHeroStat[] = [
    { icon: Mountain, value: toFa(peaks.length), label: "قله ثبت‌شده" },
    { icon: CalendarDays, value: toFa(programsCount), label: "برنامه‌های صعود" },
    { icon: MapPinned, value: toFa(provinces.length), label: "استان" },
    { icon: Route, value: toFa(tracksCount), label: "ترک‌های مسیر ثبت‌شده" },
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

          <Select dir="rtl" value={province} onValueChange={onProvinceChange}>
            <SelectTrigger
              className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none data-[size=default]:h-11 sm:w-44"
              aria-label="فیلتر استان"
            >
              <SelectValue placeholder="همهٔ استان‌ها" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همهٔ استان‌ها</SelectItem>
              {provinces.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select dir="rtl" value={sort} onValueChange={(v) => onSortChange(v as SortKey)}>
            <SelectTrigger
              className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none data-[size=default]:h-11 sm:w-48"
              aria-label="مرتب‌سازی قله‌ها"
            >
              <ArrowUpDown className="size-4 shrink-0 text-smoke" aria-hidden="true" />
              <SelectValue placeholder="مرتب‌سازی" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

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

/* ── کشوی نقشه — کارت قرصی بزرگ با هالهٔ آبی، شمارندهٔ پویا و دکمهٔ «نمایش نقشه».
      نقشه فقط وقتی کشو باز است mount می‌شود و با هر بار باز کردن، دوباره لود
      می‌شود (کلید تازه = ریمونت کامل)؛ داخل باکس کاملاً لب‌به‌لب است. ── */
function PeaksMapDrawer({
  peaks,
}: {
  peaks: Peak[];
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
    <section className="overflow-hidden rounded-[28px] border border-line bg-card shadow-atlas-soft transition-all duration-500 hover:shadow-atlas-lift hover:ring-1 hover:ring-sky-brand/15">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="peaks-map-panel"
        className="group/map relative flex w-full cursor-pointer items-center justify-between gap-4 overflow-hidden p-4 text-right sm:p-5"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-l from-forest-tint via-card to-card"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-20 size-44 rounded-full bg-sky-brand/15 blur-3xl transition duration-700 group-hover/map:scale-125"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-l from-transparent via-sky-brand/50 to-transparent opacity-0 transition-opacity duration-500 group-hover/map:opacity-100"
        />

        {/* راست: آیکون نقشهٔ ایران داخل دایرهٔ سفید + عنوان و توضیح */}
        <span className="relative flex min-w-0 items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-card shadow-atlas-soft ring-1 ring-sky-brand/25 transition duration-500 group-hover/map:scale-105 group-hover/map:ring-sky-brand/50">
            <img src="/iran-map-blue.svg" alt="" className="size-9 object-contain" />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="h-5 w-1 shrink-0 rounded-full bg-sky-brand" aria-hidden="true" />
              <span className="block text-base font-black text-forest-ink">نقشهٔ قله‌ها</span>
            </span>
            <span className="mt-1 block truncate text-xs text-smoke">
              موقعیت {toFa(peaks.length)} قله را روی نقشهٔ ایران ببینید
            </span>
          </span>
        </span>

        {/* چپ: دکمهٔ قرصی + فلش چرخان */}
        <span className="relative inline-flex shrink-0 items-center gap-2 rounded-full bg-forest-tint px-4 py-2.5 text-xs font-bold text-forest-ink transition duration-300 group-hover/map:bg-forest group-hover/map:text-white">
          <Map className="size-4" aria-hidden="true" />
          نمایش نقشه
          <ChevronDown
            className={cn("size-4 transition duration-500", open ? "rotate-180" : "rotate-0")}
            aria-hidden="true"
          />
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
              <IranMap key={loadId} flush peaks={peaks} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** صفحه‌بندی — حتی با یک صفحه هم شمارهٔ صفحه نمایش داده می‌شود. */
function PeaksPagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (p: number) => void;
}) {
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1);
  const navBtn =
    "inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-full border border-line bg-card px-3 text-[12px] font-bold text-smoke transition-colors hover:border-lake/60 hover:text-forest-ink disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label="صفحه‌بندی قله‌ها" className="mt-7 flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="صفحهٔ قبل"
        className={navBtn}
      >
        <ChevronRight className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">قبلی</span>
      </button>
      {pages.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-label={`صفحهٔ ${toFa(n)}`}
          aria-current={n === page ? "page" : undefined}
          className={cn(
            "tabular-fa grid size-9 cursor-pointer place-items-center rounded-full text-[13px] font-bold transition-colors",
            n === page
              ? "bg-forest text-white shadow-card"
              : "border border-line bg-card text-smoke hover:border-lake/60 hover:text-forest-ink"
          )}
        >
          {toFa(n)}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pageCount}
        aria-label="صفحهٔ بعد"
        className={navBtn}
      >
        <span className="hidden sm:inline">بعدی</span>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}

const fetchPeaks = (query: string) =>
  fetch(`/api/peaks${query ? `?${query}` : ""}`).then(
    (r) =>
      r.json() as Promise<{
        items: Peak[];
        meta?: { programsCount: number; tracksCount: number };
      }>
  );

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

  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["peaks", params.toString()],
    queryFn: () => fetchPeaks(params.toString()),
  });

  /** فهرست کامل استان‌ها + آمار کلی — از همهٔ قله‌ها (بدون جستجو) */
  const { data: allData } = useQuery({
    queryKey: ["peaks", ""],
    queryFn: () => fetchPeaks(""),
  });

  const allPeaks = allData?.items ?? [];
  const provinces = useMemo(
    () => [...new Set(allPeaks.map((p) => p.province).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa")),
    [allPeaks]
  );

  const peaks = useMemo(() => {
    const list = (data?.items ?? []).filter(
      (p) => province === "all" || p.province === province
    );
    switch (sort) {
      case "height-desc":
        return [...list].sort((a, b) => b.height - a.height);
      case "height-asc":
        return [...list].sort((a, b) => a.height - b.height);
      case "name":
        return [...list].sort((a, b) => a.name.localeCompare(b.name, "fa"));
      case "programs":
        return [...list].sort((a, b) => (b.programsCount ?? 0) - (a.programsCount ?? 0));
      default:
        return list;
    }
  }, [data, province, sort]);

  const pageCount = Math.max(1, Math.ceil(peaks.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visiblePeaks = peaks.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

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
      <PageHero breadcrumbItems={[HOME_CRUMB, { label: "قله‌ها" }]} pageKey="peaks" />

      <PeaksStatsAndFilters
        peaks={allPeaks}
        provinces={provinces}
        programsCount={allData?.meta?.programsCount ?? 0}
        tracksCount={allData?.meta?.tracksCount ?? 0}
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
        {/* کشوی نقشه — بالای عنوان فهرست */}
        <PeaksMapDrawer peaks={peaks} />

        {/* فهرست قله‌ها — عنوان و سوییچ تغییر نما زیر کشوی نقشه و بالای کارت‌ها */}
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
                  : `${toFa(peaks.length)} قله یافت شد${isFetching && !isLoading ? " — به‌روزرسانی…" : ""}`}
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
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {visiblePeaks.map((p, i) => (
                  <PeakCard key={p.id} peak={p} index={i} />
                ))}
              </div>
            ) : (
              <PeakTable peaks={visiblePeaks} />
            )}
          </div>

          {/* همیشه شمارهٔ صفحه هست، حتی وقتی کمتر از ۶ قله داریم */}
          <PeaksPagination page={currentPage} pageCount={pageCount} onChange={setPage} />
        </section>

        {/* دعوت به اقدام — از فهرست قله‌ها به برنامه‌های صعود */}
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
