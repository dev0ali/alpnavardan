/**
 * One-off: backfill «route» waypoints for the 6 seeded peaks (live DB),
 * matching prisma/seed.ts. Safe to re-run (idempotent updateMany).
 * Run: bun prisma/peak-routes.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const ROUTES: Record<string, { title: string; alt: number }[]> = {
  "دماوند": [
    { title: "رینه", alt: 2260 },
    { title: "گوسفندسرا", alt: 3000 },
    { title: "بارگاه سوم", alt: 4200 },
    { title: "قله دماوند", alt: 5610 },
  ],
  "علم‌کوه": [
    { title: "رودبارک", alt: 2200 },
    { title: "سرچال", alt: 3950 },
    { title: "یخچال شمالی", alt: 4300 },
    { title: "قله علم‌کوه", alt: 4850 },
  ],
  "سبلان": [
    { title: "روستای نمیر", alt: 1800 },
    { title: "دشت سبلان", alt: 3200 },
    { title: "قله سبلان", alt: 4811 },
  ],
  "الوند": [
    { title: "گنج‌نامه", alt: 1800 },
    { title: "میدان میشان", alt: 2100 },
    { title: "قله الوند", alt: 2750 },
  ],
  "توچال": [
    { title: "دره درکه", alt: 1700 },
    { title: "پلنگ‌چال", alt: 2500 },
    { title: "قله توچال", alt: 3964 },
  ],
  "زردکوه بختیاری": [
    { title: "چلگرد", alt: 2200 },
    { title: "کول یخچالی", alt: 3600 },
    { title: "قله زردکوه", alt: 4221 },
  ],
};

async function main() {
  let n = 0;
  for (const [name, route] of Object.entries(ROUTES)) {
    const res = await db.peak.updateMany({ where: { name }, data: { route: JSON.stringify(route) } });
    n += res.count;
  }
  console.log(`✓ route backfilled for ${n} peak(s)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
