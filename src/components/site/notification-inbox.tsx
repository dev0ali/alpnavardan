"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";

/**
 * صندوق اعلان‌های من — تجربهٔ کامل خواندن، فیلتر و مدیریت اعلان‌ها.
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

type InboxFilter = "all" | "unread" | "alerts";

const PAGE_SIZE = 6;

const KIND_LABEL: Record<string, string> = {
  "weather-alert": "هشدار هواشناسی",
  "admin-message": "پیام مدیر",
  program: "برنامه",
  system: "سیستم",
};

function isAdminNotification(n: NotifItem): boolean {
  return n.audience === "admins";
}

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
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const markedForRef = useRef<string>("");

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
  const rows = useMemo(() => items.slice(0, PAGE_SIZE), [items]);

  const visibleRows = useMemo(() => {
    if (filter === "unread") return rows.filter((n) => !n.read);
    if (filter === "alerts") {
      return rows.filter(
        (n) => n.kind === "weather-alert" || n.level === "warning" || n.level === "danger"
      );
    }
    return rows;
  }, [rows, filter]);

  if (page > pageCount - 1) {
    setPage(pageCount - 1);
  }

  // دیدن = خواندن
  useEffect(() => {
    if (rows.length === 0 || unread === 0) return;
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

  const removeSingle = async (id: string) => {
    setDeleting(id);
    await fetch("/api/notifications", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [id] }),
    }).catch(() => null);
    setDeleting(null);
    setExpanded((v) => (v === id ? null : v));
    refresh();
  };

  const removeAll = async () => {
    setClearingAll(true);
    await fetch("/api/notifications", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => null);
    setClearingAll(false);
    setConfirmClearAll(false);
    setExpanded(null);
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
    <div className="space-y-4">
      {/* نوار کنترل و فیلتر صندوق */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-2 text-[13px] font-bold text-forest-ink tabular-nums">
            <Inbox className="size-4 text-sky-brand" aria-hidden="true" />
            {total > 0 ? `${toFa(total)} اعلان` : "صندوق خالی است"}
            {unread > 0 ? (
              <span className="text-xs font-bold text-bad">
                · {toFa(unread)} نخوانده
              </span>
            ) : null}
          </p>

          {rows.length > 0 ? (
            <div className="flex items-center gap-1 rounded-xl border border-line bg-sand/50 p-1">
              {(
                [
                  ["all", "همه"],
                  ["unread", "خوانده‌نشده"],
                  ["alerts", "هشدارها"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0",
                    filter === k
                      ? "bg-card text-forest-ink shadow-2xs"
                      : "text-smoke hover:text-forest-ink"
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {unread > 0 ? (
            <button
              type="button"
              onClick={() => void markAll()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-forest-ink transition-colors hover:bg-sand whitespace-nowrap shrink-0"
            >
              <CheckCheck className="size-3.5 text-ok" aria-hidden="true" />
              خواندن همه
            </button>
          ) : null}
          {total > 0 ? (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              title="پاک کردن همهٔ اعلان‌های صندوق شما"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-bad transition-colors hover:bg-bad-tint whitespace-nowrap shrink-0"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              حذف همه
            </button>
          ) : null}
        </div>
      </div>

      {/* فهرست اعلان‌ها */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card px-4 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sand text-sky-brand">
            <Bell className="size-5.5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[14px] font-bold text-forest-ink">اعلانی ندارید</p>
          <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-6 text-smoke">
            هشدارهای هواشناسی، اطلاع‌رسانی برنامه‌ها و پیام‌های مدیران همین‌جا نمایش داده می‌شوند.
          </p>
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card px-4 py-10 text-center text-sm text-smoke">
          در این صفحه اعلانی مطابق فیلتر انتخابی نیست.
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="ms-2 font-bold text-sky-brand hover:underline"
          >
            نمایش همه
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {visibleRows.map((n) => {
            const Icon = notifIcon(n.kind, n.icon);
            const isExpanded = expanded === n.id;
            const isDeleting = deleting === n.id;
            const kindText = isAdminNotification(n)
              ? n.kind === "system"
                ? "اعلان به مدیر"
                : `اعلان به مدیر · ${KIND_LABEL[n.kind] ?? ""}`
              : KIND_LABEL[n.kind] ?? "";

            return (
              <li key={n.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => void openItem(n)}
                  onKeyDown={(e) => e.key === "Enter" && void openItem(n)}
                  className={cn(
                    "group flex w-full cursor-pointer items-start gap-3.5 px-4 py-4 text-right transition-colors hover:bg-sand/45",
                    !n.read && "bg-sky-brand/[0.04]"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border",
                      n.level === "danger"
                        ? "border-bad/25 bg-bad/10 text-bad"
                        : n.level === "warning"
                          ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : !n.read
                            ? "border-sky-brand/25 bg-sky-brand/10 text-sky-brand"
                            : "border-line bg-sand/60 text-forest-ink"
                    )}
                  >
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-[14px] leading-snug",
                          !n.read ? "font-extrabold text-forest-ink" : "font-bold text-ink"
                        )}
                      >
                        {n.title}
                      </span>
                      <span className="text-[11px] text-smoke tabular-nums shrink-0">
                        {timeAgoFa(n.createdAt)}
                      </span>
                    </div>

                    {n.body ? (
                      <p
                        className={cn(
                          "mt-1 text-[12.5px] leading-6 text-smoke",
                          compact ? "line-clamp-2" : isExpanded ? "" : "line-clamp-3"
                        )}
                      >
                        {n.body}
                      </p>
                    ) : null}

                    {/* متادیتای یک‌دست بدون کپسول اضافی */}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-smoke/85">
                      {!n.read ? (
                        <>
                          <span className="font-bold text-sky-brand">جدید</span>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : null}
                      {kindText ? (
                        <>
                          <span>{kindText}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : null}
                      <span>{n.actor}</span>
                      {n.link ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 font-bold text-sky-brand group-hover:underline">
                            مشاهده صفحه
                            <ChevronLeft className="size-3" aria-hidden="true" />
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    {n.read ? (
                      <Check className="size-4 text-ok/70" aria-label="خوانده شده" />
                    ) : null}
                    <button
                      type="button"
                      title="حذف این اعلان از صندوق شما"
                      aria-label="حذف این اعلان"
                      disabled={isDeleting}
                      onClick={(e) => {
                        e.stopPropagation();
                        void removeSingle(n.id);
                      }}
                      className="grid size-8 place-items-center rounded-lg text-smoke/60 transition-colors hover:bg-bad-tint hover:text-bad disabled:opacity-40"
                    >
                      {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* صفحه‌بندی */}
      {pageCount > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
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
                  "grid size-9 place-items-center rounded-lg text-sm font-bold transition-colors tabular-nums",
                  p === safePage
                    ? "bg-forest text-white"
                    : "border border-line bg-card text-smoke hover:border-forest hover:text-forest-ink"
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
      ) : null}

      {/* دیالوگ تایید حذف همه (جایگزین window.confirm) */}
      <AlertDialog open={confirmClearAll} onOpenChange={setConfirmClearAll}>
        <AlertDialogContent className="sm:max-w-[400px]">
          <AlertDialogHeader className="text-right">
            <AlertDialogTitle className="text-forest-ink">پاک کردن همهٔ اعلان‌ها؟</AlertDialogTitle>
            <AlertDialogDescription className="leading-7">
              همهٔ اعلان‌های صندوق شما پاک می‌شوند. این عملیات فقط برای حساب خودتان است و قابل بازگشت نیست.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-row-reverse sm:justify-start">
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void removeAll();
              }}
              disabled={clearingAll}
              className="bg-bad text-white hover:bg-bad/90 focus-visible:ring-bad/40"
            >
              {clearingAll ? "در حال حذف…" : "بله، همه پاک شوند"}
            </AlertDialogAction>
            <AlertDialogCancel disabled={clearingAll} className="mt-0 sm:mt-0">
              انصراف
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
