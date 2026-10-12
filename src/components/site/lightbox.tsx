"use client";

import { useCallback, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { GalleryPhoto } from "@/lib/types";

/**
 * Lightbox — RTL convention (audit #11):
 * «بعدی» sits on the LEFT pointing left; «قبلی» on the RIGHT pointing right.
 */
export function Lightbox({
  photos,
  index,
  onClose,
  onIndexChange,
}: {
  photos: GalleryPhoto[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (i: number) => void;
}) {
  const open = index !== null;
  const photo = open ? photos[index] : null;

  const prev = useCallback(() => {
    if (index === null) return;
    onIndexChange((index + photos.length - 1) % photos.length);
  }, [index, photos.length, onIndexChange]);

  const next = useCallback(() => {
    if (index === null) return;
    onIndexChange((index + 1) % photos.length);
  }, [index, photos.length, onIndexChange]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") next();
      if (e.key === "ArrowRight") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, next, prev]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        dir="rtl"
        className="max-w-5xl w-[94vw] p-0 bg-black/95 border-none rounded-2xl overflow-hidden [&>button]:hidden"
      >
        {photo && (
          <div className="relative">
            <DialogTitle className="sr-only">{photo.title}</DialogTitle>
            <button
              onClick={onClose}
              aria-label="بستن"
              className="absolute top-3 right-3 z-10 size-10 grid place-items-center rounded-full bg-white/12 text-white hover:bg-white/25 transition-colors"
            >
              <X className="size-5" />
            </button>

            {/* Image area */}
            <div className="relative w-full aspect-[16/10] bg-black">
              <img src={photo.url} alt={photo.title} className="absolute inset-0 w-full h-full object-contain" />
            </div>

            {/* Nav arrows: قبلی right→, بعدی ←left */}
            <button
              onClick={prev}
              aria-label="عکس قبلی"
              className="absolute right-3 top-1/2 -translate-y-1/2 size-11 grid place-items-center rounded-full bg-white/12 text-white hover:bg-white/25 transition-colors"
            >
              <ChevronRight className="size-6" />
            </button>
            <button
              onClick={next}
              aria-label="عکس بعدی"
              className="absolute left-3 top-1/2 -translate-y-1/2 size-11 grid place-items-center rounded-full bg-white/12 text-white hover:bg-white/25 transition-colors"
            >
              <ChevronLeft className="size-6" />
            </button>

            {/* Caption bar: fields right→left + counter */}
            <div className="bg-black/85 px-5 py-3.5 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-[13px] text-white/85">
              <span>
                <b className="text-sun">عنوان: </b>
                {photo.title}
              </span>
              <span>
                <b className="text-sun">تاریخ: </b>
                {photo.dateLabel}
              </span>
              <span className="hidden md:inline">
                <b className="text-sun">مکان: </b>
                {photo.location}
              </span>
              <span className="hidden lg:inline">
                <b className="text-sun">قله: </b>
                {photo.peak}
              </span>
              <span className="hidden lg:inline">
                <b className="text-sun">عکاس: </b>
                {photo.photographer}
              </span>
              <span className="mr-auto tabular-fa text-white/60" dir="ltr">
                {toFa((index ?? 0) + 1)} / {toFa(photos.length)}
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
