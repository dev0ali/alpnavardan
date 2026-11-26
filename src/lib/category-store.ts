import { db } from "@/lib/db";
import {
  ARTICLE_CATEGORY_DEFAULTS,
  ARTICLE_CATEGORY_KEY,
  GALLERY_CATEGORY_DEFAULTS,
  GALLERY_CATEGORY_KEY,
  PROGRAM_CATEGORY_KEY,
  REPORT_CATEGORY_KEY,
  SHARED_CATEGORY_KEY,
  parseCategoryRegistry,
  serializeCategoryRegistry,
  type ManagedCategory,
} from "@/lib/category-registry";

/**
 * خواندن/نوشتن رجیستری یکپارچهٔ دسته‌بندی (برنامه‌ها + گزارش سفر).
 * در اولین خواندن، ردیف‌های دو رجیستری قدیمی ادغام و روی کلید مشترک
 * ذخیره می‌شود تا هیچ دستهٔ ساخته‌شده‌ای گم نشود؛ بعد از آن فقط کلید
 * مشترک خوانده/نوشته می‌شود.
 */
export async function readSharedRegistry(): Promise<ManagedCategory[]> {
  try {
    const shared = await db.setting.findUnique({ where: { key: SHARED_CATEGORY_KEY } });
    if (shared) return parseCategoryRegistry(shared.value);
    const [legacyPrograms, legacyReports] = await Promise.all([
      db.setting.findUnique({ where: { key: PROGRAM_CATEGORY_KEY } }),
      db.setting.findUnique({ where: { key: REPORT_CATEGORY_KEY } }),
    ]);
    const merged = new Map<string, ManagedCategory>();
    for (const c of [
      ...parseCategoryRegistry(legacyPrograms?.value),
      ...parseCategoryRegistry(legacyReports?.value),
    ]) {
      if (!merged.has(c.name)) merged.set(c.name, c);
    }
    const out = [...merged.values()];
    if (out.length > 0) await writeSharedRegistry(out);
    return out;
  } catch {
    return [];
  }
}

export async function writeSharedRegistry(cats: ManagedCategory[]): Promise<void> {
  const seen = new Set<string>();
  const clean = cats.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)));
  const value = serializeCategoryRegistry(clean);
  await db.setting.upsert({
    where: { key: SHARED_CATEGORY_KEY },
    create: { key: SHARED_CATEGORY_KEY, value },
    update: { value },
  });
}

/** خواندن/نوشتن رجیستری دسته‌بندی مقالات آموزشی — در نبود رکورد، با پیش‌فرض‌ها seed می‌شود. */
export async function readArticleCategoryRegistry(): Promise<ManagedCategory[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: ARTICLE_CATEGORY_KEY } });
    if (row) {
      const parsed = parseCategoryRegistry(row.value);
      if (parsed.length > 0) return parsed;
    }
    await writeArticleCategoryRegistry(ARTICLE_CATEGORY_DEFAULTS);
    return ARTICLE_CATEGORY_DEFAULTS;
  } catch {
    return ARTICLE_CATEGORY_DEFAULTS;
  }
}

export async function writeArticleCategoryRegistry(cats: ManagedCategory[]): Promise<void> {
  const seen = new Set<string>();
  const clean = cats.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)));
  const value = serializeCategoryRegistry(clean);
  await db.setting.upsert({
    where: { key: ARTICLE_CATEGORY_KEY },
    create: { key: ARTICLE_CATEGORY_KEY, value },
    update: { value },
  });
}

/** خواندن/نوشتن رجیستری دسته‌بندی گالری تصاویر (مشترک با کتابخانه رسانه — پشتیبانی از دادهٔ رشته‌ای قدیمی). */
export async function readGalleryCategoryRegistry(): Promise<ManagedCategory[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: GALLERY_CATEGORY_KEY } });
    const iconByDefault = new Map(GALLERY_CATEGORY_DEFAULTS.map((d) => [d.name, d.icon]));
    if (row) {
      let rawArr: unknown = null;
      try {
        rawArr = JSON.parse(row.value);
      } catch {
        rawArr = null;
      }
      const legacyStringNames = new Set<string>(
        Array.isArray(rawArr)
          ? rawArr.filter((x): x is string => typeof x === "string").map((x) => x.trim())
          : []
      );
      const parsed = parseCategoryRegistry(row.value).map((c) => ({
        name: c.name,
        // فقط اگر دادهٔ قدیمی به‌صورت رشتهٔ ساده بوده آیکون پیش‌فرض بنشیند؛
        // اگر مدیر آیکون را عمداً پاک کرده باشد (رشتهٔ خالی روی آبجکت)، برگردانده نمی‌شود.
        icon: c.icon || (legacyStringNames.has(c.name) ? iconByDefault.get(c.name) ?? "" : ""),
      }));
      if (parsed.length > 0) return parsed;
    }
    const existing = await db.galleryImage.findMany({ distinct: ["category"], select: { category: true } });
    const extra = existing
      .map((r) => String(r.category ?? "").trim())
      .filter((c) => c && !iconByDefault.has(c))
      .map((name) => ({ name, icon: "" }));
    const seeded = [...GALLERY_CATEGORY_DEFAULTS, ...extra];
    await writeGalleryCategoryRegistry(seeded);
    return seeded;
  } catch {
    return GALLERY_CATEGORY_DEFAULTS;
  }
}

export async function writeGalleryCategoryRegistry(cats: ManagedCategory[]): Promise<void> {
  const seen = new Set<string>();
  const clean = cats.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)));
  const value = serializeCategoryRegistry(clean);
  await db.setting.upsert({
    where: { key: GALLERY_CATEGORY_KEY },
    create: { key: GALLERY_CATEGORY_KEY, value },
    update: { value },
  });
}
