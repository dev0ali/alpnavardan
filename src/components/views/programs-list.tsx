"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, CalendarRange } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { ProgramCard } from "@/components/site/cards";
import { SectionHeaderlessHero } from "./view-helpers";
import { ActiveChips, EmptyState, PaginationRTL, GridSkeleton } from "@/components/site/ui-bits";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { ProgramListResponse } from "@/lib/types";

const CATEGORIES = ["همه", "صعود قله", "طبیعت‌گردی", "اردوی آموزشی", "سفر چندروزه"];
const DIFFICULTIES = ["همه سطوح", "آسان", "متوسط", "دشوار", "فنی"];
const PROVINCES = ["همه استان‌ها", "تهران", "مازندران", "اردبیل", "همدان", "کرمان", "لرستان", "چهارمحال و بختیاری"];
const MONTHS = ["همه ماه‌ها", "مهر", "آبان", "آذر", "دی", "بهمن"];
const SORTS = [
  { value: "newest", label: "جدیدترین" },
  { value: "date", label: "نزدیک‌ترین تاریخ" },
  { value: "priceAsc", label: "ارزان‌ترین" },
  { value: "priceDesc", label: "گران‌ترین" },
];

export function ProgramsListView() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("همه");
  const [difficulty, setDifficulty] = useState("همه سطوح");
  const [province, setProvince] = useState("همه استان‌ها");
  const [month, setMonth] = useState("همه ماه‌ها");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (category !== "همه") p.set("category", category);
    if (difficulty !== "همه سطوح") p.set("difficulty", difficulty);
    if (province !== "همه استان‌ها") p.set("province", province);
    if (month !== "همه ماه‌ها") p.set("month", month);
    p.set("sort", sort);
    p.set("page", String(page));
    p.set("pageSize", "6");
    return p.toString();
  }, [q, category, difficulty, province, month, sort, page]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["programs", params],
    queryFn: () => fetch(`/api/programs?${params}`).then((r) => r.json() as Promise<ProgramListResponse>),
  });

  const activeChips = [
    category !== "همه" && { key: "cat", label: category, onRemove: () => setCategory("همه") },
    difficulty !== "همه سطوح" && { key: "diff", label: `سختی: ${difficulty}`, onRemove: () => setDifficulty("همه سطوح") },
    province !== "همه استان‌ها" && { key: "prov", label: province, onRemove: () => setProvince("همه استان‌ها") },
    month !== "همه ماه‌ها" && { key: "month", label: month, onRemove: () => setMonth("همه ماه‌ها") },
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  const clearAll = () => {
    setCategory("همه");
    setDifficulty("همه سطوح");
    setProvince("همه استان‌ها");
    setMonth("همه ماه‌ها");
    setQ("");
    setPage(1);
  };

  const filtersBody = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="دسته‌بندی برنامه‌ها">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => {
              setCategory(c);
              setPage(1);
            }}
            className={cn(
              "h-9 rounded-full px-4 text-sm font-medium transition-colors border",
              category === c
                ? "bg-forest text-white border-forest shadow-card"
                : "bg-card border-line text-smoke hover:border-forest hover:text-forest-ink"
            )}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Select dir="rtl" value={difficulty} onValueChange={(v) => { setDifficulty(v); setPage(1); }}>
          <SelectTrigger className="h-11 bg-card" aria-label="درجه سختی">
            <SelectValue placeholder="سختی" />
          </SelectTrigger>
          <SelectContent>
            {DIFFICULTIES.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select dir="rtl" value={province} onValueChange={(v) => { setProvince(v); setPage(1); }}>
          <SelectTrigger className="h-11 bg-card" aria-label="استان">
            <SelectValue placeholder="استان" />
          </SelectTrigger>
          <SelectContent>
            {PROVINCES.map((p) => (
              <SelectItem key={p} value={p}>{p}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select dir="rtl" value={month} onValueChange={(v) => { setMonth(v); setPage(1); }}>
          <SelectTrigger className="h-11 bg-card" aria-label="بازه تاریخ">
            <CalendarRange className="size-4 text-smoke" />
            <SelectValue placeholder="بازه تاریخ" />
          </SelectTrigger>
          <SelectContent>
            {MONTHS.map((m) => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select dir="rtl" value={sort} onValueChange={setSort}>
          <SelectTrigger className="h-11 bg-card" aria-label="مرتب‌سازی">
            <SelectValue placeholder="مرتب‌سازی" />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );

  return (
    <div className="animate-in-fa">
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
              className="h-12 pr-11 bg-card shadow-card rounded-xl"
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
            {data.items.map((p) => (
              <ProgramCard key={p.id} program={p} />
            ))}
          </div>
        )}

        <PaginationRTL page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
      </div>
    </div>
  );
}
