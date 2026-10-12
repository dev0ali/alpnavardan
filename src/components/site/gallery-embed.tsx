"use client";

import { useState } from "react";
import { toFa } from "@/lib/fa";
import { GalleryLightbox } from "@/components/site/gallery-lightbox";

/**
 * GalleryEmbed — گالری کاشی‌شده با لایت‌باکس برای بلوک «گالری عکس» ویرایشگر.
 * - کاشی‌های واکنش‌گرا (۲ ستون موبایل / ۳ ستون دسکتاپ) با نسبت واقعی هر عکس؛
 * - کلیک روی هر کاشی → GalleryLightbox: لایت‌باکس مشترک سایت (تصویر بزرگ +
 *   فلش‌ها + شمارنده + نوار بندانگشتی + کلیدهای جهت و Escape).
 */
export function GalleryEmbed({ urls }: { urls: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = urls.length;

  if (n === 0) return null;

  return (
    <figure className="my-6">
      {/* کاشی‌های گالری — masonry با نسبت واقعی هر عکس (بدون برش و حاشیهٔ خالی) */}
      <div className="columns-2 gap-2 sm:columns-3">
        {urls.map((u, i) => (
          <button
            key={`${u}-${i}`}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`نمایش تصویر ${toFa(i + 1)}`}
            className="group relative mb-2 block w-full break-inside-avoid overflow-hidden rounded-xl border border-line bg-sand"
          >
            <img
              src={u}
              alt={`تصویر ${toFa(i + 1)} گالری`}
              loading="lazy"
              className="block h-auto w-full transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <span className="absolute inset-0 bg-forest-ink/0 transition-colors duration-200 group-hover:bg-forest-ink/10" />
          </button>
        ))}
      </div>

      {/* لایت‌باکس مشترک — همان کامپوننتی که گالری صفحه اصلی هم استفاده می‌کند */}
      <GalleryLightbox urls={urls} open={open} onClose={() => setOpen(null)} />
    </figure>
  );
}
