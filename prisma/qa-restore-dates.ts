/** One-off QA cleanup: restore the original seeded departure date. */
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  const p = await db.program.update({
    where: { slug: "sabalan-northeast" },
    data: { startISO: "2026-11-13", startDateLabel: "۲۲ آبان" },
  });
  console.log("restored", p.slug, "startISO →", p.startISO);
}
main().finally(() => db.$disconnect());
