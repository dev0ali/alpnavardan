"use client";

/**
 * visits-tab/visitors-table — جدول تمام‌عرض بازدیدکنندگان (نسخهٔ ۶).
 *
 *  - تب‌ها: همه / اعضا / مهمان‌ها / ربات‌ها (با شمارندهٔ هر تب از سرور)
 *  - مرتب‌سازی (آخرین بازدید / بازدیدها / نشست‌ها) — جستجوی نام حذف شد
 *  - صفحه‌بندی سمت سرور — حداکثر ۸ ردیف در هر صفحه؛ «نمایش ۸ از N
 *    بازدیدکننده» + قبلی/بعدی + «صفحهٔ ۱ از M» (همان استایل کارت صفحات)
 *  - ستون دستگاه/مرورگر: فقط «پرتکرارترین ترکیب» با برچسب فارسی
 *    (مثل «دسکتاپ · Chrome») — بدون شمارنده و بدون چیپ اضافه
 *  - ستون صفحات پربازدید: فقط پربازدیدترین صفحه با لیبل فارسی — بیش از
 *    ۱۴ نویسه با «…» کوتاه می‌شود تا ستون عریض نشود
 *  - ستون IP: فقط جدیدترین IP عضو — ارقام فارسی، وزن نازک مثل ستون
 *    تاریخ، dir=ltr؛ فهرست کامل فقط در پنل جزئیات
 *  - ستون آخرین بازدید (شمسی + ساعت) — ستون اولین بازدید حذف شد
 *  - ریسپانسیو: جدول در موبایل → فهرست کارتی
 *  - کلیک روی هر ردیف → دیالوگ جزئیات (VisitorDetailsPanel)
 *  - مدیران همیشه از همهٔ آمار کنار گذاشته شده‌اند (نه در جدول، نه تب‌ها)
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { faTechDigits } from "@/lib/visit-labels";
import { TypeBadge, OnlineDot, when, BoxPager, TABLE_PAGE_SIZE, type VisitorRow, type VisitorsData } from "./helpers";
import { VisitorDetailsPanel } from "./details-panel";

const TABS: { key: "all" | "members" | "guests" | "bots"; label: string }[] = [
  { key: "all", label: "همه" },
  { key: "members", label: "اعضا" },
  { key: "guests", label: "مهمان‌ها" },
  { key: "bots", label: "ربات‌ها" },
];

const SORTS = [
  { value: "lastSeen", label: "آخرین بازدید" },
  { value: "total", label: "بیشترین بازدید" },
  { value: "sessions", label: "بیشترین نشست" },
];

const HEAD_CLS = "sticky top-0 bg-card px-3 py-2.5 text-[11px] font-bold text-smoke";
const TR_CLS = "border-b border-line/60 last:border-0 cursor-pointer transition-colors hover:bg-sand/50";
/** ستون‌های متنی نازک — IP و تاریخ هم‌وزن و هم‌اندازه */
const THIN_CLS = "whitespace-nowrap px-3 py-2.5 text-xs text-smoke";

/** برچسب صفحه در ستون «صفحات پربازدید» — بیش از ۱۴ نویسه با «…» کوتاه می‌شود. */
const clipPageLabel = (s: string) => (s.length > 14 ? `${s.slice(0, 14)}…` : s);

export function VisitorsTable({
  qs,
  botsMode,
}: {
  /** رشتهٔ کوئری فیلترهای مشترک (بازه/ربات) بدون علامت سؤال */
  qs: string;
  botsMode: "exclude" | "include" | "only";
}) {
  const [tab, setTab] = useState<"all" | "members" | "guests" | "bots">("all");
  const [sort, setSort] = useState("lastSeen");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<VisitorRow | null>(null);

  // تغییر تب/مرتب‌سازی/فیلتر → صفحهٔ اول (الگوی رسمی React: تنظیم state هنگام render)
  const [resetKey, setResetKey] = useState("");
  const nextReset = `${tab}|${sort}|${botsMode}`;
  if (resetKey !== nextReset) {
    setResetKey(nextReset);
    setPage(1);
  }

  const listQs = useMemo(() => {
    const p = new URLSearchParams(qs);
    p.set("tab", tab);
    p.set("sort", sort);
    p.set("page", String(page));
    p.set("pageSize", String(TABLE_PAGE_SIZE));
    return p.toString();
  }, [qs, tab, sort, page]);

  const { data, isPending, isFetching, isError } = useQuery({
    queryKey: ["admin-visits", "visitors", listQs],
    queryFn: () => adminApi<VisitorsData>(`/api/admin/visits/visitors?${listQs}`),
    placeholderData: (prev) => prev, // keepPreviousData — جدول هنگام صفحه‌بندی نمی‌پرد
  });

  const rows = data?.rows ?? [];
  const counts = data?.counts;
  const pageCount = Math.max(1, data?.pageCount ?? 1);
  const loading = isPending || isFetching;

  /** لیبل ترکیب دستگاه/مرورگر — «دسکتاپ · Chrome» */
  const comboLabel = (v: VisitorRow) =>
    v.topCombo ? `${v.topCombo.device} · ${v.topCombo.browser}` : "—";

  return (
    <div className="rounded-2xl border border-line bg-card p-4 shadow-sm">
      {/* سربرگ: مرتب‌سازی */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-bold text-forest-ink">بازدیدکنندگان</p>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="h-9 w-36 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* تب‌های نوع بازدیدکننده — با شمارنده */}
      <div className="mt-3 flex flex-wrap gap-1 rounded-xl bg-sand p-1 text-xs w-fit">
        {TABS.map((t) => {
          const active = tab === t.key;
          const c = counts ? counts[t.key] : undefined;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold transition",
                active ? "bg-card text-forest-ink shadow-sm" : "text-smoke hover:text-forest-ink"
              )}
            >
              {t.label}
              {c !== undefined && <span className="text-[10px] font-extrabold text-sky-brand tabular-fa">{toFa(c)}</span>}
            </button>
          );
        })}
      </div>

      {/* جدول دسکتاپ */}
      <div className={cn("mt-3 hidden overflow-x-auto md:block", loading && "opacity-70")}>
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className={HEAD_CLS}>بازدیدکننده</th>
              <th className={HEAD_CLS}>بازدید</th>
              <th className={HEAD_CLS}>نشست</th>
              <th className={cn(HEAD_CLS, "hidden xl:table-cell")}>دستگاه / مرورگر</th>
              <th className={cn(HEAD_CLS, "hidden xl:table-cell")}>صفحات پربازدید</th>
              <th className={cn(HEAD_CLS, "hidden lg:table-cell")}>منبع ورود</th>
              <th className={HEAD_CLS}>IP</th>
              <th className={cn(HEAD_CLS, "hidden lg:table-cell")}>آخرین بازدید</th>
            </tr>
          </thead>
          <tbody>
            {isPending && rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-sm text-smoke">در حال بارگذاری…</td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-sm text-bad">خطا در دریافت فهرست.</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-sm text-smoke">
                  در این بازه بازدیدکننده‌ای ثبت نشده است.
                </td>
              </tr>
            ) : (
              rows.map((v) => (
                <tr key={v.id} className={TR_CLS} onClick={() => setSelected(v)}>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-1.5">
                      {v.online && <OnlineDot />}
                      <span className="max-w-[160px] truncate text-xs font-bold text-forest-ink">
                        {v.isGuest ? v.name : v.actor}
                      </span>
                      <TypeBadge isBot={v.isBot} isGuest={v.isGuest} />
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-xs font-bold text-forest-ink tabular-fa">{toFa(v.total)}</td>
                  <td className="px-3 py-2.5 text-xs text-smoke tabular-fa">{toFa(v.sessions)}</td>
                  <td className="hidden px-3 py-2.5 xl:table-cell">
                    <span className="block max-w-[170px] truncate text-xs text-smoke" title={v.topCombo ? `${v.topCombo.device} · ${v.topCombo.browser}` : undefined}>
                      {comboLabel(v)}
                    </span>
                  </td>
                  <td className="hidden px-3 py-2.5 xl:table-cell">
                    {v.topPage ? (
                      <span
                        className="block max-w-[240px] truncate text-xs text-forest-ink"
                        title={`${v.topPage.label} — ${toFa(v.topPage.count)} بازدید`}
                      >
                        {clipPageLabel(v.topPage.label)}
                      </span>
                    ) : (
                      <span className="text-smoke">—</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-2.5 text-xs text-smoke lg:table-cell" dir="auto">{v.referrerLabel}</td>
                  <td className={THIN_CLS} dir="ltr">
                    {v.lastIp ? faTechDigits(v.lastIp) : <span className="text-smoke">—</span>}
                  </td>
                  <td className={cn(THIN_CLS, "hidden lg:table-cell")} dir="ltr">{when(v.lastSeen)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* کارت‌های موبایل — همان داده‌ها */}
      <div className={cn("mt-3 space-y-2 md:hidden", loading && "opacity-70")}>
        {isPending && rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-smoke">در حال بارگذاری…</p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-smoke">بازدیدکننده‌ای ثبت نشده است.</p>
        ) : (
          rows.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelected(v)}
              className="w-full rounded-xl border border-line bg-card/60 p-3 text-right transition-colors hover:bg-sand/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  {v.online && <OnlineDot />}
                  <span className="truncate text-xs font-bold text-forest-ink">{v.isGuest ? v.name : v.actor}</span>
                  <TypeBadge isBot={v.isBot} isGuest={v.isGuest} />
                </span>
                <span className="shrink-0 text-[10.5px] text-smoke tabular-fa">
                  {toFa(v.total)} بازدید · {toFa(v.sessions)} نشست
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-smoke">
                {v.topCombo && <span>{v.topCombo.device} · {v.topCombo.browser}</span>}
                {v.topPage && <span className="min-w-0 max-w-full truncate">{v.topPage.label}</span>}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-smoke">
                <span dir="auto">منبع: {v.referrerLabel}</span>
                {v.lastIp && <span dir="ltr">{faTechDigits(v.lastIp)}</span>}
              </div>
              <p className="mt-1 text-[10px] text-smoke/80 tabular-fa" dir="ltr">
                {when(v.lastSeen)}
              </p>
            </button>
          ))
        )}
      </div>

      {/* صفحه‌بند سمت سرور — همان استایل کارت صفحات پربازدید */}
      <BoxPager
        page={page - 1}
        pageCount={pageCount}
        shown={rows.length}
        total={data?.total ?? 0}
        unit="بازدیدکننده"
        pageOf
        onPage={(p) => setPage(p + 1)}
      />
      {data && pageCount > 1 && (
        <p className="mt-1.5 text-[10px] text-smoke/80">حداکثر {toFa(TABLE_PAGE_SIZE)} ردیف در هر صفحه</p>
      )}

      {/* دیالوگ جزئیات */}
      <VisitorDetailsPanel row={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
