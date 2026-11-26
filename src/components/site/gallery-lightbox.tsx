"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { cardThumbSrc, previewSrc } from "@/lib/media-preview";

/**
 * GalleryLightbox — لایت‌باکس مشترک همهٔ گالری‌های سایت (همان لایت‌باکس
 * گالری صفحهٔ اصلی): تصویر بزرگ + توضیح زیر عکس + فلش‌های قبلی/بعدی +
 * شمارنده + نوار بندانگشتی زیر تصویر + پیمایش با کلیدهای جهت و Escape +
 * بستن با کلیک روی پس‌زمینهٔ تیره.
 *
 * با portal در body رندر می‌شود تا transform/overflow اجداد، position:fixed
 * را خراب نکنند. همهٔ گالری‌های سایت (صفحه اصلی، گالری عمومی، قله، گزارش
 * سفر و بلوک «گالری عکس» ویرایشگر) از همین کامپوننت استفاده می‌کنند تا
 * رفتار لایت‌باکس در کل سایت یکی باشد.
 *
 * تصویر بزرگ: فایل اصلی (برای بزرگ‌نمایی تمام‌صفحه)؛ نوار بندانگشتی:
 * نسخهٔ thumb=2 (WebP فشردهٔ ۵۸۰px) تا اسکرول بین عکس‌ها سبک بماند.
 */

/** یک تصویر لایت‌باکس — عنوان/توضیح اختیاری زیر عکس نمایش داده می‌شوند. */
export interface LightboxPhoto {
  /** آدرس اصلی تصویر (مثل /uploads/media/…) */
  url: string;
  /** عنوان — خط اول توضیح، درشت */
  title?: string;
  /** توضیح — زیر عنوان، متن معمولی */
  caption?: string;
}

export function GalleryLightbox({
  photos,
  urls,
  open,
  onClose,
}: {
  /** تصاویر با عنوان/توضیح (ترجیحی) */
  photos?: LightboxPhoto[];
  /** سازگاری با قبل: فقط آدرس‌ها (بدون توضیح) */
  urls?: string[];
  /** ایندکس تصویر باز؛ null = بسته */
  open: number | null;
  onClose: () => void;
}) {
  const items: LightboxPhoto[] =
    photos ?? (urls ?? []).map((u) => ({ url: u }));
  const n = items.length;
  const [index, setIndex] = useState(open ?? 0);

  // با هر باز شدن روی تصویرِ درخواست‌شده پرش کن (تنظیم state حین رندر — بدون فریم واسط)
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open !== null) setIndex(open);
  }

  // کلیدهای جهت (ArrowLeft = بعدی، مطابق قرارداد RTL همین لایت‌باکس) و Escape
  // + قفل اسکرول بدنه فقط وقتی لایت‌باکس باز است
  useEffect(() => {
    if (open === null || n === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") setIndex((i) => i + 1);
      else if (e.key === "ArrowRight") setIndex((i) => i - 1);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, n, onClose]);

  if (open === null || n === 0) return null;
  const current = ((index % n) + n) % n;
  const photo = items[current];
  const description = photo?.caption?.trim();

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-black/92 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="flex items-center justify-between px-4 pt-4" onClick={(e) => e.stopPropagation()}>
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white" dir="ltr">
          {toFa(current + 1)} / {toFa(n)}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="grid size-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 md:px-16">
        <img
          src={previewSrc(photo?.url)}
          alt={photo?.title || `تصویر ${toFa(current + 1)} گالری`}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
        />
        {n > 1 ? (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex(current + 1);
              }}
              aria-label="تصویر بعدی"
              className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/30 md:left-6"
            >
              <ChevronLeft className="size-6" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIndex(current - 1);
              }}
              aria-label="تصویر قبلی"
              className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/30 md:right-6"
            >
              <ChevronRight className="size-6" />
            </button>
          </>
        ) : null}
      </div>

      {/* توضیح تصویر — زیر عکس؛ کلیک روی آن لایت‌باکس را نمی‌بندد */}
      {photo?.title?.trim() || description ? (
        <div
          className="mx-auto w-full max-w-3xl shrink-0 px-6 pb-1 text-center"
          onClick={(e) => e.stopPropagation()}
        >
          {photo?.title?.trim() ? (
            <p className="text-sm font-bold leading-6 text-white">{photo.title.trim()}</p>
          ) : null}
          {description ? (
            <p className="mt-1 text-[13px] leading-6 text-white/75">{description}</p>
          ) : null}
        </div>
      ) : null}

      {n > 1 ? (
        <div className="flex justify-center gap-2 overflow-x-auto p-3 pt-1" onClick={(e) => e.stopPropagation()}>
          {items.map((p, i) => (
            <button
              key={`${p.url}-t-${i}`}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`نمایش تصویر ${toFa(i + 1)}`}
              className={cn(
                "shrink-0 overflow-hidden rounded-lg border-2 transition-all",
                i === current ? "border-sun" : "border-transparent opacity-60 hover:opacity-100"
              )}
            >
              {/* بندانگشتی نواری: thumb=2 (WebP فشرده) — نه فایل اصلی */}
              <img src={cardThumbSrc(p.url)} alt="" className="h-14 w-auto max-w-40 object-contain" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
    </div>,
    document.body
  );
}
