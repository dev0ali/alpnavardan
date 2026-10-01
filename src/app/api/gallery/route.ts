import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/gallery — photo grid with category/folder filters + free-text search.
 *  All params are optional: with none, behaves exactly as the original endpoint. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const category = sp.get("category") ?? "همه";
  const folder = (sp.get("folder") ?? "").trim();
  const q = (sp.get("q") ?? "").trim();
  const pageSizeRaw = sp.get("pageSize");

  const where: Record<string, unknown> = {};
  if (category !== "همه") where.category = category;
  if (folder && folder !== "همه") where.folder = folder;
  if (q) {
    // SQLite «contains» maps to LIKE — case-insensitive for latin letters.
    where.OR = [
      { title: { contains: q } },
      { peak: { contains: q } },
      { location: { contains: q } },
      { photographer: { contains: q } },
      { category: { contains: q } },
      { tags: { contains: q } },
    ];
  }
  const take =
    pageSizeRaw !== null && Number.isFinite(Number(pageSizeRaw)) && Number(pageSizeRaw) >= 1
      ? Math.min(200, Math.floor(Number(pageSizeRaw)))
      : undefined;

  const photos = await db.galleryImage.findMany({ where, ...(take ? { take } : {}) });
  return NextResponse.json({ items: photos, total: photos.length });
}
