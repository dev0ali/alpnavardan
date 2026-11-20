"use client";

import { cn } from "@/lib/utils";
import { Breadcrumb } from "@/components/site/ui-bits";

export interface CrumbItem {
  label: string;
  href?: string;
}

/** آیتم اول همهٔ مسیرها — خانه */
export const HOME_CRUMB: CrumbItem = { label: "خانه", href: "/" };

/**
 * نوار مسیر (breadcrumb) صفحه‌ها — بالای هیرو/سکشن اول هر صفحه.
 * همهٔ صفحات (بجز صفحهٔ اصلی) از همین استایل استفاده می‌کنند:
 * اندازه و رنگ متن‌های زیر عکس (text-xs / text-smoke).
 */
export function PageBreadcrumb({ items, className }: { items: CrumbItem[]; className?: string }) {
  return (
    <div className={cn("mx-auto max-w-[1200px] px-4 md:px-6 pt-5 pb-4", className)}>
      <Breadcrumb items={items} />
    </div>
  );
}
