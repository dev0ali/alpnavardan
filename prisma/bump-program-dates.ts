/**
 * One-off (re-runnable): shift every program's startISO +1 Gregorian year so the
 * seeded departures are upcoming relative to "now", then recompute the Persian
 * labels (startDateLabel «۲۵ مهر», endDateLabel «۲۹ مهر ۱۴۰۵», regDeadlineLabel
 * «۳۰ شهریور ۱۴۰۴» = start − 7 days) using the verified jalaali-js helpers.
 * Run: bun prisma/bump-program-dates.ts
 */
import { PrismaClient } from "@prisma/client";
import { isoToJalali, jalaliToGregorian, FA_MONTHS, toFa } from "@/lib/fa";

const db = new PrismaClient();

function addDaysISO(iso: string, days: number): string {
  const [gy, gm, gd] = iso.split("-").map(Number);
  const d = new Date(gy, gm - 1, gd + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** «۲۵ مهر ۱۴۰۵» / «۲۵ مهر» (withYear=false) from an ISO date. */
function faLabel(iso: string, withYear: boolean): string {
  const p = isoToJalali(iso);
  if (!p) throw new Error("bad ISO " + iso);
  return withYear ? `${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]} ${toFa(p.jy)}` : `${toFa(p.jd)} ${FA_MONTHS[p.jm - 1]}`;
}

async function main() {
  const programs = await db.program.findMany({
    select: { id: true, slug: true, startISO: true, durationDays: true },
  });
  for (const p of programs) {
    const m = /^(\d{4})/.exec(p.startISO);
    if (!m) {
      console.log(`skip ${p.slug}: unparseable startISO ${p.startISO}`);
      continue;
    }
    const newStart = `${Number(m[1]) + 1}${p.startISO.slice(4)}`;
    const end = addDaysISO(newStart, Math.max(0, p.durationDays - 1));
    const deadline = addDaysISO(newStart, -7);
    await db.program.update({
      where: { id: p.id },
      data: {
        startISO: newStart,
        startDateLabel: faLabel(newStart, false),
        endDateLabel: faLabel(end, true),
        regDeadlineLabel: faLabel(deadline, true),
      },
    });
    console.log(
      `${p.slug}: ${p.startISO} → ${newStart} | ${faLabel(newStart, false)} تا ${faLabel(end, true)} | مهلت ${faLabel(deadline, true)}`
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
