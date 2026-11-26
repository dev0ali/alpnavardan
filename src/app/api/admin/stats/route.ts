import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { guard, getSessionRole } from "@/lib/admin-helpers";
import { sweepExpiredPrograms } from "@/lib/sweep";
import { effectiveStatus } from "@/lib/status";
import { tehranDayShift, tehranMidnightUtc, tehranToday } from "@/lib/tehran-time";
import { visitFilterSql } from "@/lib/visit-filters";
import { attachVisitPathTitles } from "@/lib/visit-titles";
import { labelForPath } from "@/lib/visit-labels";

export const dynamic = "force-dynamic";

/** وضعیت رزروی که هنوز بررسی/تأیید نشده — مبنای شمارش «در انتظار بررسی» */
const PENDING_STATUS = "در حال بررسی";

/** برنامه‌های جدول «برنامه‌های در حال ثبت‌نام» — لغوشده، به‌زودی و پایان‌یافته حذف می‌شوند */
const REGISTERING_PROGRAM_STATUSES = ["در حال ثبت‌نام", "در حال اجرا", "تکمیل ظرفیت"];

const n = (v: unknown): number => (typeof v === "bigint" ? Number(v) : Number(v ?? 0));

/** GET /api/admin/stats — dashboard counts, site visits summary, latest bookings & messages.
 *
 * آمار عمومی برای ویرایشگر هم باز است؛ اما «آخرین ثبت‌نام‌ها»، «پیام‌های تماس»
 * و «آمار بازدید سایت» فقط برای مدیر برمی‌گردند. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const isAdmin = (await getSessionRole(req)) === "admin";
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
    peaks,
    tracks,
    pendingBookings,
    pendingComments,
  ] = await Promise.all([
    db.program.count(),
    db.article.count(),
    db.report.count(),
    db.galleryImage.count(),
    db.booking.count(),
    db.member.count(),
    db.contactMessage.count(),
    db.comment.count(),
    db.peak.count(),
    db.track.count(),
    db.booking.count({ where: { status: PENDING_STATUS } }),
    db.comment.count({ where: { approved: false } }),
  ]);

  const [latestBookings, latestMessages] = await Promise.all([
    isAdmin ? db.booking.findMany({ orderBy: { createdAt: "desc" }, take: 5 }) : [],
    isAdmin ? db.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 5 }) : [],
  ]);

  let visits: {
    todayPageviews: number;
    todayVisitors: number;
    weekPageviews: number;
    weekVisitors: number;
    monthPageviews: number;
    monthVisitors: number;
    onlineNow: number;
    topPages: { path: string; label: string; views: number; visitors: number }[];
  } | null = null;

  if (isAdmin) {
    try {
      const today = tehranToday();
      const todayStartMs = tehranMidnightUtc(today).getTime();
      const tomorrowStartMs = tehranMidnightUtc(tehranDayShift(today, 1)).getTime();
      const weekStartMs = tehranMidnightUtc(tehranDayShift(today, -6)).getTime();
      const monthStartMs = tehranMidnightUtc(tehranDayShift(today, -29)).getTime();
      const onlineCutoffMs = Date.now() - 5 * 60_000;
      const where = visitFilterSql("exclude");

      const [[todayRow], [weekRow], [monthRow], [onlineRow], topRows] = await Promise.all([
        db.$queryRaw<{ c: bigint; v: bigint }[]>`
          SELECT COUNT(*) AS c, COUNT(DISTINCT visitorId) AS v
          FROM PageVisit
          WHERE createdAt >= ${todayStartMs} AND createdAt < ${tomorrowStartMs} ${Prisma.raw(where)}`,
        db.$queryRaw<{ c: bigint; v: bigint }[]>`
          SELECT COUNT(*) AS c, COUNT(DISTINCT visitorId) AS v
          FROM PageVisit
          WHERE createdAt >= ${weekStartMs} AND createdAt < ${tomorrowStartMs} ${Prisma.raw(where)}`,
        db.$queryRaw<{ c: bigint; v: bigint }[]>`
          SELECT COUNT(*) AS c, COUNT(DISTINCT visitorId) AS v
          FROM PageVisit
          WHERE createdAt >= ${monthStartMs} AND createdAt < ${tomorrowStartMs} ${Prisma.raw(where)}`,
        db.$queryRaw<{ c: bigint }[]>`
          SELECT COUNT(DISTINCT visitorId) AS c
          FROM PageVisit
          WHERE createdAt >= ${onlineCutoffMs} ${Prisma.raw(where)}`,
        db.$queryRaw<{ path: string; c: bigint; v: bigint }[]>`
          SELECT path, COUNT(*) AS c, COUNT(DISTINCT visitorId) AS v
          FROM PageVisit
          WHERE createdAt >= ${weekStartMs} AND createdAt < ${tomorrowStartMs} ${Prisma.raw(where)}
          GROUP BY path ORDER BY c DESC, v DESC LIMIT 5`,
      ]);

      const titles = await attachVisitPathTitles(topRows.map((r) => r.path));

      visits = {
        todayPageviews: n(todayRow?.c),
        todayVisitors: n(todayRow?.v),
        weekPageviews: n(weekRow?.c),
        weekVisitors: n(weekRow?.v),
        monthPageviews: n(monthRow?.c),
        monthVisitors: n(monthRow?.v),
        onlineNow: n(onlineRow?.c),
        topPages: topRows.map((r) => ({
          path: r.path,
          label: labelForPath(r.path, titles),
          views: n(r.c),
          visitors: n(r.v),
        })),
      };
    } catch {
      visits = null;
    }
  }

  const programRows = await db.program.findMany({
    select: {
      slug: true,
      title: true,
      status: true,
      startISO: true,
      endISO: true,
      durationDays: true,
      capacity: true,
      booked: true,
      published: true,
    },
  });
  const titleOf = new Map(programRows.map((p) => [p.slug, p.title]));

  const registeringPrograms = programRows
    .filter((p) => p.published)
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      startISO: p.startISO,
      capacity: p.capacity,
      booked: p.booked,
      status: effectiveStatus(p),
    }))
    .filter((p) => REGISTERING_PROGRAM_STATUSES.includes(p.status))
    .sort((a, b) => a.startISO.localeCompare(b.startISO));

  return NextResponse.json({
    ok: true,
    counts: { programs, articles, reports, gallery, bookings, members, messages, comments, peaks, tracks },
    pendingBookings,
    pendingComments,
    visits,
    latestBookings: latestBookings.map((b) => ({ ...b, programTitle: titleOf.get(b.programSlug) ?? b.programSlug })),
    latestMessages,
    registeringPrograms,
  });
}
