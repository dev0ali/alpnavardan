"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft } from "lucide-react";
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
import { ICON_MAP } from "@/lib/category-icons";
import { toFa } from "@/lib/fa";
import type { ProgramListResponse } from "@/lib/types";

const DIFFICULTIES = ["همه سطوح", "آسان", "متوسط", "دشوار", "دشوار-فنی"];
const PROVINCES = ["همه استان‌ها", "تهران", "مازندران", "اردبیل", "همدان", "کرمان", "لرستان", "چهارمحال و بختیاری"];

/** نمای فهرست — پیش‌فرض «پیش‌رو» (لغوشده/پایان‌یافته حذف)، «همه» = بدون فیلتر وضعیت */
const SCOPES = [
  { label: "برنامه‌های پیش‌رو", value: "upcoming" },
  { label: "همه برنامه‌ها", value: "all" },
] as const;
type ScopeValue = (typeof SCOPES)[number]["value"];

interface CategoryResp {
  categories: { name: string; icon: string; count: number }[];
}

export function ProgramsListView() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("همه");
  const [difficulty, setDifficulty] = useState("همه سطوح");
  const [province, setProvince] = useState("همه استان‌ها");
  const [scope, setScope] = useState<ScopeValue>("upcoming");
  const [page, setPage] = useState(1);

  /** دسته‌های مدیریت‌شدهٔ پنل — ادمین هر دسته‌ای بسازد اینجا با آیکونش ظاهر می‌شود */
  const { data: catData } = useQuery({
    queryKey: ["categories", "programs"],
    queryFn: () => fetch("/api/categories/programs").then((r) => r.json() as Promise<CategoryResp>),
  });

  const catOptions: FilterChipOption[] = useMemo(() => {
    const managed = (catData?.categories ?? []).map((c) => ({ value: c.name, Icon: c.icon ? ICON_MAP[c.icon] : undefined }));
    return [{ value: "همه" }, ...managed];
  }, [catData]);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (category !== "همه") p.set("category", category);
    if (difficulty !== "همه سطوح") p.set("difficulty", difficulty);
    if (province !== "همه استان‌ها") p.set("province", province);
    p.set("scope", scope);
    p.set("sort", "newest");
    p.set("page", String(page));
    p.set("pageSize", "6");
    return p.toString();
  }, [q, category, difficulty, province, scope, page]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["programs", params],
    queryFn: () => fetch(`/api/programs?${params}`).then((r) => r.json() as Promise<ProgramListResponse>),
  });

  const activeChips = [
    category !== "همه" && { key: "cat", label: category, onRemove: () => setCategory("همه") },
    difficulty !== "همه سطوح" && { key: "diff", label: `سختی: ${difficulty}`, onRemove: () => setDifficulty("همه سطوح") },
    province !== "همه استان‌ها" && { key: "prov", label: province, onRemove: () => setProvince("همه استان‌ها") },
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  const clearAll = () => {
    setCategory("همه");
    setDifficulty("همه سطوح");
    setProvince("همه استان‌ها");
    setScope("upcoming");
    setQ("");
    setPage(1);
  };

  const scopeLabel = SCOPES.find((s) => s.value === scope)?.label ?? SCOPES[0].label;

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="programs" overlap="sm" breadcrumbItems={[HOME_CRUMB, { label: "برنامه‌ها" }]} />

      {/* ── باکس یکپارچهٔ زیر هیرو — تب‌های دامنه/دسته + جست‌وجو و فیلتر ── */}
      <UnderHeroBox
        liftClassName="-mt-10 md:-mt-12"
        toolbar={
          <>
            <FilterChipRow
              value={scopeLabel}
              options={SCOPES.map((s) => ({ value: s.label }))}
              onChange={(v) => {
                setScope((SCOPES.find((s) => s.label === v)?.value ?? "upcoming") as ScopeValue);
                setPage(1);
              }}
              label="نوع نمایش"
            />
            <span className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
            <FilterChipRow
              value={category}
              options={catOptions}
              onChange={(v) => {
                setCategory(v);
                setPage(1);
              }}
              label="دسته‌بندی برنامه‌ها"
            />
          </>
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

              <Select
                dir="rtl"
                value={province}
                onValueChange={(v) => {
                  setProvince(v);
                  setPage(1);
                }}
              >
                <SelectTrigger
                  className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none data-[size=default]:h-11 sm:w-44"
                  aria-label="استان"
                >
                  <SelectValue placeholder="استان" />
                </SelectTrigger>
                <SelectContent>
                  {PROVINCES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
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
