import { db } from "@/lib/db";
import { parseJson } from "@/lib/admin-helpers";
import type { TrackWaypoint } from "@/lib/gpx";
import type { GuideInfo } from "@/lib/types";

/**
 * جزئیات تکمیلی برنامه برای باکس «جزئیات برنامه» صفحهٔ گزارش:
 * سرپرست، محل شروع حرکت، ساعت شروع/پایان و وضعیت چشمه در مسیر.
 *
 * منابع:
 * - برنامهٔ متناظر گزارش (با نام قله/عنوان گزارش پیدا می‌شود): سرپرست، ساعت حرکت
 *   و بازگشت، شهر/منطقه
 * - فایل GPS مسیر (waypoints): چشمه/آبخواری در مسیر
 */
export interface ReportDetails {
  /** سرپرست برنامه */
  guideName: string;
  /** نقش سرپرست */
  guideRole: string;
  /** محل شروع حرکت */
  startLocation: string;
  /** ساعت شروع پیمایش */
  startTime: string;
  /** ساعت اتمام برنامه */
  endTime: string;
  /** چشمه در مسیر — «دارد: نام» | «ندارد» | «نامشخص» */
  spring: string;
}

/** نشانه‌های چشمه/آبخواری در نام یا نوع waypoint مسیر */
const SPRING_HINTS = ["چشمه", "چشمه‌خوار", "چشمه خوار", "آبخوار", "آب‌خوار", "منبع آب", "چشمک"];

function findSpring(waypoints: TrackWaypoint[]): string {
  const hit = waypoints.find((w) => {
    const hay = `${w.name ?? ""} ${w.type ?? ""}`;
    return SPRING_HINTS.some((h) => hay.includes(h));
  });
  if (hit) return `دارد — ${hit.name}`;
  return waypoints.length > 0 ? "ندارد" : "نامشخص";
}

/**
 * @param programTitle نام قله/برنامهٔ گزارش (programTitle)
 * @param trackSlug شناسهٔ مسیر GPS گزارش (اگر دارد)
 * @param fallbackStartTime ساعت شروع از آمار خودِ گزارش
 * @param fallbackReturnTime ساعت پایان از آمار خودِ گزارش
 * @param fallbackLocation شهر/منطقهٔ خودِ گزارش
 */
export async function getReportDetails(opts: {
  programTitle: string;
  trackSlug?: string;
  fallbackStartTime?: string;
  fallbackReturnTime?: string;
  fallbackLocation?: string;
}): Promise<ReportDetails> {
  const { programTitle, trackSlug } = opts;

  const [program, track] = await Promise.all([
    programTitle
      ? db.program.findFirst({
          where: { OR: [{ peakName: programTitle }, { title: programTitle }] },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve(null),
    trackSlug ? db.track.findUnique({ where: { id: trackSlug } }) : Promise.resolve(null),
  ]);

  const guide = program ? parseJson<GuideInfo | null>(program.guide, null) : null;
  const waypoints = track ? parseJson<TrackWaypoint[]>(track.waypointsJson, []) : [];

  return {
    guideName: guide?.name?.trim() ?? "",
    guideRole: guide?.role?.trim() ?? "",
    startLocation: (program?.cityRegion?.trim() || opts.fallbackLocation?.trim() || ""),
    startTime: program?.departureTime?.trim() || opts.fallbackStartTime?.trim() || "",
    endTime: program?.returnTime?.trim() || opts.fallbackReturnTime?.trim() || "",
    spring: findSpring(waypoints),
  };
}
