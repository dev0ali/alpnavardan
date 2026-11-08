import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { guardAdmin } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { num, guestLabel, labelForPath, labelForReferrer } from "@/lib/visit-labels";
import { attachVisitPathTitles } from "@/lib/visit-titles";
import { parseVisitReferrer, VISIT_BROWSER_LABELS, VISIT_DEVICE_LABELS, type VisitBrowserKey, type VisitDeviceKey } from "@/lib/visit-agent";
import { ownReferrerDomains } from "@/lib/visit-filters";

/**
 * GET /api/admin/visits/visitors/[id] — پنل جزئیات یک بازدیدکننده (نسخهٔ ۵).
 *
 * id = visitorId (کلید جدول بازدیدکنندگان). محتوا:
 *  - خلاصه: بازدید، نشست، روزهای فعال (روز تقویمی تهران)، اولین/آخرین بازدید
 *  - دستگاه/مرورگرها با تعداد بازدید هر ترکیب (برچسب فارسی)
 *  - صفحات دیده‌شده (سقف ۱۰۰ — «نمایش بیشتر» در UI)
 *  - منبع ورود غالب (بدون ناوبری داخلی/قدیمی؛ نبود = null)
 *  - خط زمانی صفحات (صفحه‌بندی ۸تایی، نزولی)
 *  - برای اعضا: فهرست کامل IPها از MemberIpLog با اولین/آخرین استفاده
 *
 * سیاست IP: فهرست IP فقط برای اعضا برمی‌گردد — نمایشش دیگر AuditLog
 * نمی‌شود (خواستهٔ صاحب سایت). شناسهٔ کامل visitorId در UI نمایش داده
 * نمی‌شود (فقط کلید این endpoint است).
 */

/** روز تقویمی تهران — آفست ثابت +۰۳:۳۰ (ایران از ۱۴۰۱ DST ندارد). */
const TEHRAN_OFFSET_S = 3.5 * 3600;

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const { id } = await ctx.params;
  const visitorId = decodeURIComponent(id ?? "").slice(0, 64);
  if (!visitorId) return NextResponse.json({ ok: false, error: "شناسه نامعتبر" }, { status: 400 });

  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(8, Math.max(1, Number(sp.get("pageSize")) || 8));
  const offset = (page - 1) * pageSize;

  // مسیرهای پنل/صفحات کاربر هرگز در جزئیات هم نمایش داده نمی‌شوند
  const BASE = `
    AND path <> 'admin' AND path NOT LIKE 'admin/%'
    AND path <> 'cgpanel' AND path NOT LIKE 'cgpanel/%'
    AND path NOT LIKE '%#/cgpanel%'
    AND path <> 'notifications' AND path NOT LIKE 'notifications/%'
    AND path <> 'profile' AND path NOT LIKE 'profile/%'
    AND path <> 'favorites' AND path NOT LIKE 'favorites/%'`;

  const [head] = await db.$queryRaw<
    { actor: string; userId: string; isBot: number; total: bigint; sessions: bigint; firstSeen: number | bigint; lastSeen: number | bigint; activeDays: number }[]
  >`
    SELECT MAX(actor) AS actor, MAX(userId) AS userId, MAX(isBot) AS isBot,
           COUNT(*) AS total, COUNT(DISTINCT sessionId) AS sessions,
           MIN(createdAt) AS firstSeen, MAX(createdAt) AS lastSeen,
           COUNT(DISTINCT date(createdAt / 1000 + ${TEHRAN_OFFSET_S}, 'unixepoch')) AS activeDays
    FROM PageVisit
    WHERE visitorId = ${visitorId} ${Prisma.raw(BASE)}`;
  if (!head || num(head.total) === 0) {
    return NextResponse.json({ ok: false, error: "بازدیدکننده یافت نشد" }, { status: 404 });
  }

  // خط زمانی صفحات — صفحه‌بندی‌شده (رویدادها نزولی)
  const timelineRows = await db.$queryRaw<
    { id: string; path: string; createdAt: number | bigint; device: string; browser: string; referrer: string }[]
  >`
    SELECT id, path, createdAt, device, browser, referrer FROM PageVisit
    WHERE visitorId = ${visitorId} ${Prisma.raw(BASE)}
    ORDER BY createdAt DESC, id DESC
    LIMIT ${pageSize} OFFSET ${offset}`;
  const [{ c: timelineTotal }] = await db.$queryRaw<{ c: bigint }[]>`
    SELECT COUNT(*) AS c FROM PageVisit WHERE visitorId = ${visitorId} ${Prisma.raw(BASE)}`;

  // دستگاه/مرورگر (ترکیب) + صفحات دیده‌شده + منبع ورود غالب
  const [comboRows, pageRows, refRows] = await Promise.all([
    db.$queryRaw<{ device: string; browser: string; c: bigint }[]>`
      SELECT device, browser, COUNT(*) AS c FROM PageVisit
      WHERE visitorId = ${visitorId} ${Prisma.raw(BASE)}
      GROUP BY device, browser ORDER BY c DESC`,
    db.$queryRaw<{ path: string; c: bigint }[]>`
      SELECT path, COUNT(*) AS c FROM PageVisit WHERE visitorId = ${visitorId} ${Prisma.raw(BASE)}
      GROUP BY path ORDER BY c DESC LIMIT 100`,
    db.$queryRaw<{ referrer: string }[]>`
      SELECT referrer FROM (
        SELECT referrer, ROW_NUMBER() OVER (PARTITION BY visitorId ORDER BY COUNT(*) DESC) AS rn
        FROM PageVisit
        WHERE visitorId = ${visitorId} ${Prisma.raw(BASE)}
          AND referrer <> 'internal' AND referrer <> 'legacy'
        GROUP BY referrer
      ) WHERE rn = 1`,
  ]);

  const titles = await attachVisitPathTitles([
    ...timelineRows.map((t) => t.path),
    ...pageRows.map((p) => p.path),
  ]);

  // MAX(isBot) از Prisma ممکن است BigInt بیاید → num() برای مقایسهٔ مطمئن
  const isBot = num(head.isBot) === 1;
  const isGuest = !isBot && !head.userId;
  const ownDomains = ownReferrerDomains();
  // منبع ورود خط زمانی — فقط دامنهٔ خارجی معتبر؛ direct/internal/legacy → null
  const tlReferrer = (raw: string): string | null => {
    const key = parseVisitReferrer(raw, "", ownDomains);
    return key === "direct" || key === "internal" || key === "legacy" ? null : key;
  };
  const rawRef = refRows[0]?.referrer ?? null;
  const refKey = rawRef === null ? null : parseVisitReferrer(rawRef, "", ownDomains);
  const referrer = refKey === null || refKey === "internal" || refKey === "legacy" ? null : refKey;

  // فهرست IP فقط برای اعضا — بدون ثبت AuditLog (خواستهٔ صاحب سایت)
  let ipRows: { ip: string; device: string; browser: string; firstSeenAt: number | bigint; lastSeenAt: number | bigint; hits: bigint }[] = [];
  if (!isGuest && !isBot && head.userId) {
    ipRows = await db.$queryRaw<
      { ip: string; device: string; browser: string; firstSeenAt: number | bigint; lastSeenAt: number | bigint; hits: bigint }[]
    >`
      SELECT ip, device, browser, firstSeenAt, lastSeenAt, hits FROM MemberIpLog
      WHERE userId = ${head.userId}
      ORDER BY lastSeenAt DESC
      LIMIT 50`;
  }

  return NextResponse.json({
    ok: true,
    id: visitorId,
    name: isGuest ? guestLabel(visitorId) : head.actor,
    actor: head.actor,
    userId: head.userId,
    isBot,
    isGuest,
    total: num(head.total),
    sessions: num(head.sessions),
    activeDays: num(head.activeDays),
    firstSeen: new Date(num(head.firstSeen)).toISOString(),
    lastSeen: new Date(num(head.lastSeen)).toISOString(),
    referrer,
    referrerLabel: referrer ? labelForReferrer(referrer) : "—",
    timeline: {
      page,
      pageSize,
      total: num(timelineTotal),
      pageCount: Math.max(1, Math.ceil(num(timelineTotal) / pageSize)),
      items: timelineRows.map((t) => ({
        path: t.path,
        label: labelForPath(t.path, titles),
        at: new Date(num(t.createdAt)).toISOString(),
        device: VISIT_DEVICE_LABELS[t.device as VisitDeviceKey] ?? t.device,
        browser: VISIT_BROWSER_LABELS[t.browser as VisitBrowserKey] ?? t.browser,
        referrer: tlReferrer(t.referrer),
      })),
    },
    devices: comboRows.map((d) => ({
      key: `${d.device}/${d.browser}`,
      device: VISIT_DEVICE_LABELS[d.device as VisitDeviceKey] ?? d.device,
      browser: VISIT_BROWSER_LABELS[d.browser as VisitBrowserKey] ?? d.browser,
      count: num(d.c),
    })),
    topPages: pageRows.map((p) => ({
      path: p.path,
      label: labelForPath(p.path, titles),
      count: num(p.c),
    })),
    ips: ipRows.map((r) => ({
      ip: r.ip,
      device: VISIT_DEVICE_LABELS[r.device as VisitDeviceKey] ?? r.device,
      browser: VISIT_BROWSER_LABELS[r.browser as VisitBrowserKey] ?? r.browser,
      firstSeenAt: new Date(num(r.firstSeenAt)).toISOString(),
      lastSeenAt: new Date(num(r.lastSeenAt)).toISOString(),
      hits: num(r.hits),
    })),
  });
}
