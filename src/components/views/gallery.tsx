"use client";

/**
 * صفحهٔ گالری تصاویر — همهٔ تصاویر کتابخانه رسانه؛ بدون هیچ دکمه / فیلتر
 * بالای گالری و بدون اطلاعاتی دربارهٔ عکاسان. ترتیب از API گالری می‌آید (جدیدترین اول).
 *
 * کاشی‌ها و لایت‌باکس: کامپوننت مشترک GalleryEmbed (کاشی هم‌ابعاد ۴:۳،
 * بندانگشتی thumb=2 و همان لایت‌باکس صفحهٔ اصلی) — توضیح هر عکس زیر
 * تصویر داخل لایت‌باکس نمایش داده می‌شود.
 */

import { useQuery } from "@tanstack/react-query";
import { PageHero } from "./view-helpers";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { GalleryEmbed } from "@/components/site/gallery-embed";
import { toFa } from "@/lib/fa";
import type { GalleryPhoto } from "@/lib/types";

interface GalleryResp {
  items: GalleryPhoto[];
  total?: number;
}

export function GalleryView() {
  const { data, isLoading } = useQuery({
    queryKey: ["gallery"],
    queryFn: () => fetch("/api/gallery").then((r) => r.json() as Promise<GalleryResp>),
  });

  const photos = data?.items ?? [];

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="gallery" breadcrumbItems={[HOME_CRUMB, { label: "گالری تصاویر" }]} />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-8">
        {isLoading ? (
          <GridSkeleton count={8} />
        ) : photos.length === 0 ? (
          <EmptyState title="تصویری منتشر نشده" text="به‌زودی نخستین تصاویر این بخش منتشر می‌شود." />
        ) : (
          <>
            <p className="text-sm text-smoke mb-4 tabular-fa">{toFa(photos.length)} تصویر</p>

            {/* کامپوننت مشترک گالری — کاشی هم‌ابعاد + لایت‌باکس سایت */}
            <GalleryEmbed
              className="my-0"
              gridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
              photos={photos.map((p) => ({
                url: p.url,
                title: p.title,
                caption: p.caption || p.description || "",
              }))}
            />
          </>
        )}
      </div>
    </div>
  );
}
