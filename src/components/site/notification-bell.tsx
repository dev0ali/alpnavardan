"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellRing,
  Check,
  CloudRain,
  Inbox,
  Megaphone,
  Mountain,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";

/**
 * زنگولهٔ صندوق اعلانات — کنار نام کاربری در هدر، فقط بعد از ورود (خواستهٔ
 * کاربر). پیش‌نمایش فشردهٔ اعلان‌های اخیر است؛ خواندن کامل در صفحهٔ
 * «صندوق اعلان‌های من» (/notifications) انجام می‌شود.
 *
 * با باز شدن پاپ‌اور و دیده‌شدن اعلان‌ها، نشان قرمز (نخوانده) پاک می‌شود —
 * «دیدن = خواندن». هر ۶۰ ثانیه و با فوکوس پنجره رفرش می‌شود.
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

/** «۵ دقیقه پیش» — زمان نسبی فارسی. */
function timeAgoFa(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "همین حالا";
  if (min < 60) return `${toFa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${toFa(d)} روز پیش`;
  return "";
}

interface NotifItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  icon: string;
  level: "info" | "warning" | "danger";
  createdAt: string;
  read: boolean;
}

export function NotificationBell({ onHero = false }: { onHero?: boolean }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      fetch("/api/notifications?limit=30")
        .then(async (r) => {
          if (r.status === 401) return { items: [] as NotifItem[], unread: 0, total: 0 };
          const d = (await r.json()) as { ok?: boolean; items?: NotifItem[]; unread?: number; total?: number };
          return { items: d.items ?? [], unread: d.unread ?? 0, total: d.total ?? 0 };
        })
        .catch(() => ({ items: [] as NotifItem[], unread: 0, total: 0 })),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  const unread = data?.unread ?? 0;
  const items = data?.items ?? [];

  const markAll = async () => {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => null);
    void qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const openItem = async (n: NotifItem) => {
    if (!n.read) {
      void fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [n.id] }),
      }).then(() => qc.invalidateQueries({ queryKey: ["notifications"] }));
    }
    setOpen(false);
    if (n.link) navigate(n.link.replace(/^\//, ""));
    else navigate("notifications");
  };

  // «دیدن = خواندن»: پاپ‌اور که باز ماند، پس از مکث کوتاه همهٔ اعلان‌ها
  // خوانده علامت می‌خورند تا نشان قرمز زنگوله پاک شود؛ اگر پیش از موعد
  // بسته شود، تایمر لغو می‌شود و اعلان‌ها نخوانده می‌مانند.
  useEffect(() => {
    if (!open || unread === 0) return;
    const t = window.setTimeout(() => {
      void fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      })
        .then(() => qc.invalidateQueries({ queryKey: ["notifications"] }))
        .catch(() => null);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [open, unread, qc]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`اعلان‌ها${unread > 0 ? ` — ${toFa(unread)} مورد نخوانده` : ""}`}
          title="اعلان‌ها"
          className={cn(
            "relative size-10 grid place-items-center rounded-full border transition-colors",
            onHero
              ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
              : "border-line bg-card text-ink/70 hover:text-forest-ink hover:border-forest/40"
          )}
        >
          {unread > 0 ? <BellRing className="size-4.5" /> : <Bell className="size-4.5" />}
          {unread > 0 && (
            <span className="absolute -top-1 -left-1 min-w-4.5 h-4.5 px-1 rounded-full bg-bad text-white text-[10px] font-bold grid place-items-center shadow-card">
              {toFa(unread > 99 ? "۹۹+" : unread)}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" dir="rtl" className="w-[360px] max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-extrabold text-forest-ink">اعلان‌ها</p>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => void markAll()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-forest hover:bg-forest-tint transition-colors"
            >
              <Check className="size-3.5" />
              خواندن همه
            </button>
          )}
        </div>

        <div className="max-h-[420px] overflow-y-auto overscroll-contain">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-full bg-forest-tint text-forest-ink">
                <Inbox className="size-5" />
              </span>
              <p className="mt-2.5 text-[13px] font-bold text-forest-ink">اعلانی ندارید</p>
              <p className="mt-1 text-[11px] text-smoke">اعلان‌های جدید همین‌جا نمایش داده می‌شوند.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {items.slice(0, 8).map((n) => {
                const Icon = notifIcon(n.kind, n.icon);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => void openItem(n)}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-right transition-colors hover:bg-sand/60",
                        !n.read && "bg-lake-tint/30"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl",
                          n.level === "warning" || n.level === "danger"
                            ? "bg-sun-tint text-sun-deep"
                            : "bg-forest-tint text-forest-ink"
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[12.5px] font-bold text-forest-ink">{n.title}</span>
                          {!n.read && <span className="size-2 shrink-0 rounded-full bg-bad" aria-label="نخوانده" />}
                        </span>
                        {n.body && <span className="mt-1 line-clamp-2 block text-[11px] leading-5 text-smoke">{n.body}</span>}
                        <span className="mt-1 block text-[10px] text-smoke/70">{timeAgoFa(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-line p-2.5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("notifications");
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-forest-tint px-3 py-2 text-[12px] font-extrabold text-forest-ink transition-colors hover:bg-forest hover:text-white"
          >
            <Inbox className="size-4" />
            مشاهدهٔ همه در صندوق اعلان‌های من
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
