"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Hourglass } from "lucide-react";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

/**
 * Live countdown to a program departure. `iso` is «YYYY-MM-DD» (legacy rows —
 * departure assumed 08:00 Tehran) or «YYYY-MM-DDTHH:mm» (real departure time
 * from the admin form). Renders placeholder boxes on the server, ticks every
 * second once mounted. `variant="boxes"` = segmented cards; `variant="inline"`
 * = one compact line for chips/sticky bars.
 */

const empty = { days: 0, hours: 0, mins: 0, secs: 0 };

function diffParts(target: number, now: number) {
  const ms = Math.max(0, target - now);
  const total = Math.floor(ms / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    mins: Math.floor((total % 3600) / 60),
    secs: total % 60,
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function Countdown({
  iso,
  variant = "boxes",
  className,
}: {
  iso: string;
  variant?: "boxes" | "inline";
  className?: string;
}) {
  // Hydration guard — time-dependent output must only render on the client
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!mounted) return;
    // First update arrives on the next tick — `now` is already the client
    // mount time from useState's lazy initializer, so no sync setState here.
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mounted]);

  // ساعت اعزام واقعی از ISO («…THH:mm») — ردیف‌های قدیمی فقط تاریخ‌اند → فرض ۰۸:۰۰ تهران
  const [isoDate, isoTime] = iso.trim().split("T");
  const departureClock =
    isoTime && /^\d{2}:\d{2}/.test(isoTime) ? `${isoTime.slice(0, 5)}:00` : "08:00:00";
  const target = new Date(`${isoDate}T${departureClock}+03:30`).getTime();
  const past = target - (mounted ? now : 0) <= 0;

  if (variant === "inline") {
    if (!mounted || past) return null;
    const p = diffParts(target, now);
    const label =
      p.days > 0
        ? `${toFa(p.days)} روز و ${toFa(p.hours)} ساعت`
        : p.hours > 0
          ? `${toFa(p.hours)} ساعت و ${toFa(p.mins)} دقیقه`
          : `${toFa(p.mins)} دقیقه`;
    return (
      <span className={cn("inline-flex items-center gap-1.5 font-bold tabular-fa", className)} dir="rtl">
        <Hourglass className="size-3.5 shrink-0" aria-hidden="true" />
        {label} مانده
      </span>
    );
  }

  const p = mounted ? diffParts(target, now) : empty;
  const cells = [
    { v: p.days, l: "روز" },
    { v: p.hours, l: "ساعت" },
    { v: p.mins, l: "دقیقه" },
    { v: p.secs, l: "ثانیه" },
  ];

  return (
    <div
      className={cn("flex items-stretch gap-2 sm:gap-2.5", className)}
      role="timer"
      aria-label={`زمان باقی‌مانده تا شروع برنامه: ${toFa(p.days)} روز و ${toFa(p.hours)} ساعت`}
      dir="rtl"
    >
      {cells.map((c, i) => (
        <div
          key={c.l}
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border min-w-[64px] sm:min-w-[74px] px-2 sm:px-3 py-2.5",
            i === 3
              ? "border-sun/50 bg-sun-tint text-sun-deep shadow-card"
              : "border-line bg-card text-forest-ink"
          )}
        >
          <span
            className={cn(
              "font-display text-2xl sm:text-3xl leading-none pt-1 tabular-fa",
              i === 3 && "animate-pulse-soft"
            )}
          >
            {toFa(pad2(c.v))}
          </span>
          <span className="text-[11px] text-smoke mt-1.5">{c.l}</span>
        </div>
      ))}
    </div>
  );
}
