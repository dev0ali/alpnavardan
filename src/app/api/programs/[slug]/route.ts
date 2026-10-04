import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { effectiveStatus } from "@/lib/status";
import { applyGuideLabels } from "@/lib/guide-label";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, string>) => ({
  ...r,
  // D6: past-date programs are automatically «پایان یافته»
  status: effectiveStatus(r as unknown as { startISO: string; status: string }),
  itinerary: JSON.parse(r.itinerary),
  meals: JSON.parse(r.meals),
  gear: JSON.parse(r.gear),
  faq: JSON.parse(r.faq),
  includes: JSON.parse(r.includes),
  excludes: JSON.parse(r.excludes),
  guide: JSON.parse(r.guide),
});

/** GET /api/programs/[slug] — single program + similar programs. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const program = await db.program.findUnique({ where: { slug } });
  if (!program) {
    return NextResponse.json({ error: "برنامه یافت نشد" }, { status: 404 });
  }
  const similarRows = await db.program.findMany({
    where: { slug: { not: slug }, OR: [{ province: program.province }, { difficulty: program.difficulty }] },
    take: 2,
    orderBy: { createdAt: "desc" },
  });
  const [programHydrated, ...similar] = await applyGuideLabels([
    hydrate(program),
    ...similarRows.map(hydrate),
  ]);
  return NextResponse.json({ program: programHydrated, similar });
}
