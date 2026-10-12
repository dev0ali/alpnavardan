/**
 * One-off (re-runnable): give the calendar some season variety and fix a stale
 * demo status. Three programs are moved to spread the season chips:
 *   tochal-night          2026-10-23 → 2027-01-08  «۱۸ دی»    زمستانه + status was wrongly «در حال اجرا» a month before start → «در حال ثبت‌نام»
 *   zagros-spring         2026-12-03 → 2027-05-05  «۱۵ اردیبهشت»  بهاره (matches the «spring» in its slug)
 *   training-camp-tehran  2026-11-06 → 2027-07-03  «۱۱ تیر»    تابستانه + status → «به‌زودی» (furthest departure)
 * Persian labels (start/end/deadline) are recomputed from ISO with the same
 * jalaali helpers the calendar uses, so labels and grid stay in lockstep.
 * Run: bun prisma/reseason-programs.ts
 */
import { PrismaClient } from "@prisma/client";
import { isoToJalali, FA_MONTHS, toFa } from "@/lib/fa";

const db = new PrismaClient();

function addDaysISO(iso: string, days: number): string {
  const [gy, gm, gd] = iso.split("-").map(Number);
  const d = new Date(gy, gm - 1, gd + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** «۱۸ دی ۱۴۰۵» / «۱۸ دی» (withYear=false) from an ISO date. */
function faLabel(iso: string, withYear: boolean): string {
  const p = isoToJalali(iso);
  if (!p) throw new Error("bad ISO " + iso);
  return withYear ? `${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]} ${toFa(p.jy)}` : `${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]}`;
}

const MOVES: { slug: string; startISO: string; status?: string }[] = [
  { slug: "tochal-night", startISO: "2027-01-08", status: "در حال ثبت‌نام" },
  { slug: "zagros-spring", startISO: "2027-05-05", status: "به‌زودی" },
  { slug: "training-camp-tehran", startISO: "2027-07-03", status: "به‌زودی" },
];

async function main() {
  for (const mv of MOVES) {
    const p = await db.program.findUnique({
      where: { slug: mv.slug },
      select: { id: true, slug: true, startISO: true, durationDays: true, status: true },
    });
    if (!p) {
      console.log(`skip ${mv.slug}: not found`);
      continue;
    }
    const end = addDaysISO(mv.startISO, Math.max(0, p.durationDays - 1));
    const deadline = addDaysISO(mv.startISO, -7);
    await db.program.update({
      where: { id: p.id },
      data: {
        startISO: mv.startISO,
        startDateLabel: faLabel(mv.startISO, false),
        endDateLabel: faLabel(end, true),
        regDeadlineLabel: faLabel(deadline, true),
        ...(mv.status ? { status: mv.status } : {}),
      },
    });
    console.log(
      `${p.slug}: ${p.startISO} → ${mv.startISO} | ${faLabel(mv.startISO, false)} تا ${faLabel(end, true)} | مهلت ${faLabel(deadline, true)} | وضعیت ${p.status} → ${mv.status ?? p.status}`
    );
  }
  console.log("done");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
