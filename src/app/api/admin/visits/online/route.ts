import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { guardAdmin } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { num, guestLabel } from "@/lib/visit-labels";
import { labelForPath } from "@/lib/visit-labels";
import { attachVisitPathTitles } from "@/lib/visit-titles";
import { visitBaseFilterSql } from "@/lib/visit-filters";

/**
 * GET /api/admin/visits/online — بازدیدکنندگان فعال در ۳۰ دقیقهٔ اخیر.
 *
 * برای KPI «آنلاین» و ستون «فعال اکنون» جدول بازدیدکنندگان:
 *  - بدون ربات و بدون بازدید مدیران (سیاست ثابت — این شاخص «کاربر واقعی
 *    روی سایت» را نشان می‌دهد)
 *  - آخرین صفحهٔ هر بازدیدکنندهٔ فعال + زمان آخرین فعالیت
 *  - تجمیع در SQL: آخرین ردیف هر visitorId با window function
 *
 * هیچ IP‌ای در پاسخ نیست (سیاست نسخهٔ ۴) → AuditLog لازم ندارد.
 */
const ONLINE_MS = 30 * 60_000;

export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const since = Date.now() - ONLINE_MS;
  const base = visitBaseFilterSql();

  // آخرین ردیف هر بازدیدکنندهٔ فعال — window function در SQL
  // (تجمیع جدا از window: مقادیر همین ردیف آخر کافی‌اند — MAX لازم نیست)
  const rows = await db.$queryRaw<
    { visitorId: string; actor: string; userId: string; path: string; lastSeen: number | bigint; device: string }[]
  >`
    SELECT visitorId, actor, userId, path, lastSeen, device FROM (
      SELECT visitorId, actor, userId, path, createdAt AS lastSeen, device,
             ROW_NUMBER() OVER (PARTITION BY visitorId ORDER BY createdAt DESC) AS rn
      FROM PageVisit
      WHERE createdAt >= ${since} AND isBot = 0 ${Prisma.raw(base)}
    ) WHERE rn = 1
    ORDER BY lastSeen DESC
    LIMIT 12`;

  const [{ c: count }] = await db.$queryRaw<{ c: bigint }[]>`
    SELECT COUNT(DISTINCT visitorId) AS c FROM PageVisit
    WHERE createdAt >= ${since} AND isBot = 0 ${Prisma.raw(base)}`;

  const titles = await attachVisitPathTitles(rows.map((r) => r.path));

  return NextResponse.json({
    ok: true,
    count: num(count),
    items: rows.map((r) => ({
      id: r.visitorId,
      name: r.userId ? r.actor : guestLabel(r.visitorId),
      isGuest: !r.userId,
      lastSeen: new Date(num(r.lastSeen)).toISOString(),
      lastPath: r.path,
      lastLabel: labelForPath(r.path, titles),
      device: r.device,
    })),
  });
}
