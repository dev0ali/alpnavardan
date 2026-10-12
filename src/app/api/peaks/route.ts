import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/peaks — searchable peak list. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  const difficulty = sp.get("difficulty") ?? "";

  const where: Record<string, unknown> = { status: { not: "پیش‌نویس" } };
  // Draft peaks (وضعیت «پیش‌نویس» from the admin peaks manager) stay private;
  // all legacy status values («برنامه فعال دارد»، «بدون برنامه فعال»، …) stay public.
  if (q) {
    where.OR = [{ name: { contains: q } }, { province: { contains: q } }, { range: { contains: q } }];
  }
  if (difficulty && difficulty !== "همه") where.difficulty = difficulty;

  const peaks = await db.peak.findMany({ where, orderBy: { height: "desc" } });
  return NextResponse.json({ items: peaks, total: peaks.length });
}
