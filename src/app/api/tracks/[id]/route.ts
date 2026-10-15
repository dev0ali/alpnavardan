import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/admin-helpers";
import type { TrackPoint, TrackWaypoint } from "@/lib/gpx";
import type { ParkingLocation } from "@/lib/types";

export const dynamic = "force-dynamic";

/** GET /api/tracks/[id] — published track with parsed points + waypoints (no heavy JSON strings). */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const track = await db.track.findUnique({ where: { id } });
  if (!track || !track.published) {
    return NextResponse.json({ error: "مسیر یافت نشد یا منتشر نشده است." }, { status: 404 });
  }

  return NextResponse.json({
    track: {
      id: track.id,
      name: track.name,
      description: track.description,
      color: track.color,
      width: track.width,
      opacity: track.opacity,
      distanceKm: track.distanceKm,
      minElevation: track.minElevation,
      maxElevation: track.maxElevation,
      elevationGain: track.elevationGain,
      elevationLoss: track.elevationLoss,
      startElevation: track.startElevation,
      endElevation: track.endElevation,
      durationMin: track.durationMin,
      pointsCount: track.pointsCount,
      points: parseJson<TrackPoint[]>(track.pointsJson, []),
      waypoints: parseJson<TrackWaypoint[]>(track.waypointsJson, []),
      parkingLocation: (() => {
        const pk = parseJson<ParkingLocation | null>(track.parkingLocationJson, null);
        return pk && typeof pk.lat === "number" && typeof pk.lng === "number" ? pk : null;
      })(),
      fileUrl: track.fileUrl,
      fileType: track.fileType,
      originalName: track.originalName,
    },
  });
}
