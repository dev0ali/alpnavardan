import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/admin-helpers";
import { simplify, type TrackPoint, type TrackWaypoint } from "@/lib/gpx";
import type { ParkingLocation } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/tracks — published tracks list.
 *
 * Optional filters:
 *  - ?peak=<name>   → all GPS routes recorded for one peak (multi-route peaks:
 *    جبهه‌ها و مسیرهای مختلف). Response is a lightweight bundle (points compacted
 *    to ≤400 vertices) suitable for the peak page route-picker.
 *  - ?program=<slug> → the track(s) linked to a program.
 *  - ?meta=1        → stats only, no points (list views).
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const peak = sp.get("peak")?.trim() ?? "";
  const program = sp.get("program")?.trim() ?? "";
  const metaOnly = sp.get("meta") === "1";

  const where: Record<string, unknown> = { published: true };
  if (peak) where.peakName = peak;
  if (program) where.programSlug = program;

  const rows = await db.track.findMany({
    where,
    orderBy: { createdAt: "asc" },
    take: 24,
  });

  const shape = (t: (typeof rows)[number], points: TrackPoint[], waypoints: TrackWaypoint[]) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    color: t.color,
    width: t.width,
    opacity: t.opacity,
    distanceKm: t.distanceKm,
    minElevation: t.minElevation,
    maxElevation: t.maxElevation,
    elevationGain: t.elevationGain,
    elevationLoss: t.elevationLoss,
    startElevation: t.startElevation,
    endElevation: t.endElevation,
    durationMin: t.durationMin,
    distanceToSummitKm: t.distanceToSummitKm,
    returnDistanceKm: t.returnDistanceKm,
    summitElevation: t.summitElevation,
    elevationFromStart: t.elevationFromStart,
    pointsCount: t.pointsCount,
    points,
    waypoints,
    parkingLocation: (() => {
      const pk = parseJson<ParkingLocation | null>(t.parkingLocationJson, null);
      return pk && typeof pk.lat === "number" && typeof pk.lng === "number" ? pk : null;
    })(),
    fileUrl: t.fileUrl,
    fileType: t.fileType,
    originalName: t.originalName,
    programSlug: t.programSlug,
    featured: t.featured,
  });

  const items = rows.map((t) => {
    if (metaOnly) return shape(t, [], []);
    const points = simplify(parseJson<TrackPoint[]>(t.pointsJson, []), 400);
    const waypoints = parseJson<TrackWaypoint[]>(t.waypointsJson, []);
    return shape(t, points, waypoints);
  });

  return NextResponse.json({ items, total: items.length });
}
