"use client";

/**
 * visits-tab/device-browser — ردیف پایین گزارش: سه کارت هم‌اندازه
 * «نوع بازدیدکنندگان / دستگاه-مرورگر / ترافیک ربات‌ها».
 *
 *  - دستگاه/مرورگر نشست‌محور است: هر نشست فقط یک‌بار با دستگاه/مرورگر
 *    «اولین ردیفش» شمرده می‌شود — جمع گروه‌ها = کارت نشست‌ها؛ درصد گرد‌شده
 *    با بزرگ‌ترین باقی‌مانده جمعش ۱۰۰ می‌ماند
 *  - ترافیک ربات‌ها واحدش «درخواست» است و مستقل از فیلتر ربات/مدیران
 *    محاسبه می‌شود (دکمهٔ «گزارش فقط ربات‌ها» حذف شده است)
 *  - سه کارت در یک ردیف سه‌تایی با ارتفاع برابر — چیدمان مرتب زیر ردیف
 *    دوتایی «صفحات پربازدید / منابع ورود»
 */

import { useState } from "react";
import { Bot, MonitorSmartphone } from "lucide-react";
import { toFa, faIntPct } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { EmptyState, StatBar, type VisitsData } from "./helpers";

export function BottomBoxes({
  data,
  loading,
}: {
  data?: VisitsData;
  loading: boolean;
}) {
  const [tab, setTab] = useState<"devices" | "browsers">("devices");
  const mix = data?.memberMix;
  const totalSessions = data?.totals.sessions ?? 0;
  const devices = (data?.devices ?? []).filter((d) => d.sessions > 0);
  const browsers = data?.browsers ?? [];
  const rows = tab === "devices" ? devices : browsers;
  const botRows = data?.botBreakdown ?? [];
  const maxBotCount = Math.max(1, ...botRows.map((b) => b.count));

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* نوع بازدیدکنندگان */}
      <div className="rounded-2xl border border-line bg-card p-4 shadow-sm">
        <p className="text-[13px] font-bold text-forest-ink">نوع بازدیدکنندگان</p>
        <p className="mt-0.5 text-[11px] text-smoke">سهم کاربران عضو و مهمان از بازدیدکنندگان یکتا</p>
        {mix && mix.members + mix.guests > 0 ? (
          <div className="mt-3 space-y-3">
            <StatBar
              label="کاربران عضو"
              value={
                <span className="tabular-fa">
                  {toFa(mix.members)} نفر · {faIntPct(mix.memberPercent)}
                </span>
              }
              width={mix.memberPercent}
              barCls="bg-ok"
            />
            <StatBar
              label="بازدیدکنندگان مهمان"
              value={
                <span className="tabular-fa">
                  {toFa(mix.guests)} نفر · {faIntPct(mix.guestPercent)}
                </span>
              }
              width={mix.guestPercent}
              barCls="bg-sun"
            />
          </div>
        ) : (
          <EmptyState text="در این بازه بازدیدکننده‌ای ثبت نشده است." />
        )}
      </div>

      {/* دستگاه/مرورگر — دو تب */}
      <div className="rounded-2xl border border-line bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-forest-ink">
            <MonitorSmartphone className="size-4 text-lake" />
            دستگاه و مرورگر بازدیدکنندگان
          </p>
          <div className="flex gap-1 rounded-lg bg-sand p-0.5 text-[11px]">
            {(["devices", "browsers"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-bold transition",
                  tab === t ? "bg-card text-forest-ink shadow-sm" : "text-smoke hover:text-forest-ink"
                )}
              >
                {t === "devices" ? "دستگاه" : "مرورگر"}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-[10.5px] text-smoke">نشست‌محور — هر نشست با دستگاه/مرورگر اولین صفحهٔ آن شمرده می‌شود</p>
        {loading && rows.length === 0 ? (
          <EmptyState text="در حال بارگذاری…" />
        ) : rows.length === 0 ? (
          <EmptyState text="در این بازه بازدیدی ثبت نشده است." />
        ) : (
          <div className="mt-3 space-y-3">
            {rows.map((r) => (
              <StatBar
                key={r.key}
                label={r.label}
                value={`${toFa(r.sessions)} نشست · ${faIntPct(r.percent)}`}
                width={totalSessions > 0 ? (r.sessions / totalSessions) * 100 : 0}
                barCls={
                  tab === "devices"
                    ? r.key === "desktop"
                      ? "bg-lake"
                      : r.key === "mobile"
                        ? "bg-ok"
                        : r.key === "tablet"
                          ? "bg-sun"
                          : "bg-smoke/40"
                    : "bg-sky-brand"
                }
                title={`${toFa(r.count)} بازدید · ${toFa(r.unique)} بازدیدکنندهٔ یکتا`}
              />
            ))}
          </div>
        )}
      </div>

      {/* ترافیک ربات‌ها — مستقل از فیلتر */}
      <div className="ap-soft-note rounded-2xl border border-line bg-card p-4 shadow-sm">
        <p className="flex items-center gap-2 text-[13px] font-bold text-forest-ink">
          <Bot className="size-4 text-warn" />
          ترافیک ربات‌ها و درخواست‌های خودکار
        </p>
        <p className="mt-0.5 text-[10.5px] text-smoke">
          واحد: درخواست — این ترافیک همیشه مستقل از فیلترهای گزارش محاسبه می‌شود
        </p>
        {botRows.length === 0 ? (
          <EmptyState text="در این بازه ترافیک رباتی ثبت نشده است." />
        ) : (
          <div className="mt-3 space-y-3">
            {botRows.map((b) => (
              <StatBar
                key={b.key}
                label={b.label}
                value={`${toFa(b.count)} درخواست`}
                width={(b.count / maxBotCount) * 100}
                barCls="bg-smoke/50"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
