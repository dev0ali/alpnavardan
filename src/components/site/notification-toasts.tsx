"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CloudRain,
  Megaphone,
  Mountain,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { navigate, useHashRoute } from "@/hooks/use-hash-route";
import { useAuth } from "@/lib/admin-auth-client";

/**
 * توست کامپکت اعلانِ جدید — بالای صفحه نمایش داده می‌شود (خواستهٔ کاربر):
 * نسخهٔ کوتاه‌شده (حدود دو خط + «…») نه کل اعلان؛ با کلیک، کاربر به صندوق
 * اعلان‌های خودش در /notifications می‌رود.
 *
 * - هر ۶۰ ثانیه و با فوکوس پنجره چک می‌کند — همان کش/پول زنگولهٔ هدر
 *   (کلید یکسان) پس درخواست تکراری نمی‌زند.
 * - اولین بار فقط فهرست شناسه‌ها را می‌سازد (بدون توست)؛ از آن به بعد
 *   هر اعلانِ تازه‌ای که بیاید توست کوچک بالا می‌آورد.
 * - روی خود صفحهٔ صندوق اعلان‌ها توست نمی‌آید (کاربر همان‌جا می‌بیند).
 * - فقط برای کاربر واردشده فعال است؛ مهمان هیچ‌وقت نمی‌بیند.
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

interface NotifLite {
  id: string;
  kind: string;
  title: string;
  body: string;
  icon: string;
  level: "info" | "warning" | "danger";
  createdAt: string;
}

interface ActiveToast extends NotifLite {
  toastId: number;
}

const TOAST_MS = 7000;
const MAX_TOASTS = 3;
/** فقط اعلان‌های تازه (۱۵ دقیقهٔ اخیر) توست می‌گیرند — نه موارد قدیمی */
const FRESH_WINDOW_MS = 15 * 60 * 1000;

let toastSeq = 1;

export function NotificationToasts() {
  const session = useAuth((s) => s.user);
  const { path } = useHashRoute();
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const seenRef = useRef<Set<string> | null>(null);

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      fetch("/api/notifications?limit=12")
        .then(async (r) => {
          if (r.status === 401) return { items: [] as NotifLite[], unread: 0, total: 0 };
          const d = (await r.json()) as { items?: NotifLite[]; unread?: number; total?: number };
          return { items: d.items ?? [], unread: d.unread ?? 0, total: d.total ?? 0 };
        })
        .catch(() => ({ items: [] as NotifLite[], unread: 0, total: 0 })),
    enabled: !!session,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  // خروج/تعویض کاربر: پاک‌سازی توست‌ها با الگوی رسمی «تنظیم state هنگام
  // رندر» (setState همگام داخل افکت ممنوع است)؛ ریست seenRef فقط داخل
  // افکت انجام می‌شود (نوشتن ref در رندر مجاز نیست)
  const [prevSession, setPrevSession] = useState(session);
  if (session !== prevSession) {
    setPrevSession(session);
    setToasts([]);
  }

  const sessionRef = useRef(session);
  useEffect(() => {
    const sessionChanged = sessionRef.current !== session;
    sessionRef.current = session;
    if (!session) {
      seenRef.current = null;
      return;
    }
    if (sessionChanged) seenRef.current = null;
    const items = data?.items ?? [];
    if (items.length === 0 && seenRef.current === null) return;

    // اولین بار: فقط ساخت فهرست شناسه‌ها — بدون توست
    if (seenRef.current === null) {
      seenRef.current = new Set(items.map((n) => n.id));
      return;
    }

    const now = Date.now();
    const fresh = items.filter(
      (n) => !seenRef.current!.has(n.id) && now - new Date(n.createdAt).getTime() < FRESH_WINDOW_MS
    );
    for (const n of items) seenRef.current.add(n.id);

    if (fresh.length > 0 && path !== "notifications") {
      setToasts((prev) => {
        const next = [...prev, ...fresh.slice(0, MAX_TOASTS).map((n) => ({ ...n, toastId: toastSeq++ }))];
        return next.slice(-MAX_TOASTS);
      });
    }
  }, [data, session, path]);

  const dismiss = (toastId: number) => setToasts((prev) => prev.filter((t) => t.toastId !== toastId));

  if (!session || toasts.length === 0) return null;

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed inset-x-0 top-4 z-[90] flex flex-col items-center gap-2 px-4"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <ToastCard
          key={t.toastId}
          toast={t}
          onClose={() => dismiss(t.toastId)}
          onOpen={() => {
            dismiss(t.toastId);
            navigate("notifications");
          }}
        />
      ))}
    </div>
  );
}

function ToastCard({
  toast,
  onClose,
  onOpen,
}: {
  toast: ActiveToast;
  onClose: () => void;
  onOpen: () => void;
}) {
  useEffect(() => {
    const t = window.setTimeout(onClose, TOAST_MS);
    return () => window.clearTimeout(t);
  }, [onClose]);

  const Icon = NOTIF_ICON[toast.icon] ?? NOTIF_ICON[toast.kind] ?? Bell;
  const isWarn = toast.level === "warning" || toast.level === "danger";

  return (
    <div
      className={cn(
        "pointer-events-auto w-full max-w-md animate-in-fa overflow-hidden rounded-2xl border bg-card shadow-card",
        isWarn ? "border-sun/50" : "border-forest/30"
      )}
    >
      <div className="flex items-start gap-3 p-3.5">
        <span
          className={cn(
            "mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl",
            isWarn ? "bg-sun-tint text-sun-deep" : "bg-forest-tint text-forest-ink"
          )}
        >
          <Icon className="size-4.5" />
        </span>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-right">
          <p className="truncate text-[13px] font-extrabold text-forest-ink">{toast.title}</p>
          {toast.body && (
            <p className="mt-1 line-clamp-2 text-[11.5px] leading-5 text-smoke">
              {toast.body}
              <span className="font-bold text-forest"> …</span>
            </p>
          )}
          <p className="mt-1.5 text-[10.5px] font-bold text-forest">مشاهده در صندوق اعلان‌های من</p>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="grid size-6 shrink-0 place-items-center rounded-lg text-smoke transition-colors hover:bg-sand hover:text-forest-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className={cn("h-1 w-full", isWarn ? "bg-sun/60" : "bg-forest/50")} />
    </div>
  );
}
