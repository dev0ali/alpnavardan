import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/stats — aggregated homepage stats. */
export async function GET() {
  const [programsCount, peaksCount, articlesCount, reportsCount, photosCount] =
    await Promise.all([
      db.program.count(),
      db.peak.count(),
      db.article.count(),
      db.report.count(),
      db.galleryImage.count(),
    ]);
  return NextResponse.json({
    successfulClimbs: 250,
    peaksClimbed: 48,
    activeMembers: 1200,
    yearsExperience: 15,
    satisfaction: 96,
    programsCount,
    peaksCount,
    articlesCount,
    reportsCount,
    photosCount,
  });
}
