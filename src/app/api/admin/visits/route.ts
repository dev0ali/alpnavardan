import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { guardAdmin, auditActor } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import {
  VISIT_BOT_NAME_KEYS,
  VISIT_BOT_NAME_LABELS,
  VISIT_BROWSER_KEYS,
  VISIT_BROWSER_LABELS,
  VISIT_DEVICE_KEYS,
  VISIT_DEVICE_LABELS,
  type VisitBrowserKey,
  type VisitDeviceKey,
  parseVisitReferrer,
} from "@/lib/visit-agent";
import { tehranDayOf, tehranDayShift } from "@/lib/tehran-time";
import { parseVisitFilterOptions, parseVisitRange, ownReferrerDomains, visitFilterSql, visitBaseFilterSql } from "@/lib/visit-filters";
import { num, labelForPath, labelForReferrer, safeDecodePath } from "@/lib/visit-labels";
import { attachVisitPathTitles } from "@/lib/visit-titles";
import { aggregateVisitors } from "@/lib/visit-aggregates";
import { largestRemainderPercents, largestRemainderPercentsDec, faIsoShort } from "@/lib/fa";

/**
 * GET /api/admin/visits — گزارش تجمیعی بازدید سایت (نسخهٔ ۵).
 *
 * پارامترها:
 *  - from & to : بازهٔ دلخواه به «روز تقویمی تهران» (yyyy-mm-dd)؛ حداکثر ۳۶۶ روز
 *  - days      : بازهٔ سریع ۱|۷|۳۰|۹۰ (وقتی from/to نباشد؛ پیش‌فرض ۳۰)
 *  - bots      : exclude (پیش‌فرض) | include | only — تفکیک ترافیک ربات‌ها
 *  - format    : json (پیش‌فرض) | csv — خروجی چندبخشی با BOM
 *
 * طراحی (نسخهٔ ۵ — بازسازی ۲۰۲۶-۱۱-۰۵):
 *  - همهٔ تجمیع‌ها در SQL (COUNT/COUNT DISTINCT/GROUP BY/window) — هیچ ردیف
 *    خامی به حافظه منتقل نمی‌شود.
 *  - فیلتر مشترک از src/lib/visit-filters.ts — همهٔ شاخص‌ها (کارت‌ها، نمودار،
 *    صفحات، منابع، دستگاه/مرورگر، CSV) از همان شرط‌ها استفاده می‌کنند.
 *  - مدیران همیشه و در همهٔ بخش‌ها کنار گذاشته می‌شوند (پارامتر excludeAdmins
 *    حذف شد) — تشخیص از نقش فعلی کاربر در جدول Member با زیرکوئری.
 *  - نشست‌ها در دستگاه/مرورگر با «اولین ردیف نشست» شمرده می‌شوند — جمع گروه‌ها
 *    دقیقاً برابر کارت نشست‌هاست.
 *  - درصدها با روش بزرگ‌ترین باقی‌مانده گرد می‌شوند تا جمع توزیع‌ها ۱۰۰ بماند؛
 *    مبنای عدد و درصد هر شاخص یکی است.
 *  - منابع ورود: ناوبری داخلی و دادهٔ مهاجرت‌یافتهٔ قدیمی هم از لیست و هم از
 *    مخرج درصدها خارج‌اند (بدون هیچ یادداشتی در UI)؛ دامنه‌های خودی هنگام
 *    خواندن هم «internal» می‌شوند. ردیف‌های قدیمی در بقیهٔ شاخص‌ها می‌مانند.
 *  - نقشهٔ حرارتی روز هفته × ساعت حذف شد (به همراه فیلد heat) — سری ساعتی
 *    فقط برای بسته‌بندی روزانهٔ تهران نگه داشته شده است.
 *  - IP اعضا فقط از APIهای زیر guardAdmin و با ثبت AuditLog (سیاست نسخهٔ ۴).
 *  - تاریخ‌های خروجی CSV شمسی‌اند (faIsoShort)؛ پارامترهای API میلادی می‌مانند.
 */

export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const sp = req.nextUrl.searchParams;
  const filters = parseVisitFilterOptions(sp);
  const range = parseVisitRange(sp);
  const { from, to, days, startMs, endMs, prevStartMs, prevEndMs } = range;
  const where = visitFilterSql(filters);
  const baseWhere = visitBaseFilterSql();

  /* ─── کوئری‌های تجمیعی (همه در SQL) ─── */

  // ۱) جمع کل بازه — نشست و بازدید صفحه در یک کوئری
  const [totalsRow] = await db.$queryRaw<{ pageviews: bigint; sessions: bigint }[]>`
    SELECT COUNT(*) AS pageviews,
           COUNT(DISTINCT sessionId) AS sessions
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}`;
  // ۱-ب) تفکیک عضو/مهمان — بازدیدکننده‌ای که «هیچ ردیف عضوی» ندارد مهمان است
  //        (جمع دو گروه دقیقاً برابر بازدیدکنندهٔ یکتاست)
  const [mixRow] = await db.$queryRaw<{ visitors: number; memberVisitors: number }[]>`
    SELECT COUNT(*) AS visitors,
           SUM(CASE WHEN hasMember > 0 THEN 1 ELSE 0 END) AS memberVisitors
    FROM (
      SELECT visitorId, SUM(CASE WHEN userId <> '' THEN 1 ELSE 0 END) AS hasMember
      FROM PageVisit
      WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
      GROUP BY visitorId
    )`;

  // ۲) ربات‌ها — مستقل از فیلتر ربات (واحد: درخواست)؛ مدیران هم کنار
  const [botsRow] = await db.$queryRaw<{ c: bigint }[]>`
    SELECT COUNT(*) AS c FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} AND isBot = 1 ${Prisma.raw(baseWhere)}`;

  // ۳) بازهٔ قبلی هم‌طول — برای مقایسهٔ KPIها
  const [prevRow] = await db.$queryRaw<{ pageviews: bigint; visitors: bigint; sessions: bigint }[]>`
    SELECT COUNT(*) AS pageviews,
           COUNT(DISTINCT visitorId) AS visitors,
           COUNT(DISTINCT sessionId) AS sessions
    FROM PageVisit
    WHERE createdAt >= ${prevStartMs} AND createdAt < ${prevEndMs} ${Prisma.raw(where)}`;

  // ۴) سری ساعتی UTC — بازدید صفحه در هر ساعت (تاش به روز تهران در JS)
  const hourly = await db.$queryRaw<{ h: string; c: bigint }[]>`
    SELECT strftime('%Y-%m-%dT%H', createdAt / 1000, 'unixepoch') AS h, COUNT(*) AS c
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    GROUP BY h`;

  // ۵) جفت‌های (ساعت × بازدیدکننده × نشست) — مبنای یکتایی روزانه
  const hourPairs = await db.$queryRaw<{ h: string; vid: string; sid: string }[]>`
    SELECT strftime('%Y-%m-%dT%H', createdAt / 1000, 'unixepoch') AS h,
           visitorId AS vid, sessionId AS sid
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    GROUP BY h, visitorId, sessionId`;

  // ۶) صفحات پربازدید — ظرفیت ۴۸ برای صفحه‌بندی ۸تایی
  const topPages = await db.$queryRaw<{ path: string; c: bigint; v: bigint }[]>`
    SELECT path, COUNT(*) AS c, COUNT(DISTINCT visitorId) AS v
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    GROUP BY path ORDER BY c DESC, v DESC LIMIT 48`;

  // ۷) دستگاه/مرورگر — هر نشست فقط یک‌بار با دستگاه/مرورگر «اولین ردیفش»
  //    شمرده می‌شود؛ جمع گروه‌ها = کارت نشست‌ها
  const deviceRows = await db.$queryRaw<{ device: string; s: bigint; v: bigint }[]>`
    SELECT device, COUNT(*) AS s, COUNT(DISTINCT visitorId) AS v FROM (
      SELECT sessionId, device, visitorId,
             ROW_NUMBER() OVER (PARTITION BY sessionId ORDER BY createdAt ASC, id ASC) AS rn
      FROM PageVisit
      WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    ) WHERE rn = 1
    GROUP BY device`;
  const deviceRequests = await db.$queryRaw<{ device: string; c: bigint }[]>`
    SELECT device, COUNT(*) AS c FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    GROUP BY device`;
  const browserRows = await db.$queryRaw<{ browser: string; s: bigint; v: bigint }[]>`
    SELECT browser, COUNT(*) AS s, COUNT(DISTINCT visitorId) AS v FROM (
      SELECT sessionId, browser, visitorId,
             ROW_NUMBER() OVER (PARTITION BY sessionId ORDER BY createdAt ASC, id ASC) AS rn
      FROM PageVisit
      WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    ) WHERE rn = 1
    GROUP BY browser`;
  const browserRequests = await db.$queryRaw<{ browser: string; c: bigint }[]>`
    SELECT browser, COUNT(*) AS c FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
    GROUP BY browser`;

  // ۸) منابع ورود — ناوبری داخلی و دادهٔ مهاجرت‌یافتهٔ قدیمی از توزیع خارج‌اند
  //    (هم از لیست، هم از مخرج درصد — بدون یادداشت)
  const referrerRows = await db.$queryRaw<{ referrer: string; c: bigint; v: bigint }[]>`
    SELECT referrer, COUNT(*) AS c, COUNT(DISTINCT visitorId) AS v
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} ${Prisma.raw(where)}
      AND referrer <> 'internal' AND referrer <> 'legacy'
    GROUP BY referrer ORDER BY v DESC, c DESC LIMIT 32`;

  // ۹) تفکیک ترافیک ربات‌ها بر اساس نام — همیشه مستقل از فیلتر؛
  //    botName قدیمی (legacy) در «ربات / خودکار» ادغام می‌شود
  const botNameRows = await db.$queryRaw<{ botName: string; c: bigint }[]>`
    SELECT botName, COUNT(*) AS c
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs} AND isBot = 1 ${Prisma.raw(baseWhere)}
    GROUP BY botName ORDER BY c DESC`;

  /* ─── تاش ساعتی → روزانه تهران (DST-safe با Intl) ─── */
  interface DayCell {
    pageviews: number;
    visitors: Set<string>;
    sessions: Set<string>;
  }
  const perDayMap = new Map<string, DayCell>();
  for (let d = from; ; d = tehranDayShift(d, 1)) {
    perDayMap.set(d, { pageviews: 0, visitors: new Set(), sessions: new Set() });
    if (d === to) break;
  }
  for (const h of hourly) {
    const day = tehranDayOf(new Date(`${h.h}:00:00Z`));
    const cell = perDayMap.get(day);
    if (cell) cell.pageviews += num(h.c);
  }
  for (const p of hourPairs) {
    const day = tehranDayOf(new Date(`${p.h}:00:00Z`));
    const cell = perDayMap.get(day);
    if (cell) {
      cell.visitors.add(p.vid);
      cell.sessions.add(p.sid);
    }
  }
  const perDay = [...perDayMap.entries()].map(([date, cell]) => ({
    date,
    pageviews: cell.pageviews,
    visitors: cell.visitors.size,
    sessions: cell.sessions.size,
  }));

  /* ─── مشتقات و درصدها ─── */
  const totals = {
    pageviews: num(totalsRow?.pageviews),
    visitors: num(mixRow?.visitors),
    sessions: num(totalsRow?.sessions),
    memberVisitors: num(mixRow?.memberVisitors),
    guestVisitors: Math.max(0, num(mixRow?.visitors) - num(mixRow?.memberVisitors)),
    bots: num(botsRow?.c),
    pagesPerSession:
      num(totalsRow?.sessions) > 0 ? Math.round((num(totalsRow?.pageviews) / num(totalsRow?.sessions)) * 10) / 10 : 0,
  };
  const prev = {
    pageviews: num(prevRow?.pageviews),
    visitors: num(prevRow?.visitors),
    sessions: num(prevRow?.sessions),
    bots: -1, // بازهٔ قبلیِ ربات‌ها معنا ندارد — در UI نشان داده نمی‌شود
  };

  // ترکیب عضو/مهمان — جمع دقیقاً ۱۰۰
  const [memberPct, guestPct] = largestRemainderPercents([totals.memberVisitors, totals.guestVisitors]);

  // عنوان‌های فارسی مسیرهای نمایش‌داده‌شده (batch — بدون N+1)
  const titles = await attachVisitPathTitles(topPages.map((p) => p.path));

  // درصد صفحات — یک رقم اعشار با «بزرگ‌ترین باقی‌مانده» تا جمع دقیقاً ۱۰۰ بماند
  const pagePercents = largestRemainderPercentsDec(topPages.map((p) => num(p.c)));
  const topPagesOut = topPages.map((p, i) => ({
    path: p.path,
    label: labelForPath(p.path, titles),
    count: num(p.v), // یکتا (اطلاعات ثانویه)
    requests: num(p.c), // عدد اصلی — هم‌مبنای درصد
    percent: pagePercents[i],
  }));

  // دستگاه/مرورگر — درصد نشست‌محور با جمع ۱۰۰
  const devicePercents = largestRemainderPercents(VISIT_DEVICE_KEYS.map((k) => num(deviceRows.find((d) => d.device === k)?.s)));
  const devicesOut = VISIT_DEVICE_KEYS.map((k, i) => ({
    key: k,
    label: VISIT_DEVICE_LABELS[k as VisitDeviceKey],
    unique: num(deviceRows.find((d) => d.device === k)?.v),
    sessions: num(deviceRows.find((d) => d.device === k)?.s),
    count: num(deviceRequests.find((d) => d.device === k)?.c),
    percent: devicePercents[i],
  }));
  const browserPercents = largestRemainderPercents(
    VISIT_BROWSER_KEYS.map((k) => num(browserRows.find((b) => b.browser === k)?.s))
  );
  const browsersOut = VISIT_BROWSER_KEYS.map((k, i) => ({
    key: k,
    label: VISIT_BROWSER_LABELS[k as VisitBrowserKey],
    count: num(browserRequests.find((b) => b.browser === k)?.c),
    unique: num(browserRows.find((b) => b.browser === k)?.v),
    sessions: num(browserRows.find((b) => b.browser === k)?.s),
    percent: browserPercents[i],
  })).filter((b) => b.count > 0);

  // منابع ورود — بازطبقه‌بندی دامنه‌های خودی هنگام خواندن؛ «internal» از
  // توزیع حذف می‌شود (مقادیر ذخیره‌شده از قبل نرمال‌اند — www حذف شده)
  const ownDomains = ownReferrerDomains();
  const referrerList = referrerRows
    .map((r) => ({ ...r, key: parseVisitReferrer(r.referrer, "", ownDomains) }))
    .filter((r) => r.key !== "internal" && r.key !== "legacy")
    .map((r) => ({ key: r.key, requests: num(r.c), count: num(r.v) }))
    .sort((a, b) => b.requests - a.requests)
    .slice(0, 32);
  const referrerPercents = largestRemainderPercents(referrerList.map((r) => r.requests));
  const referrersOut = referrerList.map((r, i) => ({
    key: r.key,
    label: labelForReferrer(r.key),
    count: r.count,
    requests: r.requests,
    percent: referrerPercents[i],
  }));

  const botBreakdown = botNameRows
    .map((r) => {
      const key = VISIT_BOT_NAME_KEYS.includes(r.botName as never) ? (r.botName as keyof typeof VISIT_BOT_NAME_LABELS) : "other";
      return { key, label: VISIT_BOT_NAME_LABELS[key], count: num(r.c) };
    })
    .reduce<{ key: string; label: string; count: number }[]>((acc, item) => {
      const found = acc.find((a) => a.key === item.key);
      if (found) found.count += item.count;
      else acc.push(item);
      return acc;
    }, [])
    .sort((a, b) => b.count - a.count);

  const payload = {
    ok: true as const,
    from,
    to,
    days,
    bots: filters.bots,
    totals,
    prev,
    memberMix: { members: totals.memberVisitors, guests: totals.guestVisitors, memberPercent: memberPct, guestPercent: guestPct },
    perDay,
    topPages: topPagesOut,
    devices: devicesOut,
    browsers: browsersOut,
    referrers: referrersOut,
    botBreakdown,
  };

  /* ─── خروجی CSV — چندبخشی با BOM برای اکسل فارسی ─── */
  if (sp.get("format") === "csv") {
    // بخش بازدیدکنندگان — ۵۰ نفر اول با همان تجمیع جدول (بدون IP مهمان)
    const visitors = await aggregateVisitors(startMs, endMs, filters, {
      tab: "all",
      q: "",
      sort: "total",
      page: 1,
      pageSize: 50,
    });

    // CSV شامل IP اعضاست → ثبت AuditLog (چه کسی، کی، چند کاربر)
    const memberWithIp = visitors.rows.filter((r) => !r.isGuest && !r.isBot && r.lastIp);
    if (memberWithIp.length) {
      const actor = await auditActor(req);
      await logAudit(actor, "export", "IP اعضا", "", `خروجی CSV گزارش بازدید — IPهای ${memberWithIp.length} عضو (${from} تا ${to})`);
    }

    /** CSV-safe: کوتیشن/کاما + پیشوند ' برای مقدارهای متنیِ آغازشونده با = + - @ (Formula Injection). */
    const esc = (v: string | number) => {
      let s = String(v ?? "");
      if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines: string[] = [];
    const row = (...cells: (string | number)[]) => lines.push(cells.map(esc).join(","));

    lines.push("\uFEFFگزارش بازدید سایت — آلپ نوردان تهران");
    row("بازهٔ گزارش", `${faIsoShort(from)} تا ${faIsoShort(to)}`, "تعداد روز", days);
    row("فیلتر ربات", filters.bots === "exclude" ? "بدون ربات‌ها" : filters.bots === "include" ? "شامل ربات‌ها" : "فقط ربات‌ها");
    row("مدیران", "بازدید مدیران در همهٔ بخش‌ها کنار گذاشته شده است");
    lines.push("");
    row("بازدید صفحه", totals.pageviews, "بازدیدکنندهٔ یکتا", totals.visitors);
    row("نشست", totals.sessions, "ترافیک ربات‌ها (درخواست)", totals.bots);
    row("عضو یکتا", totals.memberVisitors, "مهمان یکتا", totals.guestVisitors);
    row("صفحه در هر نشست", totals.pagesPerSession, "", "");
    row("بازهٔ قبلی", `بازدید ${prev.pageviews} · یکتا ${prev.visitors} · نشست ${prev.sessions}`);
    lines.push("");

    lines.push("روند روزانه");
    row("تاریخ (شمسی)", "بازدید صفحه", "بازدیدکنندهٔ یکتا", "نشست");
    for (const d of perDay) row(faIsoShort(d.date), d.pageviews, d.visitors, d.sessions);
    row(`جمع (${faIsoShort(from)} تا ${faIsoShort(to)})`, totals.pageviews, totals.visitors, totals.sessions);
    lines.push("");

    lines.push("صفحات پربازدید");
    row("صفحه", "مسیر", "بازدید", "یکتا", "درصد");
    // مسیرها decode می‌شوند تا اسلاگ فارسی (مثل peaks/دماوند) خوانا باشد
    for (const p of topPagesOut) row(p.label, `/${safeDecodePath(p.path)}`, p.requests, p.count, `${p.percent}%`);
    lines.push("");

    lines.push("منابع ورود");
    row("منبع", "بازدید", "درصد");
    for (const r of referrersOut) row(r.label, r.requests, `${r.percent}%`);
    lines.push("");

    lines.push("دستگاه‌ها (نشست‌محور)");
    row("دستگاه", "نشست", "بازدید", "یکتا", "درصد");
    for (const d of devicesOut) row(d.label, d.sessions, d.count, d.unique, `${d.percent}%`);
    lines.push("");

    lines.push("مرورگرها (نشست‌محور)");
    row("مرورگر", "نشست", "بازدید", "یکتا", "درصد");
    for (const b of browsersOut) row(b.label, b.sessions, b.count, b.unique, `${b.percent}%`);
    lines.push("");

    lines.push("ترافیک ربات‌ها");
    row("ربات", "درخواست");
    for (const b of botBreakdown) row(b.label, b.count);
    lines.push("");

    lines.push("بازدیدکنندگان (۵۰ نفر اول)");
    row("نوع", "نام", "بازدید", "نشست", "اولین بازدید (شمسی)", "آخرین بازدید (شمسی)", "منبع غالب", "IP (فقط اعضا)");
    for (const v of visitors.rows) {
      row(
        v.isBot ? "ربات" : v.isGuest ? "مهمان" : "عضو",
        v.isGuest ? v.name : v.actor,
        v.total,
        v.sessions,
        faIsoShort(v.firstSeen.slice(0, 10)),
        faIsoShort(v.lastSeen.slice(0, 10)),
        v.referrerLabel,
        v.isGuest || v.isBot ? "—" : v.lastIp || "—"
      );
    }

    return new NextResponse(lines.join("\r\n") + "\r\n", {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="visit-report-${from}_${to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(payload);
}
