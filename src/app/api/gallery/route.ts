import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readGalleryCategoryRegistry } from "@/lib/category-store";
import { GALLERY_PAGE_CONFIG_KEY, sanitizeGalleryPageConfig } from "@/lib/gallery-config";
import { resolveGalleryPagePhotos } from "@/lib/gallery-page-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/gallery — فهرست تصاویر گالری + دسته‌بندی‌ها (با آیکون و شمارنده) + تنظیمات صفحهٔ گالری.
 *
 * - به‌طور پیش‌فرض خروجی صفحهٔ عمومی از `resolveGalleryPagePhotos()` می‌آید تا دقیقاً با
 *   بخش «صفحه گالری تصاویر» پنل ادمین همگام باشد.
 * - اگر `all=1` فرستاده شود (فقط مصرف پنل ادمین برای lookup فهرست رسانه)، همهٔ ردیف‌های رسانه برمی‌گردند.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const category = sp.get("category") ?? "همه";
  const folder = (sp.get("folder") ?? "").trim();
  const q = (sp.get("q") ?? "").trim();
  const includeAll = sp.get("all") === "1";
  const pageSizeRaw = sp.get("pageSize");

  const take =
    pageSizeRaw !== null && Number.isFinite(Number(pageSizeRaw)) && Number(pageSizeRaw) >= 1
      ? Math.min(200, Math.floor(Number(pageSizeRaw)))
      : undefined;

  let basePhotos: Awaited<ReturnType<typeof db.galleryImage.findMany>>;
  let registry: Awaited<ReturnType<typeof readGalleryCategoryRegistry>>;
  let config: ReturnType<typeof sanitizeGalleryPageConfig>;
  let curated = false;

  if (includeAll) {
    const [reg, configRow, rows] = await Promise.all([
      readGalleryCategoryRegistry(),
      db.setting.findUnique({ where: { key: GALLERY_PAGE_CONFIG_KEY } }),
      db.galleryImage.findMany({
        orderBy: { id: "desc" },
        ...(take ? { take } : {}),
      }),
    ]);
    registry = reg;
    config = sanitizeGalleryPageConfig(configRow?.value);
    basePhotos = rows;
    curated = Boolean(config.curatedSelection);
  } else {
    const resolved = await resolveGalleryPagePhotos();
    registry = resolved.registry;
    config = resolved.config;
    basePhotos = resolved.photos;
    curated = resolved.curated;
  }

  // شمارش دسته‌ها بر اساس تصاویر همین نمای گالری (پیش از فیلتر دسته/جست‌وجو)
  const counts = new Map<string, number>();
  for (const p of basePhotos) {
    const key = p.category && p.category.trim() !== "" ? p.category.trim() : "سایر";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const iconOf = new Map(registry.map((c) => [c.name, c.icon]));
  // حفظ ترتیب رجیستری + دسته‌های جانبی دارای تصویر
  const extraNames = [...counts.keys()]
    .filter((name) => !iconOf.has(name))
    .sort((a, b) => a.localeCompare(b, "fa"));
  const names = [...new Set([...registry.map((c) => c.name), ...extraNames])];
  const categoryDetails = names.map((name) => ({
    name,
    icon: iconOf.get(name) ?? "",
    count: counts.get(name) ?? 0,
    inRegistry: iconOf.has(name),
  }));

  // اعمال فیلترهای درخواستی روی خروجی نهایی
  const needle = q.toLowerCase();
  let photos = basePhotos.filter((p) => {
    if (category !== "همه" && (p.category || "سایر").trim() !== category) return false;
    if (folder && folder !== "همه" && p.folder !== folder) return false;
    if (needle) {
      const hay = [p.title, p.peak, p.location, p.photographer, p.category, p.tags]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  if (!includeAll && take) {
    photos = photos.slice(0, take);
  }

  return NextResponse.json(
    {
      items: photos,
      total: photos.length,
      categories: names,
      categoryDetails,
      config,
      curated,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
