import { db } from "@/lib/db";
import {
  parseCategoryRegistry,
  serializeCategoryRegistry,
  type ManagedCategory,
} from "@/lib/category-registry";

/**
 * رجیستری دسته‌بندی‌های محتوا (مقالات/صفحات) روی جدول Setting — کلید
 * «articleCategories». شکل داده از آرایهٔ رشته‌ای قدیمی به [{name, icon}]
 * ارتقا یافته؛ parseCategoryRegistry هر دو شکل را می‌خواند تا دادهٔ موجود
 * بدون مهاجرت دستی سالم بماند.
 */

export const ARTICLE_CATEGORY_KEY = "articleCategories";
export const ARTICLE_CATEGORY_DEFAULTS: ManagedCategory[] = [{ name: "عمومی", icon: "" }];

export async function readArticleRegistry(): Promise<ManagedCategory[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: ARTICLE_CATEGORY_KEY } });
    return row ? parseCategoryRegistry(row.value) : [];
  } catch {
    return [];
  }
}

export async function writeArticleRegistry(cats: ManagedCategory[]): Promise<void> {
  const seen = new Set<string>();
  const clean = cats.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)));
  await db.setting.upsert({
    where: { key: ARTICLE_CATEGORY_KEY },
    create: { key: ARTICLE_CATEGORY_KEY, value: serializeCategoryRegistry(clean) },
    update: { value: serializeCategoryRegistry(clean) },
  });
}
