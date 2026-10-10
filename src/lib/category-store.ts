import { db } from "@/lib/db";
import {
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
