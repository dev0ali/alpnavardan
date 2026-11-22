"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronLeft,
  CloudRain,
  Inbox,
  Loader2,
  Megaphone,
  Mountain,
  Trash2,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";

/**
 * صندوق اعلان‌های من — تجربهٔ کامل خواندن اعلان‌ها.
 *
 * در دو جا استفاده می‌شود: صفحهٔ مستقل /notifications و تب «صندوق اعلانات»
 * در پروفایل. نقش‌های پنلی (admin/editor) اعلان‌های مدیران (هشدار هواشناسی…)
 * را هم همین‌جا می‌بینند — صندوق مدیر از پنل حذف شده و به پروفایل منتقل شده است.
 *
 * خوانده‌شدن: اندکی پس از نمایان شدن فهرست، همهٔ اعلان‌های نمایش‌داده‌شده
 * «خوانده» علامت می‌خورند تا نشان قرمز زنگوله پاک شود (خواستهٔ کاربر: دیدن = خواندن).
 *
 * حذف دستی: هر اعلان دکمهٔ سطل زباله دارد؛ حذف فقط برای کاربر فعلی است
 * (اعلان پخش‌شده برای دیگران می‌ماند). «حذف همه» هم همهٔ اعلان‌های
 * قابل‌مشاهدهٔ همین کاربر را پاک می‌کند (با تأیید).
 *
 * صفحه‌بندی: هر صفحه ۶ اعلان — جدیدترین‌ها صفحهٔ ۱، قدیمی‌ترها صفحات بعد.
 */

const NOTIF_ICON: Record<string, LucideIcon> = {
  "weather-alert": Wind,
  "admin-message": Megaphone,
  program: Mountain,
  bell: Bell,
  wind: Wind,
  "cloud-rain": CloudRain,
  megaphone: Megaphone,
};

function notifIcon(kind: string, icon: string): LucideIcon {
  return NOTIF_ICON[icon] ?? NOTIF_ICON[kind] ?? Bell;
}

export function timeAgoFa(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "همین حالا";
  if (min < 60) return `${toFa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${toFa(d)} روز پیش`;
  return new Date(iso).toLocaleDateString("fa-IR");
}

export interface NotifItem {
  id: string;
  /** مخاطب اعلان — «admins» یعنی اعلانِ مدیران (ثبت‌نام جدید، مدرک، هشدار هوا…) */
  audience: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  icon: string;
  level: "info" | "warning" | "danger";
  actor: string;
  createdAt: string;
  read: boolean;
}

/** هر صفحه ۶ اعلان — اعلان هفتم به صفحهٔ بعد می‌رود (خواستهٔ کاربر). */
const PAGE_SIZE = 6;

const KIND_BADGE: Record<string, string> = {
  "weather-alert": "هشدار هواشناسی",
  "admin-message": "پیام مدیر",
  program: "برنامه",
  system: "سیستم",
};

/** اعلان مدیران؟ — ثبت‌نام جدید، لیست انتظار، مدرک، هشدار هوا و… (خواستهٔ کاربر:
 *  کنارش «اعلان به مدیر» بنشیند و برچسب «سیستم» از کنارش برداشته شود). */
function isAdminNotification(n: NotifItem): boolean {
  return n.audience === "admins";
}

/** شمارهٔ صفحه‌های نمایشی با «…» — برای وقتی صفحات زیادند. */
function pageWindow(current: number, count: number): (number | "…")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i);
  const pages = Array.from(
    new Set([0, count - 1, current - 1, current, current + 1].filter((p) => p >= 0 && p < count))
  ).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  let prev = -1;
  for (const p of pages) {
    if (p - prev > 1) out.push("…");
    out.push(p);
    prev = p;
  }
  return out;
}

export function NotificationInbox({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<string | null>(null);
  const markedForRef = useRef<string>("");

  // صفحه‌بندی سمت سرور — ۶ اعلان در هر صفحه، جدیدترین‌ها اول
  const { data, isPending, refetch } = useQuery({
    queryKey: ["notifications", "inbox", page, PAGE_SIZE],
    queryFn: () =>
      fetch(`/api/notifications?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`)
        .then(async (r) => {
          if (r.status === 401) return { items: [] as NotifItem[], unread: 0, total: 0 };
          const d = (await r.json()) as { ok?: boolean; items?: NotifItem[]; unread?: number; total?: number };
          return { items: d.items ?? [], unread: d.unread ?? 0, total: d.total ?? 0 };
        })
        .catch(() => ({ items: [] as NotifItem[], unread: 0, total: 0 })),
    placeholderData: (prev) => prev,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  const items = data?.items ?? [];
  const unread = data?.unread ?? 0;
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = items.slice(0, PAGE_SIZE);

  // حذف‌های دستی ممکن است صفحهٔ آخر را خالی کنند — صفحهٔ مؤثر از تعداد
  // صفحه‌ها مشتق و همان‌جا تنظیم می‌شود (الگوی رسمی «تنظیم state هنگام رندر»؛
  // setState همگام داخل افکت ممنوع است). safePage همیشه مقدار صحیح نمایش می‌دهد.
  if (page > pageCount - 1) {
    setPage(pageCount - 1);
  }

  /** دیدن = خواندن: بعد از رندر فهرست، اعلان‌های این صفحه خوانده می‌شوند (یک‌بار). */
  useEffect(() => {
    if (rows.length === 0 || unread === 0) return;
    // فقط ردیف‌های همین صفحه که واقعاً ناخوانده‌اند — اگر صفحهٔ فعلی همه‌اش
    // خوانده شده، هیچی ارسال نکن (آرایهٔ خالی سمت سرور رد می‌شود؛ قبلاً باگ
    // بود و همهٔ اعلان‌های خوانده‌نشدهٔ صفحات قدیمی را هم می‌بست).
    const toMark = rows.filter((n) => !n.read).map((n) => n.id);
    if (toMark.length === 0) return;
    const key = `${safePage}:${toMark.join("|")}`;
    if (markedForRef.current === key) return;
    const t = window.setTimeout(() => {
      markedForRef.current = key;
      void fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: toMark }),
      })
        .then(() => {
          void refetch();
          void qc.invalidateQueries({ queryKey: ["notifications"] });
        })
        .catch(() => null);
    }, 1400);
    return () => window.clearTimeout(t);
  }, [rows, unread, safePage, refetch, qc]);

  const refresh = () => {
    void refetch();
    void qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const markAll = async () => {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => null);
    refresh();
  };

  /** حذف دستی اعلان‌ها — فقط از صندوق خودِ کاربر. */
  const removeItems = async (ids: string[] | "all") => {
    if (ids === "all") {
      const ok = window.confirm("همهٔ اعلان‌های صندوق شما پاک شود؟ این کار برگشت‌پذیر نیست.");
      if (!ok) return;
    } else {
      setDeleting(ids[0] ?? null);
    }
    await fetch("/api/notifications", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids === "all" ? { all: true } : { ids }),
    }).catch(() => null);
    setDeleting(null);
    setExpanded((v) => (ids === "all" ? null : v && ids.includes(v) ? null : v));
    refresh();
  };

  const openItem = async (n: NotifItem) => {
    if (!n.read) {
      void fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [n.id] }),
      }).then(() => {
        void refetch();
        void qc.invalidateQueries({ queryKey: ["notifications"] });
      });
    }
    if (n.link) navigate(n.link.replace(/^\//, ""));
    else setExpanded((v) => (v === n.id ? null : n.id));
  };

  if (isPending) {
    return (
      <div className="grid place-items-center rounded-2xl border border-line bg-card py-16">
        <Loader2 className="size-6 animate-spin text-forest" />
        <p className="mt-2 text-[13px] font-bold text-smoke">در حال بارگذاری اعلان‌ها…</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* نوار وضعیت */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-card px-4 py-3">
        <p className="flex items-center gap-2 text-[13px] font-bold text-forest-ink">
          <Inbox className="size-4.5 text-forest" />
          {total > 0 ? `${toFa(total)} اعلان` : "صندوق خالی است"}
          {unread > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-bad-tint px-2 py-0.5 text-[11px] font-bold text-bad">
              <BellRing className="size-3" />
              {toFa(unread)} نخوانده
            </span>
          )}
        </p>
        <div className="flex items-center gap-1">
          {unread > 0 && (
            <button
              type="button"
              onClick={() => void markAll()}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold text-forest transition-colors hover:bg-forest-tint"
            >
              <CheckCheck className="size-4" />
              خواندن همه
            </button>
          )}
          {total > 0 && (
            <button
              type="button"
              onClick={() => void removeItems("all")}
              title="پاک کردن همهٔ اعلان‌های صندوق شما"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold text-bad transition-colors hover:bg-bad-tint"
            >
              <Trash2 className="size-4" />
              حذف همه
            </button>
          )}
        </div>
      </div>

      {/* فهرست */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card px-4 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-forest-tint text-forest-ink">
            <Bell className="size-5.5" />
          </span>
          <p className="mt-3 text-[14px] font-bold text-forest-ink">اعلانی ندارید</p>
          <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-6 text-smoke">
            هشدارهای هواشناسی، اطلاع‌رسانی برنامه‌ها و پیام‌های مدیران همین‌جا نمایش داده می‌شوند.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {rows.map((n) => {
            const Icon = notifIcon(n.kind, n.icon);
            const isExpanded = expanded === n.id;
            const isDeleting = deleting === n.id;
            return (
              <li key={n.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => void openItem(n)}
                  onKeyDown={(e) => e.key === "Enter" && void openItem(n)}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3.5 px-4 py-3.5 text-right transition-colors hover:bg-sand/50",
                    !n.read && "bg-lake-tint/30"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl",
                      n.level === "warning" || n.level === "danger" ? "bg-sun-tint text-sun-deep" : "bg-forest-tint text-forest-ink"
                    )}
                  >
                    <Icon className="size-4.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-bold text-forest-ink">{n.title}</span>
                      {!n.read && <span className="size-2 shrink-0 rounded-full bg-bad" aria-label="نخوانده" />}
                      {/* اعلان مدیران — «اعلان به مدیر» به‌جای برچسب سیستم (خواستهٔ کاربر) */}
                      {isAdminNotification(n) && (
                        <span className="shrink-0 rounded-full bg-sun-tint px-2 py-0.5 text-[10px] font-bold text-sun-deep">
                          اعلان به مدیر
                        </span>
                      )}
                      {KIND_BADGE[n.kind] && !(isAdminNotification(n) && n.kind === "system") && (
                        <span className="shrink-0 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke">
                          {KIND_BADGE[n.kind]}
                        </span>
                      )}
                    </span>
                    {n.body && (
                      <span
                        className={cn(
                          "mt-1.5 block text-[12.5px] leading-6 text-smoke",
                          compact ? "line-clamp-2" : isExpanded ? "" : "line-clamp-3"
                        )}
                      >
                        {n.body}
                      </span>
                    )}
                    <span className="mt-1.5 flex items-center gap-2 text-[10.5px] text-smoke/70">
                      <span>{timeAgoFa(n.createdAt)}</span>
                      <span>— {n.actor}</span>
                      {n.link && (
                        <span className="inline-flex items-center gap-0.5 font-bold text-forest">
                          مشاهده
                          <ChevronLeft className="size-3" />
                        </span>
                      )}
                    </span>
                  </span>
                  {n.read && <Check className="mt-1 size-4 shrink-0 text-ok/70" aria-label="خوانده شده" />}
                  {/* حذف دستی این اعلان — فقط از صندوق خودتان */}
                  <button
                    type="button"
                    title="حذف این اعلان از صندوق شما"
                    aria-label="حذف این اعلان"
                    disabled={isDeleting}
                    onClick={(e) => {
                      e.stopPropagation();
                      void removeItems([n.id]);
                    }}
                    className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-smoke/60 transition-colors hover:bg-bad-tint hover:text-bad disabled:opacity-40"
                  >
                    {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* صفحه‌بندی — ۶ اعلان در هر صفحه؛ جدیدترین‌ها صفحهٔ ۱ */}
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage(safePage - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-bold text-smoke transition-colors enabled:hover:border-forest enabled:hover:text-forest-ink disabled:opacity-40"
          >
            قبلی
          </button>
          {pageWindow(safePage, pageCount).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="grid size-9 place-items-center text-xs font-bold text-smoke/60">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                aria-label={`صفحهٔ ${toFa(p + 1)}`}
                aria-current={p === safePage ? "page" : undefined}
                className={cn(
                  "grid size-9 place-items-center rounded-lg text-sm font-bold transition-colors",
                  p === safePage ? "bg-forest text-white" : "border border-line bg-card text-smoke hover:border-forest hover:text-forest-ink"
                )}
              >
                {toFa(p + 1)}
              </button>
            )
          )}
          <button
            type="button"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage(safePage + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-bold text-smoke transition-colors enabled:hover:border-forest enabled:hover:text-forest-ink disabled:opacity-40"
          >
            بعدی
          </button>
        </div>
      )}
    </div>
  );
}
