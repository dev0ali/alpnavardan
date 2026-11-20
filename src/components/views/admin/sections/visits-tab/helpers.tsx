"use client";

/**
 * visits-tab/helpers — تایپ‌ها و اجزای ریز مشترک تب «بازدیدهای سایت» (نسخهٔ ۵).
 *
 * ساختار پاسخ APIها (src/app/api/admin/visits*) این‌جا تعریف می‌شود تا جدول،
 * کارت‌ها و پنل جزئیات همیشه هم‌شکل باشد.
 */

import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";

/* ─── پاسخ /api/admin/visits ─── */

export interface VisitsData {
  from: string;
  to: string;
  days: number;
  bots: "exclude" | "include" | "only";
  totals: {
    pageviews: number;
    visitors: number;
    sessions: number;
    memberVisitors: number;
    guestVisitors: number;
    bots: number;
    pagesPerSession: number;
  };
  prev: { pageviews: number; visitors: number; sessions: number; bots: number };
  memberMix: { members: number; guests: number; memberPercent: number; guestPercent: number };
  perDay: { date: string; pageviews: number; visitors: number; sessions: number }[];
  topPages: { path: string; label: string; count: number; requests: number; percent: number }[];
  devices: { key: string; label: string; unique: number; sessions: number; count: number; percent: number }[];
  browsers: { key: string; label: string; count: number; unique: number; sessions: number; percent: number }[];
  referrers: { key: string; label: string; count: number; requests: number; percent: number }[];
  botBreakdown: { key: string; label: string; count: number }[];
}

/* ─── پاسخ /api/admin/visits/visitors ─── */

export interface VisitorRow {
  id: string;
  name: string;
  actor: string;
  userId: string;
  isBot: boolean;
  isGuest: boolean;
  total: number;
  sessions: number;
  firstSeen: string;
  lastSeen: string;
  online: boolean;
  /** پرتکرارترین ترکیب — لیبل‌های فارسی مثل «دسکتاپ · Chrome» */
  topCombo: { device: string; browser: string; count: number } | null;
  /** پربازدیدترین صفحه — لیبل فارسی */
  topPage: { path: string; label: string; count: number } | null;
  /** منبع ورود غالب — null = بدون منبع */
  referrer: string | null;
  referrerLabel: string;
  /** فقط اعضا — جدیدترین IP (خام؛ UI با ارقام فارسی و dir=ltr) */
  lastIp: string | null;
  ipCount: number;
}

export interface VisitorsData {
  tab: string;
  sort: string;
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
  counts: { all: number; members: number; guests: number; bots: number };
  rows: VisitorRow[];
}

/* ─── پاسخ /api/admin/visits/visitors/[id] ─── */

export interface VisitorDetails {
  id: string;
  name: string;
  actor: string;
  userId: string;
  isBot: boolean;
  isGuest: boolean;
  total: number;
  sessions: number;
  activeDays: number;
  firstSeen: string;
  lastSeen: string;
  referrer: string | null;
  referrerLabel: string;
  timeline: {
    page: number;
    pageSize: number;
    total: number;
    pageCount: number;
    items: { path: string; label: string; at: string; device: string; browser: string; referrer: string | null }[];
  };
  devices: { key: string; device: string; browser: string; count: number }[];
  topPages: { path: string; label: string; count: number }[];
  ips: { ip: string; device: string; browser: string; firstSeenAt: string; lastSeenAt: string; hits: number }[];
}

/* ─── پاسخ /api/admin/visits/online ─── */

export interface OnlineData {
  count: number;
  items: { id: string; name: string; isGuest: boolean; lastSeen: string; lastPath: string; lastLabel: string; device: string }[];
}

/* ─── اجزای ریز مشترک ─── */

/** ظرفیت هر صفحهٔ باکس‌های صفحه‌بندی‌شده. */
export const BOX_PAGE_SIZE = 8;

/** ظرفیت هر صفحهٔ جدول بازدیدکنندگان و خط زمانی پنل جزئیات. */
export const TABLE_PAGE_SIZE = 8;

const fmt = new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" });
const fmtDay = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" });
export const fmtTime = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" });

/** «۱۴۰۳/۸/۱۴، ۱۵:۳۰» — زمان فارسی؛ ورودی نامعتبر = «—». */
export function when(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? fmt.format(d) : "—";
}

/** «۱۴ آبان ۱۴۰۳» — تاریخ فارسی. */
export function whenDay(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? fmtDay.format(d) : "—";
}

/** وضعیت خالی — الگوی مشترک همهٔ کارت‌ها. */
export function EmptyState({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-smoke">{text}</p>;
}

/** اسکلت بارگذاری — به‌جای پرش محتوا. */
export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 py-2" aria-busy="true" aria-label="در حال بارگذاری">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-5 animate-pulse rounded-md bg-sand/70" />
      ))}
    </div>
  );
}

/** یک ردیف «برچسب + مقدار + نوار پیشرفت» — الگوی مشترک باکس‌های آماری. */
export function StatBar({
  label,
  value,
  width,
  barCls,
  title,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  width: number;
  barCls: string;
  title?: string;
}) {
  return (
    <div className="space-y-1.5" title={title}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 truncate font-bold text-forest-ink">{label}</span>
        <span className="shrink-0 text-smoke tabular-fa">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-sand">
        <div
          className={cn("h-full rounded-full transition-all", barCls)}
          style={{ width: `${width > 0 ? Math.max(3, Math.round(width)) : 0}%` }}
        />
      </div>
    </div>
  );
}

/** صفحه‌بند — قبلی / بعدی؛ الگوی مشترک باکس‌ها و جدول بازدیدکنندگان.
 *  page همیشه ۰-مبنا است؛ pageOf=true برچسب را «صفحهٔ ۱ از ۲» نشان می‌دهد (جدول). */
export function BoxPager({
  page,
  pageCount,
  shown,
  total,
  unit,
  onPage,
  pageOf = false,
}: {
  page: number;
  pageCount: number;
  shown: number;
  total: number;
  unit: string;
  onPage: (p: number) => void;
  /** «۱ / ۲» (باکس‌ها) یا «صفحهٔ ۱ از ۲» (جدول) */
  pageOf?: boolean;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/60 pt-2.5 text-[11px] text-smoke tabular-fa">
      <span>
        نمایش {toFa(shown)} از {toFa(total)} {unit}
      </span>
      <span className="flex items-center gap-2">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
          className="rounded-md border border-line px-2 py-0.5 transition-colors hover:bg-sand disabled:opacity-40"
        >
          قبلی
        </button>
        <span>
          {pageOf ? (
            <>
              صفحهٔ {toFa(page + 1)} از {toFa(pageCount)}
            </>
          ) : (
            <>
              {toFa(page + 1)} / {toFa(pageCount)}
            </>
          )}
        </span>
        <button
          type="button"
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
          className="rounded-md border border-line px-2 py-0.5 transition-colors hover:bg-sand disabled:opacity-40"
        >
          بعدی
        </button>
      </span>
    </div>
  );
}

/** برچسب نوع بازدیدکننده — عضو / مهمان / ربات. */
export function TypeBadge({ isBot, isGuest }: { isBot: boolean; isGuest: boolean }) {
  if (isBot) return <Badge cls="bg-warn-tint text-warn" text="ربات" />;
  if (isGuest) return <Badge cls="bg-sun-tint text-sun-deep" text="مهمان" />;
  return <Badge cls="bg-ok-tint text-ok" text="عضو" />;
}

function Badge({ cls, text }: { cls: string; text: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold", cls)}>
      {text}
    </span>
  );
}

/** نقطهٔ «فعال اکنون» — سبز تپنده. */
export function OnlineDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex size-2", className)} title="فعال در ۳۰ دقیقهٔ اخیر">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-60" />
      <span className="relative inline-flex size-2 rounded-full bg-ok" />
    </span>
  );
}
