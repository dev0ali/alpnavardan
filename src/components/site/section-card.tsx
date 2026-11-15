"use client";

/* ═══════════════════════════════════════════════════════════════════════════
   کارت‌های محتوایی صفحه‌های جزئیات — الگوی مرجع «surface»
   ───────────────────────────────────────────────────────────────────────────
   هر بخش صفحه از یک تیتر و یک باکس محتوا تشکیل می‌شود: تیتر بیرون از باکس
   و روی پس‌زمینهٔ صفحه می‌نشیند (نوار طلایی در لبهٔ آغاز — راست در RTL — و
   آیکون آبی برند)، و محتوا داخل باکس سفید با گوشهٔ نرم، حاشیهٔ مویی و سایهٔ
   ملایم قرار می‌گیرد. صفحهٔ جزئیات برنامه از همین دو قطعه استفاده می‌کند تا
   با باکس زیر هیرو و کارت‌های ستون کنار هم‌خانواده بماند.
   ═══════════════════════════════════════════════════════════════════════════ */

import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * بخش محتوایی صفحهٔ جزئیات — تیتر بیرون از باکس، محتوا داخل کارت سفید.
 * `titleId` هم‌زمان روی تیتر و به‌عنوان `aria-labelledby` روی خود بخش می‌نشیند.
 */
export function SectionCard({
  children,
  className,
  title,
  titleId,
  icon,
  aside,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  /** تیتر بخش — بیرون از باکس و روی پس‌زمینهٔ صفحه رندر می‌شود */
  title?: ReactNode;
  /** شناسهٔ تیتر — اتصال `aria-labelledby` و اسکرول لنگر */
  titleId?: string;
  /** آیکون آبی برند کنار تیتر */
  icon?: LucideIcon;
  /** محتوای سمت چپ تیتر (شمارندهٔ لوازم، دکمهٔ دانلود و …) */
  aside?: ReactNode;
} & Omit<ComponentProps<"section">, "className" | "children">) {
  return (
    <section
      {...rest}
      aria-labelledby={titleId ?? (rest as { "aria-labelledby"?: string })["aria-labelledby"]}
      className={cn("min-w-0", className)}
    >
      {title != null ? (
        <SectionHead id={titleId} icon={icon} title={title} aside={aside} />
      ) : null}
      <div className="rounded-3xl border border-line bg-card p-5 shadow-card sm:p-7 lg:p-8">
        {children}
      </div>
    </section>
  );
}

/** کارت ستون کنار (جزئیات ثبت‌نام، امتیاز، مدارک…) — پدینگ کمی جمع‌تر */
export function SideCard({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
} & Omit<ComponentProps<"div">, "className" | "children">) {
  return (
    <div className={cn("rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6", className)} {...rest}>
      {children}
    </div>
  );
}

/** تیتر یکنواخت بخش‌ها — نوار طلایی + آیکون آبی + عنوان (بیرون از باکس) */
export function SectionHead({
  id,
  icon: Icon,
  title,
  aside,
  className,
}: {
  id?: string;
  icon?: LucideIcon;
  title: ReactNode;
  /** محتوای سمت چپ تیتر (شمارندهٔ لوازم، دکمهٔ دانلود و …) */
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-center justify-between gap-3", className)}>
      <h2
        id={id}
        className="flex items-center gap-2.5 border-s-4 border-sun ps-3 text-2xl font-extrabold text-forest-ink"
      >
        {Icon ? <Icon className="size-5.5 shrink-0 text-sky-brand" aria-hidden="true" /> : null}
        {title}
      </h2>
      {aside}
    </div>
  );
}
