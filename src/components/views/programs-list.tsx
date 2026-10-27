"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ProgramCard } from "@/components/site/cards";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { SectionHeaderlessHero } from "./view-helpers";
import {
  ActiveChips,
  EmptyState,
  PaginationRTL,
  GridSkeleton,
} from "@/components/site/ui-bits";
import { FilterChipRow, type FilterChipOption } from "@/components/site/filter-chip-row";
import { ICON_MAP } from "@/lib/category-icons";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { ProgramListResponse } from "@/lib/types";

const DIFFICULTIES = ["همه سطوح", "آسان", "متوسط", "دشوار", "فنی"];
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
  const [sheetOpen, setSheetOpen] = useState(false);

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

  const filtersBody = (
    <div className="flex flex-wrap items-center gap-2">
      <FilterChipRow
        value={scopeLabel}
        options={SCOPES.map((s) => ({ value: s.label }))}
        onChange={(v) => {
          setScope((SCOPES.find((s) => s.label === v)?.value ?? "upcoming") as ScopeValue);
          setPage(1);
        }}
        label="نوع نمایش"
      />
      <span className="hidden h-7 w-px bg-line lg:block" aria-hidden="true" />
      <FilterChipRow
        value={category}
        options={catOptions}
        onChange={(v) => {
          setCategory(v);
          setPage(1);
        }}
        label="دسته‌بندی برنامه‌ها"
      />
      <div className="grid w-full grid-cols-2 gap-2 lg:ms-auto lg:flex lg:w-auto">
        <Select dir="rtl" value={difficulty} onValueChange={(v) => { setDifficulty(v); setPage(1); }}>
          <SelectTrigger className="h-10 w-full rounded-full bg-card px-4 dark:bg-card lg:w-36" aria-label="درجه سختی">
            <SelectValue placeholder="سختی" />
          </SelectTrigger>
          <SelectContent>
            {DIFFICULTIES.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select dir="rtl" value={province} onValueChange={(v) => { setProvince(v); setPage(1); }}>
          <SelectTrigger className="h-10 w-full rounded-full bg-card px-4 dark:bg-card lg:w-44" aria-label="استان">
            <SelectValue placeholder="استان" />
          </SelectTrigger>
          <SelectContent>
            {PROVINCES.map((p) => (
              <SelectItem key={p} value={p}>{p}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "برنامه‌ها" }]} />
      <SectionHeaderlessHero title="برنامه‌های صعود" subtitle="با ما قله‌های ایران را فتح کنید" imageKey="programsHero" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        {/* Search + mobile filter toggle */}
        <div className="flex gap-3 -mt-8 relative z-10">
          <div className="relative flex-1">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 size-4.5 text-smoke" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="جستجوی برنامه، قله یا استان…"
              className="h-12 pr-11 bg-card dark:bg-card text-foreground shadow-card rounded-xl"
              aria-label="جستجوی برنامه"
            />
          </div>
          <Button variant="outline" className="h-12 rounded-xl bg-card shadow-card lg:hidden" onClick={() => setSheetOpen(!sheetOpen)}>
            <SlidersHorizontal className="size-4" />
            فیلترها
          </Button>
        </div>

        {/* Filters */}
        <div className={cn("mt-4 bg-card rounded-2xl border border-line p-4", sheetOpen ? "block" : "hidden lg:block")}>
          {filtersBody}
          {activeChips.length > 0 && (
            <div className="mt-3 pt-3 border-t border-line">
              <ActiveChips
                chips={activeChips}
                onClearAll={() => {
                  clearAll();
                }}
              />
            </div>
          )}
        </div>

        {/* Result count */}
        <p className="text-sm text-smoke mt-6 mb-4">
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

        <PaginationRTL page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
      </div>
    </div>
  );
}
