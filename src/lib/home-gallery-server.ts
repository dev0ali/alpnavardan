/**
 * Server-side resolver for the homepage gallery (server-only — imports db).
 *
 * گالری صفحه اصلی از کلید «homeGallery» در جدول Setting خوانده می‌شود: آرایهٔ
 * مرتب اسلات‌ها ({ url, layout, crop } یا آدرس‌های متنی قدیمی). اگر این کلید ذخیره
 * نشده باشد (دادهٔ قدیمی)، برای سازگاری تازه‌ترین تصاویر پوشهٔ «گالری» برگردانده می‌شود.
 *
 * URLهایی که ردیفشان از کتابخانه حذف شده (فایل هم پاک شده) از خروجی کنار گذاشته
 * می‌شوند؛ آدرس‌های دستی خارج از کتابخانه بدون ردیف نمایش داده می‌شوند.
 */

import { db } from "@/lib/db";
import {
  HOME_GALLERY_FOLDER,
  HOME_GALLERY_SETTING_KEY,
  sanitizeHomeGallerySlots,
  type HomeGalleryCrop,
  type HomeGalleryLayout,
} from "@/lib/home-config";

export type GalleryRow = Awaited<ReturnType<typeof db.galleryImage.findMany>>[number];

export interface HomeGalleryEntry {
  url: string;
  layout: HomeGalleryLayout;
  crop: HomeGalleryCrop;
  /** ردیف کتابخانه رسانه؛ برای آدرس‌های دستی null است. */
  row: GalleryRow | null;
}

export interface ResolvedHomeGallery {
  /** true = انتخاب دستی ذخیره‌شده؛ false = حالت سازگاری (پوشهٔ «گالری») */
  curated: boolean;
  entries: HomeGalleryEntry[];
}

export async function resolveHomeGallery(): Promise<ResolvedHomeGallery> {
  let raw: unknown;
  try {
    const row = await db.setting.findUnique({ where: { key: HOME_GALLERY_SETTING_KEY } });
    raw = row ? JSON.parse(row.value) : undefined;
  } catch (e) {
    console.error("[home-gallery] reading setting failed:", e);
    raw = undefined;
  }

  const slots = sanitizeHomeGallerySlots(raw);

  // حالت سازگاری — قبل از اولین ذخیرهٔ انتخاب دستی، رفتار قدیمی (پوشهٔ «گالری»)
  if (slots === null) {
    try {
      const rows = await db.galleryImage.findMany({
        where: { folder: HOME_GALLERY_FOLDER },
        orderBy: { id: "desc" },
        take: 6,
      });
      return {
        curated: false,
        entries: rows.map((row) => ({ url: row.url, layout: "auto", crop: "center", row })),
      };
    } catch (e) {
      console.error("[home-gallery] legacy folder fallback failed:", e);
      return { curated: false, entries: [] };
    }
  }

  if (slots.length === 0) return { curated: true, entries: [] };

  try {
    const rows = await db.galleryImage.findMany({
      where: { url: { in: slots.map((s) => s.url) } },
    });
    const byUrl = new Map(rows.map((row) => [row.url, row]));
    const entries: HomeGalleryEntry[] = [];
    for (const slot of slots) {
      const row = byUrl.get(slot.url) ?? null;
      if (row) {
        entries.push({ url: slot.url, layout: slot.layout, crop: slot.crop, row });
      } else if (!slot.url.startsWith("/uploads/")) {
        entries.push({ url: slot.url, layout: slot.layout, crop: slot.crop, row: null });
      }
      // /uploads/ بدون ردیف = تصویر از رسانه حذف شده → نمایش داده نمی‌شود
    }
    return { curated: true, entries };
  } catch (e) {
    console.error("[home-gallery] resolving selection failed:", e);
    return { curated: true, entries: [] };
  }
}
