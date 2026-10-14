import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { effectiveStatus } from "@/lib/status";
import { applyGuideLabels } from "@/lib/guide-label";
import { applyTrackAltitudes } from "@/lib/track-altitude";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({
  ...r,
  // D6: past-date programs are automatically «پایان یافته»
  status: effectiveStatus(r as unknown as { startISO: string; status: string }),
  itinerary: JSON.parse(String(r.itinerary)),
  meals: JSON.parse(String(r.meals)),
  gear: JSON.parse(String(r.gear)),
  faq: JSON.parse(String(r.faq)),
  includes: JSON.parse(String(r.includes)),
  excludes: JSON.parse(String(r.excludes)),
  guide: JSON.parse(String(r.guide)),
});

/** GET /api/programs/[slug] — single program + similar programs. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const program = await db.program.findUnique({ where: { slug } });
  if (!program || program.published === false) {
    return NextResponse.json({ error: "برنامه یافت نشد" }, { status: 404 });
  }
  const similarRows = await db.program.findMany({
    where: { slug: { not: slug }, published: true, OR: [{ province: program.province }, { difficulty: program.difficulty }] },
    take: 2,
    orderBy: { createdAt: "desc" },
  });
  const [programHydrated, ...similar] = await applyTrackAltitudes(
    await applyGuideLabels([hydrate(program), ...similarRows.map(hydrate)])
  );
  return NextResponse.json({ program: programHydrated, similar });
}
