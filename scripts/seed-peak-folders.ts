/**
 * seed-peak-folders.ts — رجیستری پوشه‌های رسانهٔ گروه «قله‌ها» (6-b)
 *
 * برای «هر» قلهٔ ثبت‌شده در جدول Peak، دو مدخل در رجیستری پوشه‌های خالی
 * (Setting با کلید «mediaFolders» — همان قرارداد route پوشه‌ها) تضمین می‌شود:
 *   «قله‌ها»          → پوشهٔ والد گروه
 *   «قله‌ها/<نام قله»  → زیرپوشهٔ اختصاصی همان قله (مثل «قله‌ها/دماوند»)
 *
 * هیچ تصویری جابه‌جا نمی‌شود؛ فقط رجیستری (آرایهٔ JSON نام پوشه‌ها) تکمیل می‌شود.
 * Idempotent — اجرای مجدد دوبله نمی‌سازد.
 *
 * Run: bun run scripts/seed-peak-folders.ts
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const REGISTRY_KEY = "mediaFolders";
const PEAKS_ROOT = "قله‌ها";

async function main(): Promise<void> {
  const [peaks, setting] = await Promise.all([
    db.peak.findMany({ select: { name: true }, orderBy: { height: "desc" } }),
    db.setting.findUnique({ where: { key: REGISTRY_KEY } }),
  ]);

  let registry: string[] = [];
  if (setting) {
    try {
      const arr = JSON.parse(setting.value);
      if (Array.isArray(arr)) registry = arr.map((n) => String(n).trim()).filter(Boolean);
    } catch {
      registry = [];
    }
  }

  const wanted = [PEAKS_ROOT, ...peaks.map((p) => `${PEAKS_ROOT}/${p.name}`)];
  const before = new Set(registry);
  const merged = [...registry];
  let added = 0;
  for (const name of wanted) {
    if (!before.has(name)) {
      merged.push(name);
      added += 1;
    }
  }

  const value = JSON.stringify(merged);
  await db.setting.upsert({
    where: { key: REGISTRY_KEY },
    create: { key: REGISTRY_KEY, value },
    update: { value },
  });

  console.log(`قله‌های دیتابیس: ${peaks.length}`);
  for (const p of peaks) console.log(`  • ${p.name}`);
  console.log(`\nمدخل جدید: ${added} — مجموع رجیستری: ${merged.length}`);
  console.log("\nرجیستری نهایی «mediaFolders»:");
  console.log(JSON.stringify(merged, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
