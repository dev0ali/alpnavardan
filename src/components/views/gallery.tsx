"use client";

/**
 * صفحهٔ گالری تصاویر — masonry همهٔ تصاویر کتابخانه رسانه؛ بدون هیچ دکمه / فیلتر
 * بالای گالری و بدون اطلاعاتی دربارهٔ عکاسان. ترتیب از API گالری می‌آید (جدیدترین اول).
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeaderlessHero } from "./view-helpers";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { Lightbox } from "@/components/site/lightbox";
import { toFa } from "@/lib/fa";
import type { GalleryPhoto } from "@/lib/types";

interface GalleryResp {
  items: GalleryPhoto[];
  total?: number;
}

export function GalleryView() {
  const [lightbox, setLightbox] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["gallery"],
    queryFn: () => fetch("/api/gallery").then((r) => r.json() as Promise<GalleryResp>),
  });

  const photos = data?.items ?? [];

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "گالری تصاویر" }]} />
      <SectionHeaderlessHero title="گالری تصاویر" subtitle="لحظه‌هایی از ارتفاع، ثبت‌شده توسط همراهان" imageKey="galleryHero" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {isLoading ? (
          <GridSkeleton count={8} />
        ) : photos.length === 0 ? (
          <EmptyState title="تصویری منتشر نشده" text="به‌زودی نخستین تصاویر این بخش منتشر می‌شود." />
        ) : (
          <>
            <p className="text-sm text-smoke mb-4 tabular-fa">{toFa(photos.length)} تصویر</p>

            {/* Masonry photo grid — CSS columns fill right→left under RTL */}
            <div className="masonry-fa">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => setLightbox(i)}
                  className="relative w-full rounded-xl overflow-hidden group shadow-card"
                  style={{ height: p.tall ? 340 : 230 }}
                  aria-label={`نمایش تصویر ${toFa(i + 1)}`}
                >
                  <img
                    src={p.url}
                    alt={p.title || "تصویر گالری"}
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  {p.title ? (
                    <span className="absolute bottom-2.5 right-3 left-3 text-right text-white text-[13px] font-medium opacity-0 group-hover:opacity-100 transition-opacity line-clamp-1">
                      {p.title}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <Lightbox photos={photos} index={lightbox} onClose={() => setLightbox(null)} onIndexChange={setLightbox} />
    </div>
  );
}
