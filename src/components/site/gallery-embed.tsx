"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

/**
 * GalleryEmbed — گالری کاشی‌شده با لایت‌باکس برای بلوک «گالری عکس» ویرایشگر.
 * - کاشی‌های واکنش‌گرا (۲ ستون موبایل / ۳ ستون دسکتاپ) با نسبت ۴:۳؛
 * - کلیک روی هر کاشی → لایت‌باکس: تصویر بزرگ + فلش‌های قبلی/بعدی + شمارنده
 *   + نوار بندانگشتی زیر تصویر + پیمایش با کلیدهای جهت و Escape؛
 * - کلیک روی پس‌زمینهٔ تیره لایت‌باکس را می‌بندد.
 */
export function GalleryEmbed({ urls }: { urls: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = urls.length;

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      else if (e.key === "ArrowLeft") setOpen((o) => (o === null ? o : (o + 1) % n));
      else if (e.key === "ArrowRight") setOpen((o) => (o === null ? o : (o - 1 + n) % n));
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, n]);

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

      {/* لایت‌باکس — با portal در body رندر می‌شود تا transform/overflow
         اجدادِ محتوا، position:fixed را خراب نکنند */}
      {open !== null
        ? createPortal(
            <div
              className="fixed inset-0 z-[100] flex flex-col bg-black/92 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              onClick={() => setOpen(null)}
            >
              <div className="flex items-center justify-between px-4 pt-4" onClick={(e) => e.stopPropagation()}>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white" dir="ltr">
                  {toFa(open + 1)} / {toFa(n)}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(null)}
                  aria-label="بستن"
                  className="grid size-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25"
                >
                  <X className="size-5" />
                </button>
              </div>

              <div
                className="relative flex min-h-0 flex-1 items-center justify-center p-4 md:px-16"
                onClick={(e) => e.stopPropagation()}
              >
                <img
                  src={urls[open]}
                  alt={`تصویر ${toFa(open + 1)} گالری`}
                  className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
                />
                {n > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setOpen((open + 1) % n)}
                      aria-label="تصویر بعدی"
                      className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/30 md:left-6"
                    >
                      <ChevronLeft className="size-6" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen((open - 1 + n) % n)}
                      aria-label="تصویر قبلی"
                      className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/30 md:right-6"
                    >
                      <ChevronRight className="size-6" />
                    </button>
                  </>
                ) : null}
              </div>

          {n > 1 ? (
            <div className="flex justify-center gap-2 overflow-x-auto p-3 pt-1" onClick={(e) => e.stopPropagation()}>
              {urls.map((u, i) => (
                <button
                  key={`${u}-t-${i}`}
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={`نمایش تصویر ${toFa(i + 1)}`}
                  className={cn(
                    "shrink-0 overflow-hidden rounded-lg border-2 transition-all",
                    i === open ? "border-sun" : "border-transparent opacity-60 hover:opacity-100"
                  )}
                >
                  <img src={u} alt="" className="h-14 w-auto max-w-40 object-contain" loading="lazy" />
                </button>
              ))}
            </div>
          ) : null}
            </div>,
            document.body
          )
        : null}
    </figure>
  );
}
