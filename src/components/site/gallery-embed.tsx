"use client";

import { useState } from "react";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { cardThumbSrc } from "@/lib/media-preview";
import { GalleryLightbox } from "@/components/site/gallery-lightbox";

/**
 * GalleryEmbed — کامپوننت مشترک همهٔ گالری‌های سایت.
 *
 * صفحات مصرف‌کننده: گالری عمومی سایت، «تصاویر این قله»، گالری گزارش سفر و
 * بلوک «گالری عکس» ویرایشگر متن (داخل «درباره سفر» برنامه‌ها، مقالات و …).
 *
 * - کاشی‌های هم‌ابعاد (نسبت ثابت ۴:۳، object-cover) در شبکهٔ واکنش‌گرا؛
 * - بندانگشتی هر کاشی از نسخهٔ thumb=2 (WebP فشردهٔ ۵۸۰px) — سریع و سبک؛
 * - عنوان عکس روی هاور ظاهر می‌شود؛
 * - کلیک روی هر کاشی → GalleryLightbox: لایت‌باکس مشترک سایت (تصویر اصلی
 *   بزرگ + توضیح زیر عکس + فلش‌ها + شمارنده + نوار بندانگشتی + Escape
 *   و بستن با کلیک روی پس‌زمینهٔ تیره).
 */

/** یک تصویر گالری — عنوان/توضیح اختیاری (هاور کاشی + توضیح لایت‌باکس). */
export interface GalleryItem {
  /** آدرس اصلی تصویر (مثل /uploads/media/…) */
  url: string;
  /** عنوان — هاور روی کاشی + خط اول توضیح لایت‌باکس */
  title?: string;
  /** توضیح — داخل لایت‌باکس زیر عکس */
  caption?: string;
}

export function GalleryEmbed({
  photos,
  /** کلاس‌های ستون شبکه (پیش‌فرض: ۲ ستون موبایل / ۳ دسکتاپ) */
  gridClassName = "grid-cols-2 sm:grid-cols-3",
  className = "",
}: {
  photos: GalleryItem[];
  gridClassName?: string;
  className?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const n = photos.length;

  if (n === 0) return null;

  return (
    <figure className={cn("my-6", className)}>
      {/* کاشی‌های هم‌ابعاد ۴:۳ — thumb=2 (WebP فشردهٔ ۵۸۰px) */}
      <div className={cn("grid gap-2.5", gridClassName)}>
        {photos.map((p, i) => (
          <button
            key={`${p.url}-${i}`}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`نمایش تصویر ${toFa(i + 1)}`}
            className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl border border-line bg-sand shadow-card transition-shadow duration-300 hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            <img
              src={cardThumbSrc(p.url)}
              alt={p.title || `تصویر ${toFa(i + 1)} گالری`}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            />
            {/* لایهٔ تیرهٔ هاور + عنوان — مثل گالری صفحه اصلی */}
            <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
            {p.title?.trim() ? (
              <span className="absolute inset-x-2.5 bottom-2 text-right text-[13px] font-medium leading-5 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 line-clamp-2">
                {p.title.trim()}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* لایت‌باکس مشترک — همان کامپوننتی که گالری صفحه اصلی هم استفاده می‌کند */}
      <GalleryLightbox photos={photos} open={open} onClose={() => setOpen(null)} />
    </figure>
  );
}
