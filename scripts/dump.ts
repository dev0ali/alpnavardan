import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const main = async () => {
  const programs = await db.program.findMany({ select: { slug: true, title: true, peakName: true, startISO: true, status: true, trackSlug: true, startDateLabel: true }, orderBy: { startISO: "asc" } });
  console.log("=== PROGRAMS ===");
  for (const p of programs) console.log(`${p.slug} | ${p.title} | peak=${p.peakName} | ${p.startISO} | ${p.startDateLabel} | ${p.status} | track=${p.trackSlug}`);
  const peaks = await db.peak.findMany({ select: { name: true, height: true, province: true, lat: true, lng: true, trackSlug: true } });
  console.log("=== PEAKS ===");
  for (const p of peaks) console.log(`${p.name} | ${p.height} | ${p.province} | ${p.lat},${p.lng} | track=${p.trackSlug}`);
  const team = await db.teamMember.findMany({ select: { name: true, role: true, sortOrder: true }, orderBy: { sortOrder: "asc" } });
  console.log("=== TEAM ===");
  for (const t of team) console.log(`${t.name} | ${t.role} | sort=${t.sortOrder}`);
  const tracks = await db.track.findMany({ select: { name: true, peakName: true, programSlug: true, reportSlug: true } });
  console.log("=== TRACKS ===");
  for (const t of tracks) console.log(`${t.name} | peak=${t.peakName} | program=${t.programSlug} | report=${t.reportSlug}`);
};
main().finally(() => db.$disconnect());
