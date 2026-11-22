"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, CalendarDays, ChevronLeft, GraduationCap, SlidersHorizontal } from "lucide-react";
import { ProgramCard } from "@/components/site/cards";
import { AppLink } from "@/components/site/app-link";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import {
  ActiveChips,
  EmptyState,
  PaginationRTL,
  GridSkeleton,
} from "@/components/site/ui-bits";
import { FilterChipRow, type FilterChipOption } from "@/components/site/filter-chip-row";
import { UnderHeroBox, UnderHeroSearch } from "@/components/site/under-hero";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isEducationalCategory, orderProgramCategories } from "@/lib/admin-ui-helpers";
import { ICON_MAP } from "@/lib/category-icons";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { ProgramListResponse } from "@/lib/types";

const DIFFICULTIES = ["همه سطوح", "آسان", "متوسط", "دشوار", "دشوار-فنی"];

/** دسته‌بندی/ترتیب برنامه‌ها — جایگزین فیلتر استان (خواستهٔ کاربر):
 *  دو مرتب‌سازی زمانی + دو حالت وضعیت ثبت‌نام؛ با آیکون فلش بالا-پایین
 *  هم‌الگوی فیلتر «ترتیب» باکس قله‌ها. */
const PROGRAM_SORTS = [
  { value: "newest", label: "جدیدترین" },
  { value: "oldest", label: "قدیمی‌ترین" },
  { value: "open", label: "در حال ثبت‌نام" },
  { value: "soon", label: "به‌زودی" },
] as const;
type ProgramSort = (typeof PROGRAM_SORTS)[number]["value"];

/** نمای فهرست — چیدمان: ابتدا «همه برنامه‌ها»، سپس «برنامه‌های پیش‌رو» (پیش‌فرض فعال) */
const SCOPES = [
  { label: "همه برنامه‌ها", value: "all" },
  { label: "برنامه‌های پیش‌رو", value: "upcoming" },
] as const;
type ScopeValue = (typeof SCOPES)[number]["value"];

interface CategoryResp {
  categories: { name: string; icon: string; count: number }[];
}

export function ProgramsListView() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("همه");
  const [difficulty, setDifficulty] = useState("همه سطوح");
  const [sort, setSort] = useState<ProgramSort>("newest");
  const [scope, setScope] = useState<ScopeValue>("upcoming");
  const [page, setPage] = useState(1);

  /** دسته‌های مدیریت‌شدهٔ پنل — ادمین هر دسته‌ای بسازد اینجا با آیکونش ظاهر می‌شود */
  const { data: catData } = useQuery({
    queryKey: ["categories", "programs"],
    queryFn: () => fetch("/api/categories/programs").then((r) => r.json() as Promise<CategoryResp>),
  });

  const catOptions: FilterChipOption[] = useMemo(() => {
    const managed = orderProgramCategories(catData?.categories ?? []).map((c) => ({
      value: c.name,
      Icon: (c.icon ? ICON_MAP[c.icon] : undefined) ?? (isEducationalCategory(c.name) ? GraduationCap : undefined),
    }));
    return [{ value: "همه" }, ...managed];
  }, [catData]);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (category !== "همه") p.set("category", category);
    if (difficulty !== "همه سطوح") p.set("difficulty", difficulty);
    p.set("scope", scope);
    p.set("sort", sort);
    p.set("page", String(page));
    p.set("pageSize", "6");
    return p.toString();
  }, [q, category, difficulty, scope, sort, page]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["programs", params],
    queryFn: () => fetch(`/api/programs?${params}`).then((r) => r.json() as Promise<ProgramListResponse>),
  });

  const activeChips = [
    category !== "همه" && { key: "cat", label: category, onRemove: () => setCategory("همه") },
    difficulty !== "همه سطوح" && { key: "diff", label: `سختی: ${difficulty}`, onRemove: () => setDifficulty("همه سطوح") },
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  const clearAll = () => {
    setCategory("همه");
    setDifficulty("همه سطوح");
    setSort("newest");
    setScope("upcoming");
    setQ("");
    setPage(1);
  };

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="programs" overlap="sm" breadcrumbItems={[HOME_CRUMB, { label: "برنامه‌ها" }]} />

      {/* ── باکس یکپارچهٔ زیر هیرو — سوییچر بازه زمانی (جدا) + ردیف فیلتر دسته‌ها + جست‌وجو ── */}
      <UnderHeroBox
        liftClassName="-mt-10 md:-mt-12"
        toolbar={
          <div className="flex w-full flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="نمای زمانی برنامه‌ها"
              className="inline-flex shrink-0 items-center rounded-full border border-line bg-sand/75 p-1"
            >
              {SCOPES.map((s) => {
                const active = scope === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setScope(s.value);
                      setPage(1);
                    }}
                    className={cn(
                      "inline-flex h-8 items-center rounded-full px-3.5 text-xs font-bold transition-all sm:text-[13px]",
                      /* آبیِ روشنِ هم‌رنگ چیپ‌های فیلتر (خواستهٔ کاربر — قبلاً سرمه‌ای بود) */
                      active
                        ? "bg-[#0284c7] text-white shadow-sm hover:bg-[#0270b0]"
                        : "text-smoke hover:text-forest-ink"
                    )}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <span className="hidden h-7 w-px shrink-0 bg-line md:block" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-sand/75 px-3 text-xs font-extrabold text-forest-ink">
                <SlidersHorizontal className="size-3.5 text-[#0284c7]" aria-hidden="true" />
                فیلتر:
              </span>
              <FilterChipRow
                value={category}
                options={catOptions}
                onChange={(v) => {
                  setCategory(v);
                  setPage(1);
                }}
                label="فیلتر دسته‌بندی برنامه‌ها"
              />
            </div>
          </div>
        }
        filters={
          <>
            <UnderHeroSearch
              value={q}
              onChange={(v) => {
                setQ(v);
                setPage(1);
              }}
              placeholder="جستجوی برنامه، قله یا استان…"
              label="جستجوی برنامه"
            />

            <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
              <Select
                dir="rtl"
                value={difficulty}
                onValueChange={(v) => {
                  setDifficulty(v);
                  setPage(1);
                }}
              >
                <SelectTrigger
                  className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none data-[size=default]:h-11 sm:w-40"
                  aria-label="درجه سختی"
                >
                  <SelectValue placeholder="سختی" />
                </SelectTrigger>
                <SelectContent>
                  {DIFFICULTIES.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* دسته‌بندی/ترتیب — جایگزین فیلتر استان؛ آیکون فلش بالا-پایین
                  هم‌الگوی فیلتر «ترتیب» باکس قله‌ها (خواستهٔ کاربر) */}
              <Select
                dir="rtl"
                value={sort}
                onValueChange={(v) => {
                  setSort(v as ProgramSort);
                  setPage(1);
                }}
              >
                <SelectTrigger
                  className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none data-[size=default]:h-11 sm:w-44"
                  aria-label={`دسته‌بندی برنامه‌ها: ${PROGRAM_SORTS.find((o) => o.value === sort)?.label ?? ""}`}
                >
                  <ArrowUpDown className="size-4 shrink-0 text-smoke" aria-hidden="true" />
                  <SelectValue placeholder="دسته‌بندی" />
                </SelectTrigger>
                <SelectContent>
                  {PROGRAM_SORTS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {activeChips.length > 0 && (
              <div className="w-full border-t border-line pt-3">
                <ActiveChips chips={activeChips} onClearAll={clearAll} />
              </div>
            )}
          </>
        }
      />

      {/* ── نوار تقویم — الگوی مرجع wanderlust-report-card؛ فاصله تا باکس زیر هیرو
          دقیقاً مثل نوار نقشهٔ صفحهٔ قله‌ها (pt-10)؛ کلیک → تقویم برنامه سفر ── */}
      <div className="mx-auto max-w-[1200px] px-4 pt-10 md:px-6">
        <AppLink
          href="/programs/calendar"
          className="group flex items-center gap-4 rounded-3xl border border-line bg-card px-5 py-4 shadow-panel transition-colors duration-300 hover:border-sky-brand/40 hover:bg-forest-tint/60"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-brand text-white">
            <CalendarDays className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-forest-ink">تقویم برنامه سفرها</span>
            <span className="block text-xs text-smoke">
              همه برنامه‌های صعود و طبیعت‌گردی را روی تقویم ببینید
            </span>
          </span>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest-tint text-sky-brand transition-transform duration-300 group-hover:-translate-x-1">
            <ChevronLeft className="size-5" aria-hidden="true" />
          </span>
        </AppLink>
      </div>

      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        {/* Result count */}
        <p className="mb-4 mt-8 text-sm text-smoke">
          {isLoading ? "در حال جستجو…" : `${toFa(data?.total ?? 0)} برنامه یافت شد`}
          {isFetching && !isLoading ? " — به‌روزرسانی…" : ""}
        </p>

        {/* Grid */}
        {isLoading ? (
          <GridSkeleton count={6} />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            title="برنامه‌ای یافت نشد"
            text="فیلترها را تغییر دهید یا بازه زمانی دیگری را امتحان کنید."
            actionLabel="حذف فیلترها"
            onAction={clearAll}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(data?.items ?? []).map((p) => (
              <ProgramCard key={p.id} program={p} />
            ))}
          </div>
        )}

        <PaginationRTL page={data?.page ?? 1} totalPages={Math.max(1, data?.totalPages ?? 1)} onChange={setPage} alwaysShow />
      </div>
    </div>
  );
}
