/**
 * Server-side resolver for the public /gallery page (server-only — imports db).
 *
 * همگام‌سازی یکسان بین صفحهٔ عمومی /gallery و پنل ادمین
 * («سفارشی‌سازی سایت ← صفحه گالری تصاویر»):
 *  - اگر مدیر فهرست تصاویر صفحه را دستی انتخاب یا ویرایش کرده باشد
 *    (`config.curatedSelection === true`)، دقیقاً همان `selectedUrls` به ترتیب
 *    برگردانده می‌شوند (حتی اگر مدیر همه را پاک کرده باشد).
 *  - در حالت پیش‌فرض (پیش از ویرایش دستی)، حداکثر ۴ تصویر تازه به ازای هر
 *    دسته‌بندی رجیستری برگردانده می‌شود (و اگر موردی نبود، حداکثر ۱۶ تصویر تازه)
 *    و پنل ادمین نیز دقیقاً همین تصاویر زنده را پیش‌نمایش/هیدراته می‌کند.
 */

import { db } from "@/lib/db";
import { readGalleryCategoryRegistry } from "@/lib/category-store";
import type { ManagedCategory } from "@/lib/category-registry";
import {
  GALLERY_PAGE_CONFIG_KEY,
  sanitizeGalleryPageConfig,
  type GalleryPageConfig,
} from "@/lib/gallery-config";

export type GalleryImageRow = Awaited<ReturnType<typeof db.galleryImage.findMany>>[number];

export interface ResolvedGalleryPage {
  curated: boolean;
  photos: GalleryImageRow[];
  allPhotos: GalleryImageRow[];
  registry: ManagedCategory[];
  config: GalleryPageConfig;
}

export async function resolveGalleryPagePhotos(): Promise<ResolvedGalleryPage> {
  const [registry, configRow, allPhotos] = await Promise.all([
    readGalleryCategoryRegistry(),
    db.setting.findUnique({ where: { key: GALLERY_PAGE_CONFIG_KEY } }),
    db.galleryImage.findMany({ orderBy: { id: "desc" } }),
  ]);

  const config = sanitizeGalleryPageConfig(configRow?.value);

  if (config.curatedSelection) {
    const byUrl = new Map(allPhotos.map((p) => [p.url, p]));
    const photos = config.selectedUrls
      .map((u) => byUrl.get(u))
      .filter((p): p is GalleryImageRow => Boolean(p));
    return { curated: true, photos, allPhotos, registry, config };
  }

  // حالت پیش‌فرض زنده (همگام در سایت و ادمین پیش از انتخاب دستی)
  const perCat = new Map<string, number>();
  const regSet = new Set(registry.map((c) => c.name));
  let photos = allPhotos.filter((p) => {
    const cat = (p.category || "").trim() || "سایر";
    if (!regSet.has(cat)) return false;
    const n = perCat.get(cat) ?? 0;
    if (n >= 4) return false;
    perCat.set(cat, n + 1);
    return true;
  });

  if (photos.length === 0 && allPhotos.length > 0) {
    photos = allPhotos.slice(0, 16);
  }

  return { curated: false, photos, allPhotos, registry, config };
}
