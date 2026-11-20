"use client";

/**
 * visits-tab/details-panel — دیالوگ جزئیات بازدیدکننده (نسخهٔ ۶).
 *
 * قاب دیالوگ دقیقاً از «ایجاد برنامه» (TabbedEditorDialog) الگو گرفته — فقط
 * قاب، نه محتوا: همان backdrop نیم‌مشکی، همان وسط‌چین و گوشهٔ گرد، همان هدر
 * با خط جداکننده و عنوان text-lg روی bg-card، همان بدنهٔ اسکرول‌شو روی
 * bg-cream. تفاوت‌های مجاز (خواستهٔ صاحب سایت): عرض ~۶۲۰px به‌جای ۱۱۰۰.
 *
 * محتوا فقط دادهٔ واقعی همان بازدیدکننده — بخش بدون داده نمایش داده نمی‌شود:
 *  - خلاصه: بازدید، نشست، روزهای فعال، اولین/آخرین بازدید (شمسی)
 *  - دستگاه‌ها و مرورگرها: همهٔ ترکیب‌ها با تعداد (برچسب فارسی)
 *  - آی‌پی‌ها (فقط عضو): فهرست کامل با اولین/آخرین استفاده و دفعات، ارقام
 *    فارسی + هشدار نرم چند-IP/دستگاه
 *  - صفحات دیده‌شده: همه با عنوان فارسی و تعداد + «نمایش بیشتر»
 *  - منبع ورود
 *  - خط زمانی بازدیدها: صفحه‌بندی ۸تایی
 *
 * شناسهٔ کامل visitorId در UI نمایش داده نمی‌شود. Esc/کلیک روی backdrop و
 * focus-trap از Radix Dialog می‌آید. اسکلت بارگذاری برای کل بدنه.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Info } from "lucide-react";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { faTechDigits } from "@/lib/visit-labels";
import { TypeBadge, fmtTime, when, whenDay, TABLE_PAGE_SIZE, type VisitorDetails, type VisitorRow } from "./helpers";

/** چند صفحهٔ فهرست صفحه‌ها که ابتدا باز است. */
const PAGES_PRESET = 6;

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h4 className="mb-2 text-[12.5px] font-bold text-forest-ink">{children}</h4>;
}

export function VisitorDetailsPanel({ row, onClose }: { row: VisitorRow | null; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [showAllPages, setShowAllPages] = useState(false);

  // تغییر بازدیدکننده → صفحه/فهرست از ابتدا (تنظیم state هنگام render)
  const [prevId, setPrevId] = useState<string | null>(null);
  const rowId = row?.id ?? null;
  if (prevId !== rowId) {
    setPrevId(rowId);
    setPage(1);
    setShowAllPages(false);
  }

  const { data, isPending, isFetching } = useQuery({
    queryKey: ["admin-visits", "visitor-details", row?.id, page],
    queryFn: () =>
      adminApi<VisitorDetails>(`/api/admin/visits/visitors/${encodeURIComponent(row!.id)}?page=${page}&pageSize=${TABLE_PAGE_SIZE}`),
    enabled: !!row,
    placeholderData: (prev) => prev,
  });

  const timeline = data?.timeline;
  const pageCount = Math.max(1, timeline?.pageCount ?? 1);
  const pages = data?.topPages ?? [];
  const shownPages = showAllPages ? pages : pages.slice(0, PAGES_PRESET);
  const multiSignal =
    !!data && !data.isGuest && !data.isBot && (data.ips.length > 1 || data.devices.length > 1);

  return (
    <Dialog open={!!row} onOpenChange={(v) => (!v ? onClose() : undefined)}>
      {/* قاب دیالوگ «ایجاد برنامه» — وسط‌چین، گوشهٔ گرد، هدر + بدنهٔ اسکرول‌شو.
          max-h (نه h) تا دیالوگ با محتوای کم کوتاه بماند و خالی نیفتد. */}
      <DialogContent
        dir="rtl"
        className="grid max-h-[88vh] w-[96vw] !max-w-[96vw] grid-rows-[auto_1fr] !gap-0 !overflow-hidden !bg-cream !p-0 sm:!max-w-[620px] sm:!rounded-2xl"
      >
        {row && (
          <>
            {/* ps-11 جای دکمهٔ ضربدر بالا-راست را خالی می‌گذارد */}
            <DialogHeader className="border-b border-line bg-card px-5 py-3.5 text-right ps-11">
              <DialogTitle className="flex flex-wrap items-center gap-2 text-lg text-forest-ink">
                <span className="max-w-[280px] truncate">{data?.name ?? (row.isGuest ? row.name : row.actor)}</span>
                <TypeBadge isBot={row.isBot} isGuest={row.isGuest} />
                {row.online && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 text-[10px] font-bold text-ok">
                    فعال اکنون
                  </span>
                )}
              </DialogTitle>
              <p className="text-[11px] leading-5 text-smoke tabular-fa">
                {toFa(data?.total ?? row.total)} بازدید در {toFa(data?.sessions ?? row.sessions)} نشست · از{" "}
                {data ? whenDay(data.firstSeen) : "—"} تا {data ? whenDay(data.lastSeen) : "—"}
              </p>
            </DialogHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scrollbar-slim">
              {isPending ? (
                <div className="space-y-3" aria-busy="true" aria-label="در حال بارگذاری جزئیات">
                  <div className="h-16 animate-pulse rounded-xl bg-sand/60" />
                  <div className="h-24 animate-pulse rounded-xl bg-sand/60" />
                  <div className="h-24 animate-pulse rounded-xl bg-sand/60" />
                  <div className="h-40 animate-pulse rounded-xl bg-sand/60" />
                </div>
              ) : !data ? (
                <p className="py-8 text-center text-sm text-bad">دریافت جزئیات ناموفق بود.</p>
              ) : (
                <div className="space-y-5">
                  {/* خلاصه */}
                  <section>
                    <SectionTitle>خلاصه</SectionTitle>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: "بازدید", value: toFa(data.total) },
                        { label: "نشست", value: toFa(data.sessions) },
                        { label: "روز فعال", value: toFa(data.activeDays) },
                      ].map((s) => (
                        <div key={s.label} className="rounded-xl border border-line bg-card px-3 py-2.5 text-center">
                          <p className="font-display text-lg leading-none text-forest-ink tabular-fa">{s.value}</p>
                          <p className="mt-1 text-[10.5px] text-smoke">{s.label}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-smoke tabular-fa">
                      <p className="rounded-lg bg-sand/60 px-2.5 py-1.5">
                        اولین بازدید: <span dir="ltr">{when(data.firstSeen)}</span>
                      </p>
                      <p className="rounded-lg bg-sand/60 px-2.5 py-1.5">
                        آخرین بازدید: <span dir="ltr">{when(data.lastSeen)}</span>
                      </p>
                    </div>
                  </section>

                  {/* منبع ورود */}
                  <section>
                    <SectionTitle>منبع ورود</SectionTitle>
                    <p className="rounded-lg bg-sand/60 px-2.5 py-1.5 text-xs text-forest-ink" dir="auto">
                      {data.referrerLabel}
                    </p>
                  </section>

                  {/* دستگاه‌ها و مرورگرها */}
                  {data.devices.length > 0 && (
                    <section>
                      <SectionTitle>دستگاه‌ها و مرورگرها</SectionTitle>
                      <div className="space-y-1.5">
                        {data.devices.map((d) => (
                          <div
                            key={d.key}
                            className="flex items-center justify-between gap-2 rounded-lg border border-line bg-card px-3 py-2 text-xs"
                          >
                            <span className="font-bold text-forest-ink">
                              {d.device} · {d.browser}
                            </span>
                            <span className="shrink-0 text-smoke tabular-fa">{toFa(d.count)} بازدید</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* آی‌پی‌ها — فقط اعضا؛ نمایشش در سرور AuditLog ثبت می‌شود */}
                  {!data.isGuest && !data.isBot && (
                    <section>
                      <SectionTitle>
                        آی‌پی‌های ثبت‌شده
                        <span className="ms-1.5 text-[10px] font-normal text-smoke">
                          (فقط اعضا — نگهداری ۹۰ روزه)
                        </span>
                      </SectionTitle>
                      {data.ips.length === 0 ? (
                        <p className="rounded-lg bg-sand/60 px-3 py-2 text-xs text-smoke">برای این عضو IP‌ای ثبت نشده است.</p>
                      ) : (
                        <>
                          {multiSignal && (
                            <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-lake-tint/60 px-2.5 py-1.5 text-[10.5px] leading-4 text-forest-ink">
                              <Info className="mt-0.5 size-3.5 shrink-0 text-lake" />
                              این عضو با بیش از یک IP یا دستگاه وارد شده است — روی اینترنت موبایل ایران چنین چیزی
                              رایج است و این هشدار فقط اطلاعاتی است.
                            </p>
                          )}
                          <div className="overflow-hidden rounded-xl border border-line">
                            <table className="w-full text-right text-xs">
                              <thead>
                                <tr className="border-b border-line bg-sand/50 text-[10.5px] text-smoke">
                                  <th className="px-2.5 py-2 font-bold">IP</th>
                                  <th className="px-2.5 py-2 font-bold">دستگاه</th>
                                  <th className="px-2.5 py-2 font-bold">اولین</th>
                                  <th className="px-2.5 py-2 font-bold">آخرین</th>
                                  <th className="px-2.5 py-2 font-bold">دفعات</th>
                                </tr>
                              </thead>
                              <tbody>
                                {data.ips.map((r, i) => (
                                  <tr key={`${r.ip}-${i}`} className="border-b border-line/50 last:border-0">
                                    <td className="px-2.5 py-2 font-bold text-forest-ink" dir="ltr">{faTechDigits(r.ip)}</td>
                                    <td className="whitespace-nowrap px-2.5 py-2 text-smoke">
                                      {r.device} · {r.browser}
                                    </td>
                                    <td className="whitespace-nowrap px-2.5 py-2 text-smoke tabular-fa" dir="ltr">
                                      {when(r.firstSeenAt)}
                                    </td>
                                    <td className="whitespace-nowrap px-2.5 py-2 text-smoke tabular-fa" dir="ltr">
                                      {when(r.lastSeenAt)}
                                    </td>
                                    <td className="px-2.5 py-2 text-smoke tabular-fa">{toFa(r.hits)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </section>
                  )}

                  {/* صفحات دیده‌شده */}
                  {data.topPages.length > 0 && (
                    <section>
                      <SectionTitle>صفحات دیده‌شده</SectionTitle>
                      <div className="space-y-1">
                        {shownPages.map((p) => (
                          <div
                            key={p.path || "home"}
                            className="flex items-center justify-between gap-2 rounded-lg border border-line bg-card px-3 py-1.5 text-xs"
                          >
                            <span className="min-w-0 truncate font-bold text-forest-ink" title={p.label}>
                              {p.label}
                            </span>
                            <span className="shrink-0 text-smoke tabular-fa">{toFa(p.count)} بازدید</span>
                          </div>
                        ))}
                      </div>
                      {pages.length > PAGES_PRESET && (
                        <button
                          type="button"
                          onClick={() => setShowAllPages((v) => !v)}
                          className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-lg border border-line bg-card px-3 py-1.5 text-[11px] font-bold text-sky-brand transition-colors hover:bg-sand/60"
                        >
                          <ChevronDown className={cn("size-3.5 transition-transform", showAllPages && "rotate-180")} />
                          {showAllPages
                            ? "نمایش کمتر"
                            : `نمایش بیشتر (${toFa(pages.length - PAGES_PRESET)} صفحهٔ دیگر)`}
                        </button>
                      )}
                    </section>
                  )}

                  {/* خط زمانی بازدیدها — صفحه‌بندی ۸تایی */}
                  <section>
                    <h4 className="mb-2 flex items-center justify-between text-[12.5px] font-bold text-forest-ink">
                      <span>خط زمانی بازدیدها</span>
                      <span className="text-[10px] font-normal text-smoke tabular-fa">
                        {toFa(timeline?.total ?? 0)} رویداد
                      </span>
                    </h4>
                    {timeline && timeline.items.length === 0 && page === 1 ? (
                      <p className="text-xs text-smoke">رویدادی ثبت نشده است.</p>
                    ) : (
                      <>
                        <ol className="relative space-y-0 border-s border-line ps-3">
                          {timeline?.items.map((t, i) => (
                            <li key={`${t.at}-${i}`} className="relative pb-3">
                              <span className="absolute -start-[17px] top-1.5 size-2 rounded-full bg-sky-brand" />
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="text-xs font-bold text-forest-ink">{t.label}</span>
                                <span className="text-[10px] text-smoke tabular-fa" dir="ltr">
                                  {fmtTime.format(new Date(t.at))} · {t.device} · {t.browser}
                                </span>
                              </div>
                              {t.referrer && (
                                <p className="text-[10px] text-smoke" dir="auto">
                                  از: {t.referrer}
                                </p>
                              )}
                            </li>
                          ))}
                        </ol>
                        {pageCount > 1 && (
                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2.5 text-[11px] text-smoke tabular-fa">
                            <span>
                              صفحهٔ {toFa(page)} از {toFa(pageCount)}
                            </span>
                            <span className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={page <= 1 || isFetching}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="rounded-md border border-line px-2 py-0.5 transition-colors hover:bg-sand disabled:opacity-40"
                              >
                                قبلی
                              </button>
                              <button
                                type="button"
                                disabled={page >= pageCount || isFetching}
                                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                                className="rounded-md border border-line px-2 py-0.5 transition-colors hover:bg-sand disabled:opacity-40"
                              >
                                بعدی
                              </button>
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
