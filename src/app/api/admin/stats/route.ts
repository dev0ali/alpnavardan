import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard } from "@/lib/admin-helpers";
import { sweepExpiredPrograms } from "@/lib/sweep";

export const dynamic = "force-dynamic";

/** GET /api/admin/stats — dashboard counts + latest bookings & messages. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  // keep dashboard counters consistent with auto-expired programs
  await sweepExpiredPrograms();

  const [
    programs,
    articles,
    reports,
    gallery,
    bookings,
    members,
    messages,
    comments,
  ] = await Promise.all([
    db.program.count(),
    db.article.count(),
    db.report.count(),
    db.galleryImage.count(),
    db.booking.count(),
    db.member.count(),
    db.contactMessage.count(),
    db.comment.count(),
  ]);

  const [latestBookings, latestMessages] = await Promise.all([
    db.booking.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
    db.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
  ]);

  const programRows = await db.program.findMany({ select: { slug: true, title: true } });
  const titleOf = new Map(programRows.map((p) => [p.slug, p.title]));

  return NextResponse.json({
    ok: true,
    counts: { programs, articles, reports, gallery, bookings, members, messages, comments },
    latestBookings: latestBookings.map((b) => ({ ...b, programTitle: titleOf.get(b.programSlug) ?? b.programSlug })),
    latestMessages,
  });
}
