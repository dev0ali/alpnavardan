import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readGalleryCategoryRegistry } from "@/lib/category-store";
import { GALLERY_PAGE_CONFIG_KEY, sanitizeGalleryPageConfig } from "@/lib/gallery-config";

export const dynamic = "force-dynamic";

/**
 * GET /api/gallery — فهرست تصاویر گالری + دسته‌بندی‌ها (با آیکون و شمارنده) + تنظیمات صفحهٔ گالری.
 *
 * - به‌طور پیش‌فرض اگر تصاویر منتخب صفحهٔ گالری (`config.selectedUrls`) تنظیم شده باشند،
 *   تنها همان تصاویر به ترتیب انتخاب‌شده برگردانده می‌شوند و شمارش دسته‌بندی‌ها نیز بر پایهٔ
 *   همان مجموعه انجام می‌شود تا گالری عمومی شلوغ نشود.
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

  const [registry, configRow] = await Promise.all([
    readGalleryCategoryRegistry(),
    db.setting.findUnique({ where: { key: GALLERY_PAGE_CONFIG_KEY } }),
  ]);

  const config = sanitizeGalleryPageConfig(configRow?.value);
  const hasCuratedSelection = !includeAll && config.selectedUrls.length > 0;

  let basePhotos = await db.galleryImage.findMany({
    where: hasCuratedSelection ? { url: { in: config.selectedUrls } } : undefined,
    orderBy: { id: "desc" },
    ...(includeAll && take ? { take } : {}),
  });

  if (hasCuratedSelection) {
    const byUrl = new Map(basePhotos.map((p) => [p.url, p]));
    basePhotos = config.selectedUrls
      .map((u) => byUrl.get(u))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  } else if (!includeAll && !configRow) {
    // پیش‌فرض اولیه پیش از ذخیرهٔ تنظیمات: حداکثر ۴ تصویر به ازای هر دسته
    const perCat = new Map<string, number>();
    const regSet = new Set(registry.map((c) => c.name));
    basePhotos = basePhotos.filter((p) => {
      const cat = (p.category || "").trim();
      if (!regSet.has(cat)) return false;
      const n = perCat.get(cat) ?? 0;
      if (n >= 4) return false;
      perCat.set(cat, n + 1);
      return true;
    });
  }

  // شمارش دسته‌ها بر اساس تصاویر همین نمای گالری (پیش از فیلتر دسته/جست‌وجو)
  const counts = new Map<string, number>();
  for (const p of basePhotos) {
    const key = p.category && p.category.trim() !== "" ? p.category.trim() : "سایر";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const iconOf = new Map(registry.map((c) => [c.name, c.icon]));
  // حفظ ترتیب رجیستری (کوهنوردی، طبیعت و کمپ، اردو های آموزشی) + دسته‌های جانبی دارای تصویر
  const extraNames = [...counts.keys()]
    .filter((name) => !iconOf.has(name))
    .sort((a, b) => a.localeCompare(b, "fa"));
  const names = [...new Set([...registry.map((c) => c.name), ...extraNames])];
  const categoryDetails = names.map((name) => ({
    name,
    icon: iconOf.get(name) ?? "",
    count: counts.get(name) ?? 0,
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
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
