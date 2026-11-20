import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/search?q=… — unified Persian search across all content types.
 * Returns small grouped payloads for the header ⌘K search dialog.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ programs: [], peaks: [], articles: [], reports: [], photos: [] });
  }

  const [programs, peaks, articles, reports, photos] = await Promise.all([
    db.program.findMany({
      where: {
        OR: [
          { title: { contains: q } },
          { peakName: { contains: q } },
          { province: { contains: q } },
          { cityRegion: { contains: q } },
          { summary: { contains: q } },
        ],
      },
      select: {
        slug: true,
        title: true,
        image: true,
        province: true,
        cityRegion: true,
        peakName: true,
        difficulty: true,
        price: true,
        isFree: true,
        status: true,
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    db.peak.findMany({
      where: {
        OR: [{ name: { contains: q } }, { province: { contains: q } }, { range: { contains: q } }],
      },
      select: { name: true, height: true, province: true, range: true, image: true },
      orderBy: { height: "desc" },
      take: 4,
    }),
    db.article.findMany({
      where: {
        OR: [{ title: { contains: q } }, { excerpt: { contains: q } }, { tags: { contains: q } }],
      },
      select: { slug: true, title: true, cover: true, readTime: true },
      orderBy: { publishedISO: "desc" },
      take: 4,
    }),
    db.report.findMany({
      where: {
        OR: [
          { title: { contains: q } },
          { excerpt: { contains: q } },
          { programTitle: { contains: q } },
        ],
      },
      select: { slug: true, title: true, cover: true, author: true, dateLabel: true },
      orderBy: { dateISO: "desc" },
      take: 4,
    }),
    db.galleryImage.findMany({
      where: {
        OR: [
          { title: { contains: q } },
          { location: { contains: q } },
          { peak: { contains: q } },
          { photographer: { contains: q } },
          { category: { contains: q } },
        ],
      },
      select: { id: true, url: true, title: true, location: true, photographer: true },
      take: 4,
    }),
  ]);

  return NextResponse.json({ programs, peaks, articles, reports, photos });
}
