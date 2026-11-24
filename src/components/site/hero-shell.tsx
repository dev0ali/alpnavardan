"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { ChevronLeft } from "lucide-react";
import { AppLink as Link } from "@/components/site/app-link";
import type { CrumbItem } from "@/components/site/page-breadcrumb";
import { previewSrc } from "@/lib/media-preview";
import { cn } from "@/lib/utils";

/**
 * نوع هم‌پوشانی باکس زیر هیرو — ارتفاع هیرو و فاصلهٔ پایینی متن را طوری تنظیم
 * می‌کند که ارتفاع بخش مرئی هیرو بالای باکس و فاصلهٔ متن تا لبهٔ بالایی باکس
 * در همهٔ صفحات کاملاً یکدست بماند (بدون تغییر خودِ باکس‌های زیر هیرو).
 */
export type HeroOverlap = "none" | "sm" | "calendar" | "peaks" | "report";

const OVERLAP_STYLES: Record<HeroOverlap, { section: string; content: string }> = {
  /** صفحات بدون باکس هم‌پوشان (گالری، قوانین، حریم خصوصی، صفحات دستی، جزئیات مقاله و قله) */
  none: {
    section: "min-h-[410px] md:min-h-[460px]",
    content: "pb-10 md:pb-12",
  },
  /** صفحات دارای باکس زیر هیرو با `-mt-10 md:-mt-12` (گزارش‌ها، مقالات، برنامه‌ها، جزئیات برنامه، درباره ما، تماس) */
  sm: {
    section: "min-h-[440px] md:min-h-[500px]",
    content: "pb-[70px] md:pb-[84px]",
  },
  /** صفحهٔ تقویم برنامه سفر با `-mt-12 md:-mt-16` */
  calendar: {
    section: "min-h-[448px] md:min-h-[512px]",
    content: "pb-[78px] md:pb-[100px]",
  },
  /** صفحهٔ فهرست قله‌ها با `-mt-20` پیش‌فرض UnderHeroBox */
  peaks: {
    section: "min-h-[480px] md:min-h-[528px]",
    content: "pb-[110px] md:pb-[116px]",
  },
  /** صفحهٔ جزئیات گزارش سفر با کارت شناور `-mt-20 md:-mt-24` */
  report: {
    section: "min-h-[480px] md:min-h-[540px]",
    content: "pb-[110px] md:pb-[132px]",
  },
};

/**
 * پوستهٔ یکدست هیروی تمام صفحات سایت (برگرفته از زبان طراحی هیروی گزارش سفر):
 *  - تصویر تمام‌عرض شفاف بدون بلور با پس‌زمینهٔ تیرهٔ سرمه‌ای (`#061222`)
 *  - دو لایه سایهٔ تیرهٔ جهت‌دار (افقی از سمت راست در RTL + عمودی تا لبهٔ پایین)
 *  - مسیر صفحهٔ مینیمال و شفاف در بالا، هم‌تراز با کانتینر ۱۲۰۰px
 *  - خط افقی طلایی + برچسب دسته (و بج اختیاری در کنار آن)
 *  - تیتر و زیرعنوان یکدست + ردیف فرادادهٔ خطی با خط جداکنندهٔ ظریف و آیکون‌های طلایی
 */
export function HeroShell({
  image,
  imageAlt,
  imageFocus,
  breadcrumbItems,
  kicker,
  kickerExtra,
  title,
  subtitle,
  meta,
  overlap = "none",
  fallbackBackground,
}: {
  image?: string | null;
  imageAlt: string;
  imageFocus?: string;
  breadcrumbItems: CrumbItem[];
  kicker?: ReactNode;
  kickerExtra?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  overlap?: HeroOverlap;
  fallbackBackground?: ReactNode;
}) {
  const layout = OVERLAP_STYLES[overlap];
  const heroSrc = previewSrc(image);

  return (
    <section
      className={cn(
        "page-hero relative flex flex-col overflow-hidden bg-[#061222]",
        layout.section
      )}
    >
      <div className="absolute inset-0">
        {heroSrc ? (
          <Image
            src={heroSrc}
            alt={imageAlt}
            fill
            priority
            className="object-cover object-center"
            style={imageFocus ? { objectPosition: imageFocus } : undefined}
            sizes="100vw"
          />
        ) : (
          fallbackBackground ?? <span className="absolute inset-0 bg-forest-dark" aria-hidden="true" />
        )}
      </div>

      {/* لایهٔ ۱: سایهٔ افقی از سمت راست (سمت متن در RTL) — خوانایی کامل حتی روی تصاویر برفی/روشن */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to left, rgba(6,18,34,0.88) 0%, rgba(6,18,34,0.74) 32%, rgba(6,18,34,0.32) 56%, rgba(6,18,34,0) 78%)",
        }}
        aria-hidden="true"
      />

      {/* لایهٔ ۲: سایهٔ عمودی — خوانایی مسیر صفحه در بالا و تیرگی لبهٔ پایین کنار باکس زیر هیرو */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(6,18,34,0.52) 0%, rgba(6,18,34,0.08) 38%, rgba(6,18,34,0.55) 75%, rgba(6,18,34,0.92) 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 md:px-6">
        {/* مسیر صفحه — مینیمال و یکدست در بالاترین تراز تمام صفحات */}
        <nav
          aria-label="مسیر صفحه"
          className="flex flex-wrap items-center gap-1.5 pt-5 text-xs text-white/75 md:text-[13px]"
        >
          {breadcrumbItems.map((item, i) => {
            const isLast = i === breadcrumbItems.length - 1;
            return (
              <span key={`${item.label}-${i}`} className="inline-flex min-w-0 items-center gap-1.5">
                {i > 0 && <ChevronLeft className="size-3.5 shrink-0 text-white/50" aria-hidden="true" />}
                {item.href && !isLast ? (
                  <Link href={item.href} className="shrink-0 transition-colors hover:text-white">
                    {item.label}
                  </Link>
                ) : (
                  <span className={cn("truncate", isLast ? "font-semibold text-white" : "")}>
                    {item.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>

        {/* بلوک محتوا — تراز یکسان در پایین هیرو */}
        <div
          className={cn(
            "atlas-hero-text mt-auto flex max-w-2xl flex-col justify-end pt-10 text-right text-white",
            layout.content
          )}
        >
          {kicker || kickerExtra ? (
            <div className="mb-3 flex flex-wrap items-center gap-2.5 text-xs font-bold text-sun md:text-[13px]">
              {kicker ? (
                <span className="inline-flex items-center gap-2.5">
                  <span className="h-[2px] w-7 shrink-0 rounded-full bg-sun" aria-hidden="true" />
                  <span>{kicker}</span>
                </span>
              ) : null}
              {kickerExtra}
            </div>
          ) : null}

          <h1 className="font-display text-[28px] font-black leading-[1.22] text-white md:text-[42px]">
            {title}
          </h1>

          {subtitle ? (
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/90 md:text-base">
              {subtitle}
            </p>
          ) : null}

          {meta ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-white/20 pt-4 text-[13px] font-medium text-white/95">
              {meta}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
