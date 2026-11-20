import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/peaks — فهرست قلهها (بدون درجهٔ سختی) + آمار برنامهها و ترکها. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";

  const where: Record<string, unknown> = { status: { not: "پیش‌نویس" } };
  // Draft peaks (وضعیت «پیش‌نویس» from the admin peaks manager) stay private;
  // all legacy status values («برنامه فعال دارد»، «بدون برنامه فعال»، …) stay public.
  if (q) {
    where.OR = [{ name: { contains: q } }, { province: { contains: q } }, { range: { contains: q } }];
  }

  const [peaks, programsCount, tracksCount] = await Promise.all([
    db.peak.findMany({ where, orderBy: { height: "desc" } }),
    db.program.count(),
    db.track.count({ where: { published: true } }),
  ]);
  return NextResponse.json({
    items: peaks,
    total: peaks.length,
    meta: { programsCount, tracksCount },
  });
}
