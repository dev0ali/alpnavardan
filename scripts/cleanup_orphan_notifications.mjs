#!/usr/bin/env bun
// پاک‌سازی یک‌بارهٔ اعلان‌های یتیم:
// اعلان‌هایی که به /programs/<slug> لینک دارند ولی برنامهٔ مقصد حذف شده است
// (مثل اعلان‌های «ثبت‌نام جدید» برنامه‌های آزمایشی) به‌همراه سطرهای
// خوانده‌شدن‌شان از دیتابیس حذف می‌شوند.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const notifs = await db.notification.findMany({
  where: { link: { startsWith: "/programs/" } },
  select: { id: true, title: true, link: true },
});

const programSlugs = new Set(
  (await db.program.findMany({ select: { slug: true } })).map((p) => p.slug)
);

const orphans = notifs.filter((n) => {
  const slug = n.link.slice("/programs/".length).split(/[?#]/)[0];
  return !programSlugs.has(slug);
});

console.log(`اعلان‌های لینک‌دار به برنامه: ${notifs.length}`);
console.log(`اعلان یتیم (برنامهٔ حذف‌شده): ${orphans.length}`);

if (orphans.length > 0) {
  const ids = orphans.map((n) => n.id);
  for (const n of orphans) console.log(`  ✗ حذف: ${n.title} → ${n.link}`);
  await db.$transaction([
    db.notificationRead.deleteMany({ where: { notificationId: { in: ids } } }),
    db.notification.deleteMany({ where: { id: { in: ids } } }),
  ]);
  console.log(`✓ ${ids.length} اعلان یتیم + سطرهای خوانده‌شدن مربوطه حذف شد`);
}

const remaining = await db.notification.count();
console.log(`اعلان‌های باقی‌مانده در دیتابیس: ${remaining}`);
await db.$disconnect();
