/**
 * بررسی سلامت کتابچهٔ رسانه: هر رکورد GalleryImage که url محلی دارد
 * باید فایل متناظرش روی دیسک موجود باشد. خروجی: فهرست رکوردهای شکسته.
 */
import { PrismaClient } from "@prisma/client";
import { access } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const ROOT = process.cwd();

async function main() {
  const rows = await prisma.galleryImage.findMany({ select: { id: true, title: true, url: true, folder: true, dateLabel: true } });
  console.log(`کل رکوردهای رسانه: ${rows.length}`);
  const broken: { id: string; title: string; url: string; folder: string }[] = [];
  const external: string[] = [];
  for (const r of rows) {
    if (!r.url.startsWith("/uploads/media/")) {
      if (!r.url.startsWith("http")) external.push(`${r.title ?? "?"} → ${r.url}`);
      continue;
    }
    const p = path.join(ROOT, "public", r.url.replace(/^\//, ""));
    try {
      await access(p);
    } catch {
      broken.push({ id: r.id, title: (r.title ?? "?") + (r.dateLabel ? ` (${r.dateLabel})` : ""), url: r.url, folder: r.folder ?? "?" });
    }
  }
  console.log(`\n— رکوردهای با فایل گمشده روی دیسک (404 واقعی): ${broken.length}`);
  for (const b of broken) console.log(`  • [${b.folder}] ${b.title}\n      url: ${b.url}\n      id: ${b.id}`);
  console.log(`\n— urlهای غیر از /uploads/media/ (بدون بررسی): ${external.length}`);
  for (const e of external.slice(0, 10)) console.log(`  • ${e}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
