const { PrismaClient } = require("../node_modules/@prisma/client");
const db = new PrismaClient();
(async () => {
  const rows = await db.setting.findMany();
  for (const r of rows) console.log("KEY=" + r.key + " VAL=" + String(r.value).slice(0, 300));
  await db.$disconnect();
})().catch((e) => { console.error("ERR " + e.message); process.exit(1); });
