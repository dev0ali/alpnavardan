"use client";

/**
 * visits-tab/boxes — دو کارت «صفحات پربازدید / منابع ورود».
 *
 *  - هر دو کارت هم‌عرض و هم‌ارتفاع در یک ردیف دوتایی (چیدمان مرتب)
 *  - صفحات و منابع: نمایش ۸تایی با صفحه‌بندی (فقط وقتی بیش از ۸ مورد است)
 *  - مبنای عدد و درصد یکی است؛ عدد و برچسبش جدا و واضح: «بازدید / یکتا / درصد»
 *  - درصدها با «بزرگ‌ترین باقی‌مانده» گرد می‌شوند تا جمع توزیع ۱۰۰ بماند
 *  - «ناوبری داخلی» و دادهٔ مهاجرت‌یافتهٔ قدیمی هم از لیست و هم از مخرج
 *    درصدها خارج‌اند — بدون هیچ یادداشتی
 *  - مسیر زیر هر صفحه decode‌شده نمایش داده می‌شود (اسلاگ فارسی خوانا)
 */

import { useState } from "react";
import { toFa, faPct, faIntPct } from "@/lib/fa";
import { safeDecodePath } from "@/lib/visit-labels";
import { BOX_PAGE_SIZE, BoxPager, EmptyState, StatBar, type VisitsData } from "./helpers";

export function TopBoxes({ data, loading }: { data?: VisitsData; loading: boolean }) {
  const [pagesPage, setPagesPage] = useState(0);
  const [refsPage, setRefsPage] = useState(0);

  // با تغییر بازه/فیلتر، صفحه‌بندی باکس‌ها به ابتدا برمی‌گردد (تنظیم state هنگام render)
  const [resetKey, setResetKey] = useState("");
  const nextReset = `${data?.from ?? ""}|${data?.to ?? ""}|${data?.bots ?? ""}`;
  if (resetKey !== nextReset) {
    setResetKey(nextReset);
    setPagesPage(0);
    setRefsPage(0);
  }

  const pages = data?.topPages ?? [];
  const referrers = data?.referrers ?? [];

  const pagesPageCount = Math.max(1, Math.ceil(pages.length / BOX_PAGE_SIZE));
  const refsPageCount = Math.max(1, Math.ceil(referrers.length / BOX_PAGE_SIZE));
  const safePagesPage = Math.min(pagesPage, pagesPageCount - 1);
  const safeRefsPage = Math.min(refsPage, refsPageCount - 1);
  const pagesSlice = pages.slice(safePagesPage * BOX_PAGE_SIZE, safePagesPage * BOX_PAGE_SIZE + BOX_PAGE_SIZE);
  const refsSlice = referrers.slice(safeRefsPage * BOX_PAGE_SIZE, safeRefsPage * BOX_PAGE_SIZE + BOX_PAGE_SIZE);

  const maxRequests = Math.max(1, ...pages.map((p) => p.requests));
  const maxRefRequests = Math.max(1, ...referrers.map((r) => r.requests));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* صفحات پربازدید */}
      <div className="rounded-2xl border border-line bg-card p-4 shadow-sm">
        <p className="mb-3 text-[13px] font-bold text-forest-ink">صفحات پربازدید — بازدید و یکتا</p>
        {loading && pages.length === 0 ? (
          <EmptyState text="در حال بارگذاری…" />
        ) : pages.length === 0 ? (
          <EmptyState text="در این بازه بازدیدی ثبت نشده است." />
        ) : (
          <>
            <div className="space-y-2.5">
              {pagesSlice.map((p, i) => (
                <div key={p.path || "home"}>
                  <StatBar
                    label={
                      <span className="tabular-fa">
                        {toFa(safePagesPage * BOX_PAGE_SIZE + i + 1)}. {p.label}
                      </span>
                    }
                    value={
                      <span className="tabular-fa">
                        بازدید {toFa(p.requests)} · یکتا {toFa(p.count)} · {faPct(p.percent)}
                      </span>
                    }
                    width={(p.requests / maxRequests) * 100}
                    barCls="bg-sky-brand"
                    title={`/${safeDecodePath(p.path)}`}
                  />
                  <div className="mt-0.5 truncate text-[10px] text-smoke" dir="ltr">
                    /{safeDecodePath(p.path)}
                  </div>
                </div>
              ))}
            </div>
            <BoxPager
              page={safePagesPage}
              pageCount={pagesPageCount}
              shown={pagesSlice.length}
              total={pages.length}
              unit="صفحه"
              onPage={setPagesPage}
            />
          </>
        )}
      </div>

      {/* منابع ورود */}
      <div className="rounded-2xl border border-line bg-card p-4 shadow-sm">
        <p className="mb-3 text-[13px] font-bold text-forest-ink">منابع ورود</p>
        {loading && referrers.length === 0 ? (
          <EmptyState text="در حال بارگذاری…" />
        ) : referrers.length === 0 ? (
          <EmptyState text="در این بازه منبع ورودی ثبت نشده است." />
        ) : (
          <>
            <div className="space-y-2.5">
              {refsSlice.map((r) => (
                <StatBar
                  key={r.key}
                  label={<span dir="auto">{r.label}</span>}
                  value={
                    <span className="tabular-fa">
                      {toFa(r.requests)} بازدید · {faIntPct(r.percent)}
                    </span>
                  }
                  width={(r.requests / maxRefRequests) * 100}
                  barCls="bg-sun"
                  title={r.key}
                />
              ))}
            </div>
            <BoxPager
              page={safeRefsPage}
              pageCount={refsPageCount}
              shown={refsSlice.length}
              total={referrers.length}
              unit="منبع"
              onPage={setRefsPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
