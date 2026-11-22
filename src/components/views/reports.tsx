"use client";

/**
 * صفحهٔ فهرست «گزارش سفرها» — بازطراحی بر پایهٔ سایت مرجع.
 *
 * چیدمان (از بالا به پایین):
 *  1) هیروی سینمایی صفحه (تنظیم‌پذیر از پنل)؛
 *  2) باکس یکپارچهٔ زیر هیرو (under-hero): ردیف تب‌های دسته + نوار جست‌وجو
 *     و فیلتر — بدون خانه‌های آمار، هم‌الگو با باکس زیر هیروی «برنامه‌ها»؛
 *  3) کارت ویژه (گزارش پین‌شده) — تمام‌عرض؛
 *  4) شبکهٔ سه‌ستونهٔ گزارش‌ها — هر صفحه ۶ کارت + صفحه‌بندی.
 *
 * فیلترها (همه سمت کلاینت): جست‌وجوی متنی، دستهٔ گزارش (چیپ)، درجهٔ سختی و
 * ترتیب نمایش. ردیف برچسب‌ها ردیف مستقل خودش را دارد، پس دسته‌های تازه هم جا
 * دارند. مقدار پیش‌فرض فیلتر درجهٔ سختی «همه سطوح» است (هم‌نام با صفحهٔ برنامه‌ها)
 * و نام نمایشی آن «درجه سختی».
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, SlidersHorizontal } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { EmptyState, GridSkeleton, PaginationRTL } from "@/components/site/ui-bits";
import { FilterChipRow, type FilterChipOption } from "@/components/site/filter-chip-row";
import { UnderHeroBox, UnderHeroSearch } from "@/components/site/under-hero";
import { ReportFeaturedCard, ReportGridCard } from "@/components/site/report-cards";
import { iconFor } from "@/lib/category-icons";
import { toFa } from "@/lib/fa";
import type { Report } from "@/lib/types";

/** هر صفحه ۶ کارت (سایت مرجع ۸ کارت نشان می‌دهد) */
const PAGE_SIZE = 6;

/** مقدار «بدون فیلتر» دستهٔ گزارش — چیپِ اول ردیف فیلتر */
const CAT_ALL = "همه";

/** مقدار «بدون فیلتر» درجهٔ سختی — هم‌نام با صفحهٔ برنامه‌ها (خواستهٔ کاربر) */
const DIFF_ALL = "همه سطوح";

/** گزینه‌های درجهٔ سختی (به‌جز «همه») */
const DIFFICULTIES = ["آسان", "متوسط", "دشوار", "دشوار-فنی"];

/** ترتیب نمایش برچسب‌ها بعد از «همه»؛ دسته‌های تازه در ادامهٔ همین ردیف می‌آیند */
const CATEGORY_ORDER = ["کوهنوردی", "طبیعتگردی"];

/** نرمالسازی نام دسته: فاصله و نیمفاصله نادیده گرفته شوند */
const normalizeCategory = (s: string) => s.replace(/[\u200c\s]/g, "");

/** رتبهٔ هر دسته برای چینش پایدار برچسبها */
function categoryRank(name: string) {
  const i = CATEGORY_ORDER.findIndex((c) => normalizeCategory(c) === normalizeCategory(name));
  return i === -1 ? CATEGORY_ORDER.length : i;
}


interface Payload {
  items: Report[];
  headerSlug?: string;
}

export function ReportsListView() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<string>(CAT_ALL);
  const [difficulty, setDifficulty] = useState<string>(DIFF_ALL);
  const [sort, setSort] = useState<"newest" | "old">("newest");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["reports", "list"],
    queryFn: () =>
      fetch("/api/reports").then((r) => r.json() as Promise<Payload>),
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const headerSlug = data?.headerSlug ?? "";

  /** جست‌وجوی متنی + دسته + درجهٔ سختی + ترتیب نمایش */
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = items.filter((r) => {
      if (tab !== CAT_ALL && (r.type ?? "کوهنوردی") !== tab) return false;
      if (difficulty !== DIFF_ALL && (r.difficulty ?? "").trim() !== difficulty) return false;
      if (!needle) return true;
      return [
        r.title,
        r.excerpt,
        r.programTitle,
        r.author,
        r.province,
        r.cityRegion,
        r.difficulty,
        r.type,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    return [...list].sort((a, b) => {
      const at = a.dateISO ?? "";
      const bt = b.dateISO ?? "";
      return sort === "old" ? at.localeCompare(bt) : bt.localeCompare(at);
    });
  }, [items, q, tab, difficulty, sort]);

  /** گزارش ویژه — پین‌شدهٔ سایت، وگرنه نخستین نتیجهٔ فهرست */
  const featured = filtered.find((r) => r.slug === headerSlug) ?? filtered[0];
  const rest = featured ? filtered.filter((r) => r.slug !== featured.slug) : [];

  const totalPages = Math.max(1, Math.ceil(rest.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = rest.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  /** تب‌های دسته = دسته‌های مدیریت‌شدهٔ پنل (رجیستری یکپارچه) با آیکون هر دسته */
  const { data: catData } = useQuery({
    queryKey: ["categories", "reports"],
    queryFn: () =>
      fetch("/api/categories/reports").then(
        (r) => r.json() as Promise<{ categories: { name: string; icon: string }[] }>
      ),
  });

  const options: FilterChipOption[] = useMemo(() => {
    const managed: FilterChipOption[] = (catData?.categories ?? []).map((c) => ({
      value: c.name,
      Icon: iconFor(c.icon),
    }));
    const usedTypes = new Set(items.map((r) => (r.type ?? "کوهنوردی").trim()).filter(Boolean));
    // دسته‌های واقعی خارج از رجیستری هم بدون آیکون نشان داده شوند
    const extra = [...usedTypes].filter((t) => !managed.some((m) => m.value === t));
    const categories: FilterChipOption[] = [...managed, ...extra.map((value) => ({ value }))];
    // «همه» ← «کوهنوردی» ← «طبیعتگردی» ← سایر دستهها به ترتیب رجیستری
    // (مرتبسازی پایدار است؛ دستههای تازه بدون جابهجایی در انتها میمانند)
    categories.sort((a, b) => categoryRank(a.value) - categoryRank(b.value));
    return [{ value: CAT_ALL }, ...categories];
  }, [catData, items]);

  const resetAll = () => {
    setQ("");
    setTab(CAT_ALL);
    setDifficulty(DIFF_ALL);
    setSort("newest");
    setPage(1);
  };

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="reports" overlap="sm" breadcrumbItems={[HOME_CRUMB, { label: "گزارش‌ها" }]} />

      {/* ── باکس یکپارچهٔ زیر هیرو: تب دسته + جستجو و فیلتر (بدون آمار — الگوی صفحهٔ برنامه‌ها) ── */}
      <UnderHeroBox
        liftClassName="-mt-10 md:-mt-12"
        toolbar={
          <div className="flex w-full flex-wrap items-center gap-2">
            {/* برچسب «فیلتر:» — عیناً هم‌الگوی باکس زیر هیروی برنامه‌ها، پیش از دکمهٔ «همه» (خواستهٔ کاربر) */}
            <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-sand/75 px-3 text-xs font-extrabold text-forest-ink">
              <SlidersHorizontal className="size-3.5 text-[#0284c7]" aria-hidden="true" />
              فیلتر:
            </span>
            <FilterChipRow
              value={tab}
              options={options}
              onChange={(v) => {
                setTab(v);
                setPage(1);
              }}
              label="نوع گزارش"
            />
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
              placeholder="عنوان گزارش، قله یا منطقه…"
              label="جستجو در گزارش سفرها"
            />

            <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
              {/* درجهٔ سختی — نام نمایشی «درجه سختی»، مقدار پیش‌فرض «همه» */}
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
                  aria-label={difficulty === DIFF_ALL ? "درجه سختی" : `درجه سختی: ${difficulty}`}
                >
                  <span className="truncate">{difficulty === DIFF_ALL ? "درجه سختی" : difficulty}</span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={DIFF_ALL}>{DIFF_ALL}</SelectItem>
                  {DIFFICULTIES.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* ترتیب نمایش */}
              <Select
                dir="rtl"
                value={sort}
                onValueChange={(v) => {
                  setSort(v === "old" ? "old" : "newest");
                  setPage(1);
                }}
              >
                <SelectTrigger
                  className="h-11 w-full rounded-full border-line bg-card px-4 text-sm font-semibold text-forest-ink shadow-none data-[size=default]:h-11 sm:w-40"
                  aria-label={`مرتب‌سازی: ${sort === "old" ? "قدیمی‌ترین" : "جدیدترین"}`}
                >
                  <ArrowUpDown className="size-4 shrink-0 text-smoke" aria-hidden="true" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">جدیدترین</SelectItem>
                  <SelectItem value="old">قدیمی‌ترین</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        }
      />

      <div className="mx-auto max-w-[1200px] px-4 pb-14 pt-10 md:px-6">
        {/* ── گزارش ویژه — لنگر بصری صفحه ── */}
        {isLoading ? (
          <div className="h-[380px] rounded-3xl skeleton-fa md:h-[420px]" />
        ) : featured ? (
          <ReportFeaturedCard report={featured} pinned={featured.slug === headerSlug} />
        ) : null}

        {/* ── شبکهٔ گزارش‌ها ── */}
        <section className="mt-12" aria-label="همهٔ گزارش‌ها">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 className="flex items-center gap-3 text-[22px] font-black leading-snug text-forest-ink md:text-[26px]">
              <span aria-hidden="true" className="h-7 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake" />
              همهٔ گزارش‌ها
            </h2>
            <span className="text-sm text-smoke">{toFa(filtered.length)} گزارش</span>
          </div>

          {isLoading ? (
            <GridSkeleton count={PAGE_SIZE} />
          ) : pageItems.length === 0 ? (
            <EmptyState
              title="گزارشی یافت نشد"
              text="عبارت جست‌وجو یا فیلترها را تغییر دهید."
              actionLabel="نمایش همهٔ گزارش‌ها"
              onAction={resetAll}
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {pageItems.map((r) => (
                <ReportGridCard key={r.slug} report={r} />
              ))}
            </div>
          )}

          <PaginationRTL page={safePage} totalPages={totalPages} onChange={setPage} alwaysShow />
        </section>
      </div>
    </div>
  );
}
