import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/peaks — فهرست قلهها (بدون درجهٔ سختی) + آمار برنامهها و ترکها.
 * هر قله آرایهٔ مسافت ترک‌های منتشرشدهٔ خودش را هم می‌گیرد (trackDistances)
 * تا مرتب‌سازی «بیشترین/کمترین پیمایش» سمت کلاینت بین ترک‌ها انجام شود. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";

  const where: Record<string, unknown> = { status: { not: "پیش‌نویس" } };
  // Draft peaks (وضعیت «پیش‌نویس» from the admin peaks manager) stay private;
  // all legacy status values («برنامه فعال دارد»، «بدون برنامه فعال»، …) stay public.
  if (q) {
    where.OR = [{ name: { contains: q } }, { province: { contains: q } }, { range: { contains: q } }];
  }

  const [peaks, programsCount, tracks] = await Promise.all([
    db.peak.findMany({ where, orderBy: { height: "desc" } }),
    db.program.count(),
    db.track.findMany({
      where: { published: true },
      select: { peakName: true, distanceKm: true },
    }),
  ]);

  // مسافت ترک‌های هر قله — مبنای مرتب‌سازی «پیمایش» (خواستهٔ کاربر):
  // سورت در اصل بین ترک‌های مسیر انجام می‌شود و هر قله فقط یک‌بار می‌آید.
  const distByPeak = new Map<string, number[]>();
  for (const t of tracks) {
    const name = t.peakName?.trim();
    if (!name) continue;
    const d = Number(t.distanceKm);
    if (!Number.isFinite(d) || d <= 0) continue;
    const arr = distByPeak.get(name);
    if (arr) arr.push(d);
    else distByPeak.set(name, [d]);
  }

  const items = peaks.map((p) => ({
    ...p,
    trackDistances: distByPeak.get(p.name) ?? [],
  }));

  return NextResponse.json({
    items,
    total: items.length,
    meta: { programsCount, tracksCount: tracks.length },
  });
}
