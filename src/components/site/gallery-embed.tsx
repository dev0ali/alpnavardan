"use client";

import { useState } from "react";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { cardThumbSrc } from "@/lib/media-preview";
import { GalleryLightbox } from "@/components/site/gallery-lightbox";
import type { GalleryCardTitleMode } from "@/lib/gallery-config";

/**
 * GalleryEmbed — کامپوننت مشترک همهٔ گالری‌های سایت.
 *
 * صفحات مصرف‌کننده: گالری عمومی سایت، «تصاویر این قله»، گالری گزارش سفر و
 * بلوک «گالری عکس» ویرایشگر متن (داخل «درباره سفر» برنامه‌ها، مقالات و …).
 *
 * - پیش‌فرض: کاشی‌های هم‌ابعاد ۴:۳ با بندانگشتی thumb=2 (WebP فشردهٔ ۵۸۰px)؛
 * - وقتی `respectTall` فعال باشد: کاشی‌های `tall` دو ردیف ارتفاع می‌گیرند (row-span-2)
 *   و شبکه با `grid-flow-dense` بدون جای خالی چیده می‌شود؛
 * - کلیک روی هر کاشی → GalleryLightbox: لایت‌باکس مشترک سایت.
 */

/** یک تصویر گالری — عنوان/توضیح اختیاری (هاور کاشی + توضیح لایت‌باکس). */
export interface GalleryItem {
  /** آدرس اصلی تصویر (مثل /uploads/media/…) */
  url: string;
  /** عنوان — روی کاشی + خط اول توضیح لایت‌باکس */
  title?: string;
  /** توضیح — داخل لایت‌باکس زیر عکس */
  caption?: string;
  /** تصویر کشیده (Tall) — وقتی `respectTall` فعال است دو ردیف ارتفاع می‌گیرد */
  tall?: boolean;
  /** دسته‌بندی تصویر (اختیاری) */
  category?: string;
}

export function GalleryEmbed({
  photos,
  /** کلاس‌های ستون شبکه (پیش‌فرض: ۲ ستون موبایل / ۳ دسکتاپ) */
  gridClassName = "grid-cols-2 sm:grid-cols-3",
  className = "",
  /** اعمال وضعیت `tall` برای قاب‌های کشیدهٔ عمودی */
  respectTall = false,
  /** نحوهٔ نمایش عنوان روی کاشی‌ها */
  cardTitleMode = "hover",
  /** کنترل بیرونی لایت‌باکس (اختیاری — برای اشتراک لایت‌باکس چند بخش) */
  onOpenIndex,
}: {
  photos: GalleryItem[];
  gridClassName?: string;
  className?: string;
  respectTall?: boolean;
  cardTitleMode?: GalleryCardTitleMode;
  onOpenIndex?: (index: number) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const n = photos.length;

  if (n === 0) return null;

  const hasTall = respectTall && photos.some((p) => p.tall);

  return (
    <figure className={cn("my-6", className)}>
      <div
        className={cn(
          "grid gap-2.5 sm:gap-3",
          gridClassName,
          hasTall && "grid-flow-dense auto-rows-[160px] sm:auto-rows-[190px] md:auto-rows-[210px]"
        )}
      >
        {photos.map((p, i) => {
          const isTall = Boolean(hasTall && p.tall);
          const showScrim = cardTitleMode !== "hidden";
          const alwaysTitle = cardTitleMode === "always";
          return (
            <button
              key={`${p.url}-${i}`}
              type="button"
              onClick={() => (onOpenIndex ? onOpenIndex(i) : setOpen(i))}
              aria-label={`نمایش تصویر ${p.title?.trim() || toFa(i + 1)}`}
              className={cn(
                "group relative block w-full overflow-hidden rounded-xl border border-line bg-sand shadow-card transition-shadow duration-300 hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                hasTall
                  ? isTall
                    ? "row-span-2 h-full"
                    : "row-span-1 h-full"
                  : "aspect-[4/3]"
              )}
            >
              <img
                src={cardThumbSrc(p.url)}
                alt={p.title || `تصویر ${toFa(i + 1)} گالری`}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              />
              {showScrim ? (
                <span
                  className={cn(
                    "absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent transition-opacity duration-200",
                    alwaysTitle ? "opacity-85 group-hover:opacity-100" : "opacity-0 group-hover:opacity-100"
                  )}
                />
              ) : null}
              {cardTitleMode !== "hidden" && p.title?.trim() ? (
                <span
                  className={cn(
                    "absolute inset-x-2.5 bottom-2 text-right text-[13px] font-medium leading-5 text-white transition-opacity duration-200 line-clamp-2 drop-shadow-xs",
                    alwaysTitle ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  )}
                >
                  {p.title.trim()}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* لایت‌باکس مشترک — فقط وقتی کنترل بیرونی داده نشده باشد */}
      {!onOpenIndex ? (
        <GalleryLightbox photos={photos} open={open} onClose={() => setOpen(null)} />
      ) : null}
    </figure>
  );
}
