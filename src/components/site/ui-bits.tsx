"use client";

import { AppLink as Link } from "@/components/site/app-link";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView } from "framer-motion";
import { ChevronLeft, ChevronRight, Gauge, Star, SearchX, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { difficultyColor, statusColor, toFa, faNumber } from "@/lib/fa";
import { previewSrc, thumbSrc } from "@/lib/media-preview";
import type { CSSProperties, ReactNode } from "react";

/* ── Section header: vertical forest→sun accent bar + optional «مشاهده همه ‹» link (chevron points left) ──
    Rises softly into view once when scrolled to (respects reduced motion via framer defaults). */
const headerReveal = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const },
};

export function SectionHeader({
  title,
  linkHref,
  linkLabel = "مشاهده همه",
  subtitle,
  center,
  kicker,
  accent,
}: {
  title: string;
  linkHref?: string;
  linkLabel?: string;
  subtitle?: string;
  center?: boolean;
  /** برچسب کوچک بالای عنوان (مثل «فرصت‌های صعود») — خطِ کوتاه آبی + متن */
  kicker?: string;
  /** رنگ متن و خطِ kicker — پیش‌فرض آبی؛ در صفحهٔ اصلی «رنگ تاکیدی هیرو» پنل تزریق می‌شود */
  accent?: string;
}) {
  const Kicker = kicker ? (
    <span
      aria-hidden="true"
      className={cn("inline-flex items-center gap-2 text-[13px] font-bold select-none", !accent && "text-lake")}
      /* متن و خط هر دو «رنگ تاکیدی هیرو» می‌گیرند — بدون accent آبی پیش‌فرض می‌ماند */
      style={accent ? { color: accent } : undefined}
    >
      <span className={cn("h-[2px] w-6 rounded-full", !accent && "bg-lake/80")} style={accent ? { background: accent } : undefined} />
      {kicker}
    </span>
  ) : null;
  if (center) {
    return (
      <motion.div {...headerReveal} className="flex flex-col items-center text-center mb-8">
        {Kicker ? <span className="flex flex-col items-center gap-2 mb-2">{Kicker}</span> : <span className="peak-divider h-3 w-[72px] mb-3" aria-hidden="true" />}
        <h2 className="text-[22px] md:text-[28px] text-forest-ink leading-snug">{title}</h2>
        {subtitle && <p className="text-smoke text-[15px] mt-1.5">{subtitle}</p>}
      </motion.div>
    );
  }
  return (
    <motion.div {...headerReveal} className="flex items-end justify-between gap-4 mb-8">
      <div>
        {Kicker ? (
          <div className="mb-2">{Kicker}</div>
        ) : (
          <span aria-hidden="true" className="sr-only">بخش</span>
        )}
        <div className="flex items-center gap-3">
          {!kicker && <span aria-hidden="true" className="shrink-0 h-7 w-1.5 rounded-full bg-gradient-to-b from-forest to-lake" />}
          <h2 className="text-[22px] md:text-[28px] text-forest-ink leading-snug">{title}</h2>
        </div>
        {subtitle && <p className="text-smoke text-[15px] mt-1.5 pr-[18px]">{subtitle}</p>}
      </div>
      {linkHref && (
        <Link
          href={linkHref}
          className="shrink-0 inline-flex items-center gap-1 text-[15px] font-medium text-lake hover:text-forest-ink transition-colors group pb-1"
        >
          {linkLabel}
          <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
        </Link>
      )}
    </motion.div>
  );
}

/* ── Reveal: کارت‌ها هنگام اسکرول نرم بالا می‌آیند (یک‌بار، با رعایت reduced-motion) ── */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-36px" }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] as const, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ── Animated Persian count-up (hero stats) — starts when scrolled into view ── */
export function CountUp({
  value,
  plus = false,
  className,
  style,
}: {
  value: number;
  plus?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const [display, setDisplay] = useState("۰");

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, {
      duration: 1.5,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(faNumber(Math.round(v))),
    });
    return () => controls.stop();
  }, [inView, value]);

  return (
    <span ref={ref} className={cn("tabular-fa", className)} style={style}>
      {display}
      {plus && "+"}
    </span>
  );
}

/* ── Difficulty badge: آسان green · متوسط amber · دشوار warning · دشوار-فنی danger ── */
export function DifficultyBadge({ difficulty, className }: { difficulty: string; className?: string }) {
  const c = difficultyColor(difficulty);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold h-6",
        c.bg,
        c.text,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", c.dot)} />
      {difficulty}
    </span>
  );
}

/* ── Difficulty pill — همان بج «درجه سختی» هیروی گزارش سفر (کهربایی + گیج):
      هیروی گزارش سفر از همین کامپوننت استفاده می‌کند؛ کارت برنامه‌ها طبق
      خواستهٔ جدید کاربر، درجه سختی را با آیکون گیج + متن در گرید مشخصات نشان می‌دهد. ── */
export function DifficultyPill({ difficulty, className }: { difficulty: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-on-sun",
        className
      )}
    >
      <Gauge className="size-3.5" aria-hidden="true" />
      {difficulty}
    </span>
  );
}

/* رنگ‌های توپُر بج وضعیت — برای هیروی روی عکس (درخواست کاربر: متن خواناتر، بدون سایه).
   نسخهٔ tint برای کارت‌های روی زمینهٔ روشن باقی می‌ماند. */
const STATUS_SOLID_COLORS: Record<string, string> = {
  "در حال ثبت‌نام": "bg-ok text-white",
  "تکمیل ظرفیت": "bg-bad text-white",
  "در حال اجرا": "bg-lake text-white",
  "به‌زودی": "bg-sun text-ink-on-sun",
  "پایان یافته": "bg-white/90 text-smoke border border-line",
  "لغو شده": "bg-bad text-white",
};

export function StatusBadge({
  status,
  className,
  solid = false,
}: {
  status: string;
  className?: string;
  /** پس‌زمینهٔ توپُر پرکنتراست — برای هیروی روی عکس؛ پیش‌فرض tint می‌ماند */
  solid?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold h-6 [text-shadow:none]",
        solid ? (STATUS_SOLID_COLORS[status] ?? "bg-smoke text-white") : statusColor(status),
        className
      )}
    >
      {status}
    </span>
  );
}

/* ── Stars ── */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`امتیاز ${toFa(rating)} از ۵`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={cn("size-3.5", i < Math.round(rating) ? "fill-sun text-sun" : "fill-line text-line")} />
      ))}
    </span>
  );
}

/* ── Breadcrumb: خانه rightmost, chevrons point LEFT, last item = current.
      حالت «dark» (روی عکس هیرو): هر لیبل مثل بج‌های شیشه‌ای هیرو — پس‌زمینهٔ
      سفیدِ محو + blur — و جداکننده‌ها کاملاً سفید. ── */
export function Breadcrumb({
  items,
  tone = "light",
}: {
  items: { label: string; href?: string }[];
  /** «dark» = روی تصویر هیرو، با لیبل‌های شیشه‌ای و متن سفید */
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <nav
      aria-label="مسیر صفحه"
      className={cn(
        "flex flex-wrap items-center gap-x-1.5 gap-y-1",
        dark ? "text-sm text-white" : "gap-x-1 text-xs text-smoke"
      )}
    >
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && (
            <ChevronLeft
              className={cn("size-4 shrink-0", dark ? "text-white" : "opacity-50")}
              aria-hidden="true"
            />
          )}
          {item.href ? (
            <Link
              href={item.href}
              className={cn(
                "transition-colors",
                dark
                  ? "inline-flex items-center rounded-full bg-white/15 px-3 py-1 font-medium text-white backdrop-blur-md hover:bg-white/25"
                  : "hover:text-forest-ink"
              )}
            >
              {item.label}
            </Link>
          ) : (
            <span
              className={cn(
                dark
                  ? "inline-flex items-center rounded-full bg-white/15 px-3 py-1 font-medium text-white backdrop-blur-md"
                  : "font-medium text-smoke"
              )}
            >
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

/* ── Empty state (audit #15) ── */
export function EmptyState({
  title,
  text,
  actionLabel,
  onAction,
}: {
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="relative overflow-hidden flex flex-col items-center justify-center text-center py-16 px-6 bg-card rounded-2xl border border-dashed border-line">
      {/* decorative mountain ridge + soft sun glow */}
      <svg
        viewBox="0 0 400 90"
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 w-full h-20 text-forest/10"
        preserveAspectRatio="none"
      >
        <path d="M0,90 L60,38 L110,72 L170,18 L230,68 L290,30 L345,60 L400,26 L400,90 Z" fill="currentColor" />
        <path d="M0,90 L50,62 L105,84 L160,52 L215,86 L275,58 L330,84 L400,60 L400,90 Z" fill="currentColor" opacity="0.6" />
      </svg>
      <div
        aria-hidden="true"
        className="absolute top-10 left-1/2 -translate-x-1/2 size-40 rounded-full bg-sun/10 blur-2xl pointer-events-none"
      />
      <div className="relative h-24 w-24 rounded-full bg-sand grid place-items-center mb-5 ring-4 ring-sun/10">
        <SearchX className="size-10 text-smoke" strokeWidth={1.5} />
      </div>
      <h3 className="relative text-xl text-forest-ink">{title}</h3>
      <p className="relative text-smoke text-[15px] mt-2 max-w-sm leading-7">{text}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="relative mt-5 inline-flex items-center gap-2 rounded-lg bg-forest px-5 h-11 text-white text-[15px] font-medium cursor-pointer hover:bg-forest-deep transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/* ── Active filter chips (audit #14) ── */
export function ActiveChips({ chips, onClearAll }: { chips: { key: string; label: string; onRemove: () => void }[]; onClearAll: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <span key={chip.key} className="inline-flex items-center gap-1.5 rounded-full bg-forest-tint text-forest-ink pl-2 pr-3 py-1 text-[13px] font-medium">
          {chip.label}
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`حذف فیلتر ${chip.label}`}
            className="size-5 rounded-full grid place-items-center cursor-pointer hover:bg-forest hover:text-white transition-colors"
          >
            ✕
          </button>
        </span>
      ))}
      <button type="button" onClick={onClearAll} className="text-[13px] font-medium text-bad cursor-pointer hover:underline underline-offset-4 mr-1">
        پاک کردن همه
      </button>
    </div>
  );
}

/* ── RTL pagination: ۱ rightmost; «قبلی» on right with →, «بعدی» on left with ← ── */
export function PaginationRTL({
  page,
  totalPages,
  onChange,
  alwaysShow = false,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
  /** true = شماره صفحات حتی با ۱ صفحه هم بماند (مثل /reports) */
  alwaysShow?: boolean;
}) {
  if (totalPages <= 1 && !alwaysShow) return null;
  const pages: (number | "…")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("…");
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i);
    if (page < totalPages - 2) pages.push("…");
    pages.push(totalPages);
  }
  return (
    <nav aria-label="صفحه‌بندی" className="flex items-center justify-center gap-1.5 mt-10">
      <button
        onClick={() => onChange(page - 1)}
        disabled={page === 1}
        className="inline-flex items-center gap-1 h-10 px-4 rounded-lg border border-line bg-card text-sm font-medium hover:border-[#0284c7] hover:text-[#0284c7] transition-colors disabled:opacity-40 disabled:pointer-events-none"
      >
        <ChevronRight className="size-4" />
        قبلی
      </button>
      {pages.map((p, i) =>
        p === "…" ? (
          <span key={`e${i}`} className="w-8 text-center text-smoke select-none">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onChange(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              "size-10 rounded-lg text-sm font-bold transition-colors",
              p === page
                ? "bg-[#0284c7] text-white shadow-card"
                : "bg-card border border-line text-ink hover:border-[#0284c7] hover:text-[#0284c7]"
            )}
          >
            {toFa(p)}
          </button>
        )
      )}
      <button
        onClick={() => onChange(page + 1)}
        disabled={page === totalPages}
        className="inline-flex items-center gap-1 h-10 px-4 rounded-lg border border-line bg-card text-sm font-medium hover:border-[#0284c7] hover:text-[#0284c7] transition-colors disabled:opacity-40 disabled:pointer-events-none"
      >
        بعدی
        <ChevronLeft className="size-4" />
      </button>
    </nav>
  );
}

/* ── User avatar — عکس پروفایل اعضا؛ بدون عکس، «آیکون کاربر» نشان داده می‌شود
      (خواستهٔ کاربر: به‌جای حروف اول نام، آیکون کاربر داخل دایره). نمایش دایره‌ای
      با CSS انجام می‌شود — فایل ذخیره‌شده مربع است. ── */
export function UserAvatar({
  name,
  size = 48,
  ring = false,
  className,
  /** عکس پروفایل — داده شد، به‌جای آیکون، عکس نمایش داده می‌شود */
  src,
  thumb = false,
}: {
  name: string;
  size?: number;
  ring?: boolean;
  className?: string;
  src?: string;
  thumb?: boolean;
}) {
  if (src) {
    // آواتارهای /uploads/... از سرو پویای رسانه خوانده می‌شوند — فایل‌های
    // آپلودشده در زمان اجرا بدون ری‌استارت سرور هم بلافاصله سرو می‌شوند.
    const avatarSrc = thumb ? thumbSrc(src) : previewSrc(src);
    return (
      <span
        className={cn(
          "inline-grid place-items-center overflow-hidden rounded-full select-none shrink-0 bg-sand",
          ring && "ring-3 ring-forest/30 ring-offset-2 ring-offset-cream",
          className
        )}
        style={{ width: size, height: size }}
      >
        <img src={avatarSrc} alt={`عکس پروفایل ${name}`} className="size-full object-cover" loading="lazy" />
      </span>
    );
  }
  // کاربر بدون عکس پروفایل — آیکون کاربر روی دایرهٔ گرادیانی جنگل
  const iconSize = Math.max(11, Math.round(size * 0.55));
  return (
    <span
      className={cn(
        "inline-grid place-items-center rounded-full bg-gradient-to-br from-forest to-forest-deep text-white select-none shrink-0",
        ring && "ring-3 ring-forest/30 ring-offset-2 ring-offset-cream",
        className
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <UserRound style={{ width: iconSize, height: iconSize }} strokeWidth={2} />
    </span>
  );
}

/* ── Skeletons ── */
export function CardSkeleton() {
  return (
    <div className="rounded-2xl bg-card border border-line overflow-hidden">
      <div className="aspect-[16/9] skeleton-fa" />
      <div className="p-5 space-y-3">
        <div className="h-5 w-3/4 rounded skeleton-fa" />
        <div className="h-4 w-1/2 rounded skeleton-fa" />
        <div className="h-10 w-full rounded-lg skeleton-fa" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

/* ── Info boxes for articles (no emoji — Lucide icons, audit #9) ── */
export function InfoBox({ variant, children }: { variant: "tip" | "warn" | "check"; children: ReactNode }) {
  const styles = {
    tip: { bg: "bg-lake-tint border-lake/30", text: "text-lake", label: "نکته" },
    warn: { bg: "bg-warn-tint border-warn/40", text: "text-warn", label: "هشدار" },
    check: { bg: "bg-ok-tint border-ok/30", text: "text-ok", label: "چک‌لیست" },
  }[variant];
  return (
    <div className={cn("rounded-xl border p-4 flex gap-3", styles.bg)}>
      <span className={cn("font-bold text-sm shrink-0 mt-0.5", styles.text)}>{styles.label}:</span>
      <div className="text-[15px] leading-8 text-ink">{children}</div>
    </div>
  );
}
