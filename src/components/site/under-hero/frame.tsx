"use client";

/* ═══════════════════════════════════════════════════════════════════════════
   قاب مشترک «زیر هیرو» — ستون فقرات بصری صفحات فهرست
   ───────────────────────────────────────────────────────────────────────────
   هر محتوایی که باید روی لبهٔ هیرو بنشیند (باکس آمار/فیلتر صفحات فهرست،
   کارت نزدیک‌ترین اعزام تقویم و …) از همین قاب استفاده می‌کند تا عرض،
   پدینگ افقی، لایهٔ z و مقدار بالا آمدن در همهٔ صفحات یکی بماند.
   ═══════════════════════════════════════════════════════════════════════════ */

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** مقدار استاندارد بالا آمدن روی لبهٔ هیرو (۴۰px موبایل / ۴۸px دسکتاپ). */
export const UNDER_HERO_LIFT = "-mt-10 md:-mt-12";

export function UnderHeroFrame({
  children,
  className,
  stackClassName,
  liftClassName = UNDER_HERO_LIFT,
}: {
  children: ReactNode;
  /** کلاس بیرونی قاب (پدینگ پایین، فاصله‌های اضافه و …) */
  className?: string;
  /** کلاس پشتهٔ داخلی (space-y، …) — روی همان لایه‌ای که بالا می‌آید */
  stackClassName?: string;
  /** فاصلهٔ بالا آمدن؛ صفحات بلندتر می‌توانند مقدار بیشتری بدهند */
  liftClassName?: string;
}) {
  return (
    <section className={cn("relative z-20 mx-auto max-w-[1200px] px-4 md:px-6", className)}>
      <div className={cn(liftClassName, stackClassName)}>{children}</div>
    </section>
  );
}
