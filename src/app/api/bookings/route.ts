import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/bookings?phone=09xxxxxxxxx — real bookings made with this phone. */
export async function GET(req: NextRequest) {
  const phone = req.nextUrl.searchParams.get("phone")?.trim();
  if (!phone || !/^09\d{9}$/.test(phone)) {
    return NextResponse.json({ items: [], total: 0 });
  }

  const bookings = await db.booking.findMany({
    where: { phone },
    orderBy: { createdAt: "desc" },
  });

  const items = await Promise.all(
    bookings.map(async (b) => {
      const program = await db.program.findUnique({
        where: { slug: b.programSlug },
        select: {
          slug: true,
          title: true,
          peakName: true,
          image: true,
          startDateLabel: true,
          endDateLabel: true,
          startISO: true,
          status: true,
          difficulty: true,
          durationDays: true,
          priceMember: true,
          maxAlt: true,
          guide: true,
        },
      });
      return { ...b, program };
    })
  );

  return NextResponse.json({ items: items.filter((i) => i.program), total: items.length });
}
