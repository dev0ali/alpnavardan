/**
 * One-off QA: shift a program's startISO to +3 days (inside the 7-day cancel
 * cutoff) so the profile shows «تماس با باشگاه» instead of «لغو».
 * Run: bun prisma/qa-near-cancel.ts   (idempotent via upsert of the marker)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const SLUG = "sabalan-northeast";

async function main() {
  const near = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const p = await db.program.update({
    where: { slug: SLUG },
    data: { startISO: near, startDateLabel: "پیش از ۷ روز دیگر" },
  });
  console.log("updated", p.slug, "startISO →", p.startISO);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
