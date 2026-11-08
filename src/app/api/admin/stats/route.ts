import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, getSessionRole } from "@/lib/admin-helpers";
import { sweepExpiredPrograms } from "@/lib/sweep";
import { effectiveStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

/** وضعیت رزروی که هنوز بررسی/تأیید نشده — مبنای شمارش «در انتظار بررسی» */
const PENDING_STATUS = "در حال بررسی";

/** برنامه‌های جدول «برنامه‌های در حال ثبت‌نام» — لغوشده، به‌زودی و پایان‌یافته حذف می‌شوند */
const REGISTERING_PROGRAM_STATUSES = ["در حال ثبت‌نام", "در حال اجرا", "تکمیل ظرفیت"];

/** GET /api/admin/stats — dashboard counts + latest bookings & messages.
 *
 * آمار برای ویرایشگر هم باز است (شمارنده‌ها)؛ اما «آخرین ثبت‌نام‌ها» و «آخرین
 * پیام‌های تماس» دادهٔ کاربران‌اند و فقط برای مدیر برمی‌گردند (پچ ۲۰۲۶-۱۱-۰۸). */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const isAdmin = (await getSessionRole(req)) === "admin";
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
    pendingBookings,
  ] = await Promise.all([
    db.program.count(),
    db.article.count(),
    db.report.count(),
    db.galleryImage.count(),
    db.booking.count(),
    db.member.count(),
    db.contactMessage.count(),
    db.comment.count(),
    // همهٔ رزروهای «در حال بررسی» — نه فقط دیده‌نشده‌ها (نشان سایدبار بعد از باز
    // کردن بخش ثبت‌نام‌ها صفر می‌شود، ولی خودِ رزروها همچنان در انتظار بررسی‌اند)
    db.booking.count({ where: { status: PENDING_STATUS } }),
  ]);

  const [latestBookings, latestMessages] = await Promise.all([
    isAdmin ? db.booking.findMany({ orderBy: { createdAt: "desc" }, take: 5 }) : [],
    isAdmin ? db.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 5 }) : [],
  ]);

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
    .map((p) => ({ slug: p.slug, title: p.title, startISO: p.startISO, capacity: p.capacity, booked: p.booked, status: effectiveStatus(p) }))
    .filter((p) => REGISTERING_PROGRAM_STATUSES.includes(p.status))
    .sort((a, b) => a.startISO.localeCompare(b.startISO));

  return NextResponse.json({
    ok: true,
    counts: { programs, articles, reports, gallery, bookings, members, messages, comments },
    pendingBookings,
    latestBookings: latestBookings.map((b) => ({ ...b, programTitle: titleOf.get(b.programSlug) ?? b.programSlug })),
    latestMessages,
    registeringPrograms,
  });
}
