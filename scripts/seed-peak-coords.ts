import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

/* مختصات واقعی قلل — بر پایهٔ داده‌های ثبت‌شدهٔ کوهستان */
const COORDS: Record<string, { lat: number; lng: number }> = {
  "دماوند": { lat: 35.955, lng: 52.1094 },
  "علم‌کوه": { lat: 36.4347, lng: 50.9747 },
  "سبلان": { lat: 38.437, lng: 47.835 },
  "الوند": { lat: 34.637, lng: 48.437 },
  "توچال": { lat: 35.883, lng: 51.425 },
  "زردکوه بختیاری": { lat: 32.652, lng: 50.05 },
};

const main = async () => {
  for (const [name, c] of Object.entries(COORDS)) {
    const r = await db.peak.updateMany({ where: { name }, data: c });
    console.log(name, r.count ? "→ OK" : "→ NOT FOUND");
  }
  await db.$disconnect();
};
main();
