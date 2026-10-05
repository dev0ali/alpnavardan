"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { SectionHeaderlessHero } from "./view-helpers";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { Lightbox } from "@/components/site/lightbox";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import type { GalleryPhoto } from "@/lib/types";

interface GalleryResp {
  items: GalleryPhoto[];
  categories?: string[];
}

export function GalleryView() {
  const [tab, setTab] = useState("همه");
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [albumMode, setAlbumMode] = useState(true);

  // یک بار کل کتابخانه + دسته‌ها — تب‌ها از خود داده ساخته می‌شوند (مدیریت از پنل)
  const { data, isLoading } = useQuery({
    queryKey: ["gallery"],
    queryFn: () => fetch("/api/gallery").then((r) => r.json() as Promise<GalleryResp>),
  });

  const allPhotos = useMemo(() => data?.items ?? [], [data]);
  const tabs = useMemo(() => ["همه", ...(data?.categories ?? [])], [data]);
  const photos = useMemo(
    () => (tab === "همه" ? allPhotos : allPhotos.filter((p) => p.category === tab)),
    [allPhotos, tab]
  );
  const albums = useMemo(() => {
    const map = new Map<string, GalleryPhoto[]>();
    photos.forEach((p) => {
      const arr = map.get(p.category) ?? [];
      arr.push(p);
      map.set(p.category, arr);
    });
    return Array.from(map.entries());
  }, [photos]);

  return (
    <div className="animate-in-fa">
      <SectionHeaderlessHero title="گالری تصاویر" subtitle="لحظه‌هایی از ارتفاع، ثبت‌شده توسط همراهان" imageKey="galleryHero" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <div className="flex gap-1 border-b border-line overflow-x-auto no-scrollbar flex-1 min-w-[280px]" role="tablist" aria-label="دسته‌بندی گالری">
            {tabs.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => {
                  setTab(t);
                  setAlbumMode(true);
                  setLightbox(null);
                }}
                className={cn(
                  "relative px-4 py-2.5 text-[15px] font-medium whitespace-nowrap transition-colors",
                  tab === t ? "text-forest-ink font-bold" : "text-smoke hover:text-ink"
                )}
              >
                {t}
                {tab === t && <span className="absolute bottom-0 right-2 left-2 h-[3px] rounded-full bg-forest" />}
              </button>
            ))}
          </div>
          <span className="text-sm text-smoke">{toFa(photos.length)} تصویر</span>
        </div>

        {isLoading ? (
          <GridSkeleton count={8} />
        ) : photos.length === 0 ? (
          <EmptyState title="تصویری یافت نشد" text="دسته دیگری را انتخاب کنید." />
        ) : albumMode ? (
          <>
            {/* Album cards — یکی به‌ازای هر دستهٔ پرشده */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
              {albums.map(([cat, list]) => (
                <button
                  key={cat}
                  onClick={() => {
                    setTab(cat);
                    setAlbumMode(false);
                  }}
                  className="group relative rounded-2xl overflow-hidden shadow-card hover:shadow-card-hover transition-all hover:-translate-y-1 text-right"
                >
                  <div className="relative aspect-[4/3]">
                    <img src={list[0]?.url} alt={`آلبوم ${cat}`} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent" />
                  </div>
                  <div className="absolute bottom-0 right-0 left-0 p-4 text-white">
                    <h3 className="font-bold text-lg">{cat}</h3>
                    <p className="text-[13px] text-white/80 mt-0.5">{toFa(list.length)} عکس</p>
                  </div>
                  <span className="absolute top-3 left-3 size-9 grid place-items-center rounded-full bg-white/90 text-forest-ink">
                    <Camera className="size-4.5" />
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <button onClick={() => setAlbumMode(true)} className="mb-5 text-sm font-bold text-forest-ink hover:underline underline-offset-4">
              ‹ بازگشت به آلبوم‌ها
            </button>
            {/* Masonry photo grid — CSS columns fill right→left under RTL */}
            <div className="masonry-fa">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => setLightbox(i)}
                  className="relative w-full rounded-xl overflow-hidden group shadow-card"
                  style={{ height: p.tall ? 340 : 230 }}
                  aria-label={`نمایش ${p.title}`}
                >
                  <img src={p.url} alt={p.title} loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <span className="absolute bottom-2.5 right-3 left-3 text-right text-white text-[13px] font-medium opacity-0 group-hover:opacity-100 transition-opacity line-clamp-1">
                    {p.title}
                  </span>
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
