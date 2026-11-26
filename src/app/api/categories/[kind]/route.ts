import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  readArticleCategoryRegistry,
  readGalleryCategoryRegistry,
  readSharedRegistry,
} from "@/lib/category-store";
import {
  ARTICLE_CATEGORY_DEFAULTS,
  GALLERY_CATEGORY_DEFAULTS,
  SHARED_CATEGORY_DEFAULTS,
  type ManagedCategory,
} from "@/lib/category-registry";

export const dynamic = "force-dynamic";

/**
 * GET /api/categories/[kind] — فهرست عمومی دسته‌بندی‌های «programs»، «reports»، «articles» یا «gallery».
 * پاسخ: ذخیره‌شده‌های رجیستری پنل ∪ دسته‌های واقعی روی رکوردها، با شمارندهٔ رکورد
 * و نام آیکون lucide (خالی = بدون آیکون). مورد «همه» توسط UI اضافه می‌شود.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const isProgram = kind === "programs";
  const isReport = kind === "reports";
  const isArticle = kind === "articles";
  const isGallery = kind === "gallery";
  if (!isProgram && !isReport && !isArticle && !isGallery) {
    return NextResponse.json({ error: "نوع دسته‌بندی نامعتبر است" }, { status: 404 });
  }

  const defaults = isArticle
    ? ARTICLE_CATEGORY_DEFAULTS
    : isGallery
      ? GALLERY_CATEGORY_DEFAULTS
      : SHARED_CATEGORY_DEFAULTS;

  let registry: ManagedCategory[];
  try {
    registry = isArticle
      ? await readArticleCategoryRegistry()
      : isGallery
        ? await readGalleryCategoryRegistry()
        : await readSharedRegistry();
  } catch {
    registry = [];
  }

  const counted = new Map<string, number>();
  try {
    if (isProgram) {
      const grouped = await db.program.groupBy({ by: ["category"], _count: { _all: true } });
      for (const g of grouped) {
        if (g.category && g.category.trim() !== "") counted.set(g.category, g._count._all);
      }
    } else if (isArticle) {
      const grouped = await db.article.groupBy({
        where: { published: true },
        by: ["kind"],
        _count: { _all: true },
      });
      for (const g of grouped) {
        if (g.kind && g.kind.trim() !== "") counted.set(g.kind, g._count._all);
      }
    } else if (isGallery) {
      const grouped = await db.galleryImage.groupBy({ by: ["category"], _count: { _all: true } });
      for (const g of grouped) {
        const key = g.category && g.category.trim() !== "" ? g.category : "سایر";
        counted.set(key, (counted.get(key) ?? 0) + g._count._all);
      }
    } else {
      const grouped = await db.report.groupBy({ by: ["type"], _count: { _all: true } });
      for (const g of grouped) {
        if (g.type && g.type.trim() !== "") counted.set(g.type, g._count._all);
      }
    }
  } catch {
    /* counts are cosmetic */
  }

  // رجیستری اول، بعد دسته‌های واقعی خارج از رجیستری (بدون آیکون) — مرتب فارسی
  const merged = new Map<string, ManagedCategory>();
  for (const cat of [...registry, ...defaults]) {
    if (!merged.has(cat.name)) merged.set(cat.name, cat);
  }
  for (const name of counted.keys()) {
    if (!merged.has(name)) merged.set(name, { name, icon: "" });
  }

  const categories = [...merged.values()]
    .sort((a, b) => a.name.localeCompare(b, "fa"))
    .map((cat) => ({ ...cat, count: counted.get(cat.name) ?? 0 }));

  return NextResponse.json({ categories });
}
