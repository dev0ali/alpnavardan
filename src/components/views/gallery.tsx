"use client";

/**
 * صفحهٔ گالری تصاویر (/gallery) — کاملاً کنترل‌شده از پنل ادمین
 * («سفارشی‌سازی سایت ← صفحه گالری تصاویر»):
 *  - هیروی صفحه + نوار یکپارچهٔ زیر هیرو (فیلتر دسته‌بندی با آیکون هر دسته + جست‌وجو؛ بدون کلیدهای تغییر حالت)
 *  - اسلایدر برگزیده در بالای صفحه (کلیک روی اسلاید ← لایت‌باکس مشترک)
 *  - بدنهٔ اصلی با کامپوننت مشترک GalleryEmbed و GalleryLightbox.
 */

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Camera,
  Maximize2,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { PageHero } from "./view-helpers";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { FilterChipRow, type FilterChipOption } from "@/components/site/filter-chip-row";
import { UnderHeroBox, UnderHeroSearch } from "@/components/site/under-hero";
import { GalleryEmbed, type GalleryItem } from "@/components/site/gallery-embed";
import { GalleryLightbox, type LightboxPhoto } from "@/components/site/gallery-lightbox";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import {
  DEFAULT_GALLERY_PAGE_CONFIG,
  sanitizeGalleryPageConfig,
  type GalleryPageConfig,
} from "@/lib/gallery-config";
import { iconFor } from "@/lib/category-icons";
import { previewSrc } from "@/lib/media-preview";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { GalleryPhoto } from "@/lib/types";

interface CategoryDetail {
  name: string;
  icon: string;
  count: number;
  inRegistry?: boolean;
}

interface GalleryResp {
  items: GalleryPhoto[];
  total?: number;
  categories?: string[];
  categoryDetails?: CategoryDetail[];
  config?: GalleryPageConfig;
}

const CAT_ALL = "همه";

export function GalleryView() {
  const { data, isLoading } = useQuery({
    queryKey: ["gallery"],
    queryFn: () => fetch("/api/gallery").then((r) => r.json() as Promise<GalleryResp>),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const config = useMemo(
    () => sanitizeGalleryPageConfig(data?.config ?? DEFAULT_GALLERY_PAGE_CONFIG),
    [data?.config]
  );

  const photos = useMemo(() => data?.items ?? [], [data?.items]);
  const categoryDetails = useMemo(() => data?.categoryDetails ?? [], [data?.categoryDetails]);

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // لایت‌باکس اختصاصی اسلایدر (باز شدن روی عکس کلیک‌شده داخل اسلایدر)
  const [sliderLightboxOpen, setSliderLightboxOpen] = useState<number | null>(null);
  // وضعیت اسلایدر فعلی برای نمایش شماره و نقطه‌ها
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    if (!carouselApi) return;
    const onSelect = () => setActiveSlide(carouselApi.selectedScrollSnap());
    onSelect();
    carouselApi.on("select", onSelect);
    return () => {
      carouselApi.off("select", onSelect);
    };
  }, [carouselApi]);

  const hiddenSet = useMemo(() => new Set(config.hiddenCategories), [config.hiddenCategories]);

  // دستهٔ فعال: انتخاب کاربر، وگرنه دستهٔ پیش‌فرض تنظیم‌شده در پنل
  const activeCategory = useMemo(() => {
    if (selectedCategory !== null) return selectedCategory;
    if (
      config.defaultCategory &&
      config.defaultCategory !== CAT_ALL &&
      !hiddenSet.has(config.defaultCategory)
    ) {
      return config.defaultCategory;
    }
    return CAT_ALL;
  }, [selectedCategory, config.defaultCategory, hiddenSet]);

  // دسته‌های قابل نمایش در فیلتر (دسته‌های مدیریت‌شدهٔ رجیستری + دسته‌های دارای تصویر یا انتخاب فعال، منهای پنهان‌شده‌ها)
  const visibleCategories = useMemo(() => {
    const base: CategoryDetail[] =
      categoryDetails.length > 0
        ? categoryDetails
        : [...new Set(photos.map((p) => (p.category || "سایر").trim()).filter(Boolean))].map(
            (name) => ({
              name,
              icon: "",
              count: photos.filter((p) => (p.category || "سایر") === name).length,
            })
          );
    return base.filter(
      (c) => !hiddenSet.has(c.name) && (Boolean(c.inRegistry) || c.count > 0 || c.name === activeCategory)
    );
  }, [categoryDetails, photos, hiddenSet, activeCategory]);

  // دکمهٔ «همه» بدون آیکون؛ هر دسته‌بندی با آیکونِ ثبت‌شدهٔ خود در کنار متن
  const filterChipOptions: FilterChipOption[] = useMemo(
    () => [
      { value: CAT_ALL },
      ...visibleCategories.map((c) => ({
        value: c.name,
        Icon: iconFor(c.icon),
      })),
    ],
    [visibleCategories]
  );

  // فیلتر تصاویر بر اساس دسته و جست‌وجو
  const filteredPhotos = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return photos.filter((p) => {
      const cat = (p.category || "سایر").trim();
      if (activeCategory === CAT_ALL && hiddenSet.has(cat)) return false;
      if (activeCategory !== CAT_ALL && cat !== activeCategory) return false;
      if (!needle) return true;
      return [p.title, p.caption, p.description, p.peak, p.location, p.category]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [photos, activeCategory, hiddenSet, query]);

  // اسلایدر برگزیده: اگر مدیر تصاویر مشخص کرده همان‌ها به ترتیب؛ وگرنه حداکثر ۶ تصویر شاخص/تازه
  const sliderPhotos = useMemo<LightboxPhoto[]>(() => {
    if (!config.showSlider || photos.length === 0) return [];
    const byUrl = new Map(photos.map((p) => [p.url, p]));
    if (config.sliderUrls.length > 0) {
      return config.sliderUrls.map((url) => {
        const match = byUrl.get(url);
        return {
          url,
          title: match?.title || "",
          caption: match?.caption || match?.description || "",
        };
      });
    }
    const pool =
      activeCategory !== CAT_ALL
        ? filteredPhotos
        : photos.filter((p) => !hiddenSet.has((p.category || "سایر").trim()));
    const prioritized = [...pool].sort((a, b) => Number(b.tall) - Number(a.tall)).slice(0, 6);
    return prioritized.map((p) => ({
      url: p.url,
      title: p.title,
      caption: p.caption || p.description || "",
    }));
  }, [config.showSlider, config.sliderUrls, photos, activeCategory, filteredPhotos, hiddenSet]);

  // گروه‌بندی تصاویر بر اساس دسته (برای حالت دسته‌بندی‌شده در صورت فعال‌سازی از پنل)
  const categorizedGroups = useMemo(() => {
    const groups = new Map<string, GalleryPhoto[]>();
    for (const p of filteredPhotos) {
      const cat = (p.category || "سایر").trim() || "سایر";
      const arr = groups.get(cat) ?? [];
      arr.push(p);
      groups.set(cat, arr);
    }
    const orderMap = new Map(visibleCategories.map((c, idx) => [c.name, idx]));
    const iconByCat = new Map(visibleCategories.map((c) => [c.name, c.icon]));
    return [...groups.entries()]
      .sort(([a], [b]) => (orderMap.get(a) ?? 999) - (orderMap.get(b) ?? 999) || a.localeCompare(b, "fa"))
      .map(([name, items]) => ({
        name,
        icon: iconByCat.get(name) ?? "",
        items,
      }));
  }, [filteredPhotos, visibleCategories]);

  const toEmbedItems = (list: GalleryPhoto[]): GalleryItem[] =>
    list.map((p) => ({
      url: p.url,
      title: p.title,
      caption: p.caption || p.description || "",
      tall: Boolean(p.tall),
      category: p.category,
    }));

  const gridColsClass =
    config.columns === 3
      ? "grid-cols-2 sm:grid-cols-3"
      : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";

  const respectTallForGrid =
    config.layoutMode === "grid" ? false : config.respectTall;

  const hasToolbarOrFilters = config.showCategoryTabs || config.showSearch;
  const showSliderSection = config.showSlider && sliderPhotos.length > 0 && !query.trim();

  return (
    <div className="animate-in-fa pb-14">
      <PageHero
        pageKey="gallery"
        overlap={hasToolbarOrFilters ? "sm" : "none"}
        breadcrumbItems={[HOME_CRUMB, { label: "گالری تصاویر" }]}
      />

      {hasToolbarOrFilters ? (
        <UnderHeroBox
          liftClassName="-mt-10 md:-mt-12"
          toolbar={
            config.showCategoryTabs && filterChipOptions.length > 1 ? (
              <div className="flex w-full flex-wrap items-center gap-2">
                <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-sand/75 px-3 text-xs font-extrabold text-forest-ink">
                  <SlidersHorizontal className="size-3.5 text-[#0284c7]" aria-hidden="true" />
                  فیلتر:
                </span>
                <FilterChipRow
                  value={activeCategory}
                  options={filterChipOptions}
                  onChange={(v) => setSelectedCategory(v)}
                  label="دسته‌بندی گالری تصاویر"
                />
              </div>
            ) : undefined
          }
          filters={
            config.showSearch ? (
              <UnderHeroSearch
                value={query}
                onChange={setQuery}
                placeholder="جست‌وجو در گالری — عنوان، قله، منطقه یا توضیح…"
                label="جست‌وجو در گالری تصاویر"
              />
            ) : undefined
          }
        />
      ) : null}

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {isLoading ? (
          <GridSkeleton count={8} />
        ) : (
          <>
            {/* ── بخش ۱: اسلایدر برگزیده (با کلیک ← لایت‌باکس مشترک) ── */}
            {showSliderSection ? (
              <section className="mb-10" aria-label={config.sliderTitle}>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-7 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sun to-forest"
                    />
                    <div>
                      <h2 className="flex items-center gap-2 text-lg font-black text-forest-ink md:text-[22px]">
                        <Sparkles className="size-4.5 text-sun-deep" aria-hidden="true" />
                        {config.sliderTitle}
                      </h2>
                      {config.sliderSubtitle ? (
                        <p className="mt-0.5 text-xs text-smoke">{config.sliderSubtitle}</p>
                      ) : null}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-smoke tabular-fa" dir="ltr">
                    {toFa(activeSlide + 1)} / {toFa(sliderPhotos.length)}
                  </span>
                </div>

                <Carousel
                  dir="rtl"
                  setApi={setCarouselApi}
                  opts={{ direction: "rtl", align: "start", loop: sliderPhotos.length > 1 }}
                  className="relative w-full"
                >
                  <CarouselContent>
                    {sliderPhotos.map((slide, idx) => (
                      <CarouselItem key={`${slide.url}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => setSliderLightboxOpen(idx)}
                          aria-label={`بزرگ‌نمایی ${slide.title || `اسلاید ${toFa(idx + 1)}`}`}
                          className="group relative block aspect-[16/9] max-h-[440px] w-full cursor-pointer overflow-hidden rounded-2xl border border-line bg-sand text-right shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                        >
                          <img
                            src={previewSrc(slide.url)}
                            alt={slide.title || `تصویر برگزیده ${toFa(idx + 1)}`}
                            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                          />
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-4 top-4 grid size-9 place-items-center rounded-xl bg-black/45 text-white opacity-80 backdrop-blur-xs transition-opacity group-hover:opacity-100"
                          >
                            <Maximize2 className="size-4" />
                          </span>
                          {(slide.title || slide.caption) ? (
                            <div className="pointer-events-none absolute inset-x-5 bottom-4 text-right md:inset-x-7 md:bottom-6">
                              {slide.title ? (
                                <p className="text-base font-extrabold text-white drop-shadow-xs md:text-xl">
                                  {slide.title}
                                </p>
                              ) : null}
                              {slide.caption ? (
                                <p className="mt-1 line-clamp-2 max-w-2xl text-xs text-white/85 md:text-sm">
                                  {slide.caption}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                        </button>
                      </CarouselItem>
                    ))}
                  </CarouselContent>
                  {sliderPhotos.length > 1 ? (
                    <>
                      <CarouselPrevious className="right-3 left-auto size-10 rounded-full border-white/25 bg-black/45 text-white backdrop-blur-xs hover:bg-black/70 hover:text-white" />
                      <CarouselNext className="left-3 right-auto size-10 rounded-full border-white/25 bg-black/45 text-white backdrop-blur-xs hover:bg-black/70 hover:text-white" />
                    </>
                  ) : null}
                </Carousel>

                {sliderPhotos.length > 1 ? (
                  <div className="mt-3 flex items-center justify-center gap-1.5">
                    {sliderPhotos.map((s, idx) => (
                      <button
                        key={`${s.url}-dot-${idx}`}
                        type="button"
                        onClick={() => carouselApi?.scrollTo(idx)}
                        aria-label={`رفتن به اسلاید ${toFa(idx + 1)}`}
                        className={cn(
                          "h-1.5 rounded-full transition-all",
                          activeSlide === idx
                            ? "w-7 bg-forest"
                            : "w-2 bg-line hover:bg-smoke/50"
                        )}
                      />
                    ))}
                  </div>
                ) : null}

                <GalleryLightbox
                  photos={sliderPhotos}
                  open={sliderLightboxOpen}
                  onClose={() => setSliderLightboxOpen(null)}
                />
              </section>
            ) : null}

            {/* ── بخش ۲: بدنهٔ اصلی گالری (یکپارچه یا دسته‌بندی‌شده) ── */}
            {filteredPhotos.length === 0 ? (
              <EmptyState
                title={query.trim() ? "تصویری با این جست‌وجو یافت نشد" : "تصویری منتشر نشده"}
                text={
                  query.trim()
                    ? "عبارت جست‌وجو را تغییر دهید یا دستهٔ دیگری را انتخاب کنید."
                    : "به‌زودی نخستین تصاویر این بخش منتشر می‌شود."
                }
                actionLabel={
                  query.trim() || activeCategory !== CAT_ALL ? "نمایش همهٔ تصاویر" : undefined
                }
                onAction={
                  query.trim() || activeCategory !== CAT_ALL
                    ? () => {
                        setQuery("");
                        setSelectedCategory(CAT_ALL);
                      }
                    : undefined
                }
              />
            ) : config.layoutMode === "categorized" &&
              activeCategory === CAT_ALL &&
              !query.trim() &&
              categorizedGroups.length > 1 ? (
              <div className="space-y-12">
                {categorizedGroups.map((group) => {
                  const Icon = iconFor(group.icon) ?? Camera;
                  return (
                    <section key={group.name} aria-label={`گالری ${group.name}`}>
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="h-6 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake"
                          />
                          <Icon className="size-5 text-sun-deep" aria-hidden="true" />
                          <h2 className="text-lg font-black text-forest-ink md:text-[22px]">
                            {group.name}
                          </h2>
                          <span className="text-xs font-semibold text-smoke tabular-fa">
                            ({toFa(group.items.length)} تصویر)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory(group.name)}
                          className="text-xs font-bold text-forest transition-colors hover:text-forest-deep"
                        >
                          فیلتر همین دسته
                        </button>
                      </div>

                      <GalleryEmbed
                        className="my-0"
                        gridClassName={gridColsClass}
                        respectTall={respectTallForGrid}
                        cardTitleMode={config.cardTitleMode}
                        photos={toEmbedItems(group.items)}
                      />
                    </section>
                  );
                })}
              </div>
            ) : (
              <section aria-label="فهرست تصاویر گالری">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-6 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-forest to-lake"
                    />
                    <h2 className="text-lg font-black text-forest-ink md:text-[22px]">
                      {query.trim()
                        ? "نتایج جست‌وجو"
                        : activeCategory !== CAT_ALL
                          ? activeCategory
                          : "همهٔ تصاویر"}
                    </h2>
                  </div>
                  <p className="text-sm text-smoke tabular-fa">{toFa(filteredPhotos.length)} تصویر</p>
                </div>

                <GalleryEmbed
                  className="my-0"
                  gridClassName={gridColsClass}
                  respectTall={respectTallForGrid}
                  cardTitleMode={config.cardTitleMode}
                  photos={toEmbedItems(filteredPhotos)}
                />
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
