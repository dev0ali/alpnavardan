import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { visitFilterSql, ownReferrerDomains, type VisitFilterOptions } from "@/lib/visit-filters";
import { num, guestLabel, labelForPath, labelForReferrer, type PathTitles } from "@/lib/visit-labels";
import { attachVisitPathTitles } from "@/lib/visit-titles";
import { parseVisitReferrer, VISIT_BROWSER_LABELS, VISIT_DEVICE_LABELS, type VisitBrowserKey, type VisitDeviceKey } from "@/lib/visit-agent";

/**
 * visit-aggregates — تجمیع‌های SQL مشترک گزارش بازدید (سمت سرور).
 *
 * همهٔ تجمیع‌ها در SQL انجام می‌شود (GROUP BY / COUNT DISTINCT / window) و
 * هیچ ردیف خامی وارد حافظه نمی‌شود؛ کوئری‌های ثانویه فقط برای «صفحهٔ
 * جاری» جدول بازدیدکنندگان (حداکثر ۸ بازدیدکننده) زده می‌شوند.
 *
 * این ماژول منبع واحد جدول «بازدیدکنندگان» است — هم API
 * /api/admin/visits/visitors و هم بخش بازدیدکنندگانِ خروجی CSV از همان
 * استفاده می‌کنند.
 *
 * ستون‌های جدول (بازسازی ۲۰۲۶-۱۱-۰۵):
 *  - دستگاه/مرورگر: فقط «پرتکرارترین ترکیب» هر بازدیدکننده — یک لیبل
 *    مثل «دسکتاپ · Chrome» (برچسب فارسی از VISIT_*_LABELS)
 *  - صفحات پربازدید: فقط پربازدیدترین صفحه (لیبل فارسی)
 *  - IP: فقط جدیدترین IP عضو (ارقام فارسی در UI با faTechDigits؛ dir=ltr)
 *  - منبع ورود: منبع غالب بدون ناوبری داخلی/قدیمی؛ نبود = null → «—»
 */

/** تب‌های جدول بازدیدکنندگان. */
export type VisitorTab = "all" | "members" | "guests" | "bots";
export const VISITOR_TABS: VisitorTab[] = ["all", "members", "guests", "bots"];

export type VisitorSort = "lastSeen" | "total" | "sessions";
export const VISITOR_SORTS: VisitorSort[] = ["lastSeen", "total", "sessions"];

export interface VisitorsQuery {
  tab: VisitorTab;
  q: string;
  sort: VisitorSort;
  page: number; // 1-based
  pageSize: number; // ≤ 50 (جدول ۸؛ CSV ۵۰)
}

export interface VisitorRow {
  /** visitorId — کلید باز کردن پنل جزئیات (در UI نمایش داده نمی‌شود) */
  id: string;
  /** نام نمایشی — نام عضو یا «مهمان ۷۳۴۲» (پایدار، مشتق از visitorId) */
  name: string;
  /** نام واقعی حساب برای اعضا (در جزئیات) */
  actor: string;
  userId: string;
  isBot: boolean;
  isGuest: boolean;
  total: number;
  sessions: number;
  firstSeen: string;
  lastSeen: string;
  /** فعال در ۳۰ دقیقهٔ اخیر */
  online: boolean;
  /** پرتکرارترین ترکیب دستگاه/مرورگر — مثل { deviceKey, browserKey, count } */
  topCombo: { device: string; browser: string; count: number } | null;
  /** پربازدیدترین صفحه — لیبل فارسی */
  topPage: { path: string; label: string; count: number } | null;
  /** منبع ورود غالب (بدون ناوبری داخلی/قدیمی) — null = بدون منبع («—») */
  referrer: string | null;
  referrerLabel: string;
  /** فقط برای اعضا — جدیدترین IP (رشتهٔ خام؛ UI با ارقام فارسی و dir=ltr نشان می‌دهد) */
  lastIp: string | null;
  /** فقط برای اعضا — تعداد کل IPهای ثبت‌شده (برای پنل جزئیات) */
  ipCount: number;
}

export interface VisitorsResult {
  rows: VisitorRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  counts: { all: number; members: number; guests: number; bots: number };
}

/** شرط تب — روی خروجی GROUP BY اعمال می‌شود (قابل ترکیب با فیلتر مشترک). */
function tabCondition(tab: VisitorTab, filters: VisitFilterOptions): string {
  switch (tab) {
    case "members":
      return "AND userId <> '' AND isBot = 0";
    case "guests":
      return "AND userId = '' AND isBot = 0";
    case "bots":
      // تب ربات‌ها مستقل از حالت فیلتر ربات — همیشه فقط ربات‌ها
      return "AND isBot = 1";
    case "all":
    default:
      return filters.bots === "only" ? "AND isBot = 1" : "";
  }
}

/** فیلتر مؤثر کوئری اصلی — تب ربات‌ها شرط isBot فیلتر عمومی را خنثی می‌کند. */
function effectiveFilters(tab: VisitorTab, filters: VisitFilterOptions): VisitFilterOptions {
  return tab === "bots" ? { bots: "include" as const } : filters;
}

/** شمارندهٔ هر تب — کوئری‌های کوچک COUNT روی زیرکوئری GROUP BY. */
async function tabCounts(
  startMs: number,
  endMs: number,
  filters: VisitFilterOptions
): Promise<{ all: number; members: number; guests: number; bots: number }> {
  const base = (extra: string, useFilters: VisitFilterOptions) =>
    db.$queryRaw<{ c: bigint }[]>`
      SELECT COUNT(*) AS c FROM (
        SELECT visitorId FROM PageVisit
        WHERE createdAt >= ${startMs} AND createdAt < ${endMs}
          ${Prisma.raw(visitFilterSql(useFilters))}
          ${Prisma.raw(extra)}
        GROUP BY visitorId
      )`;

  const [all, members, guests, bots] = await Promise.all([
    base(tabCondition("all", filters), filters),
    base(tabCondition("members", filters), { bots: "exclude" }),
    base(tabCondition("guests", filters), { bots: "exclude" }),
    // ربات‌ها مستقل از فیلتر ربات — همیشه همهٔ ربات‌های بازه (مدیران کنار)
    base("AND isBot = 1", { bots: "include" }),
  ]);
  return {
    all: num(all[0]?.c),
    members: num(members[0]?.c),
    guests: num(guests[0]?.c),
    bots: num(bots[0]?.c),
  };
}

/**
 * تجمیع جدول بازدیدکنندگان — صفحه‌بندی و مرتب‌سازی در SQL.
 * عنوان‌های فارسی مسیرهای «همین صفحه» با یک کوئری دسته‌ای داخل همین تابع
 * واکشی می‌شوند (بدون N+1) و شکستنشان هرگز کوئری را نمی‌اندازد.
 */
export async function aggregateVisitors(
  startMs: number,
  endMs: number,
  filters: VisitFilterOptions,
  query: VisitorsQuery
): Promise<VisitorsResult> {
  const pageSize = Math.max(1, Math.min(50, Math.round(query.pageSize)));
  const page = Math.max(1, Math.round(query.page));
  const offset = (page - 1) * pageSize;
  const eff = effectiveFilters(query.tab, filters);
  const tab = tabCondition(query.tab, filters);
  const sortCol = query.sort === "total" ? "total" : query.sort === "sessions" ? "sessions" : "lastSeen";
  const q = query.q.trim().slice(0, 60);
  // جستجوی نام — پارامتری و امن (INSTR به‌جای LIKE تا escape لازم نباشد)
  const having = q ? Prisma.sql`HAVING INSTR(MAX(actor), ${q}) > 0` : Prisma.empty;

  // کوئری اصلی — تجمیع در SQL با GROUP BY visitorId
  const rowsRaw = await db.$queryRaw<
    {
      visitorId: string; actor: string; userId: string; isBot: number;
      total: bigint; sessions: bigint; firstSeen: number | bigint; lastSeen: number | bigint;
    }[]
  >`
    SELECT visitorId, MAX(actor) AS actor, MAX(userId) AS userId, MAX(isBot) AS isBot,
           COUNT(*) AS total,
           COUNT(DISTINCT sessionId) AS sessions,
           MIN(createdAt) AS firstSeen,
           MAX(createdAt) AS lastSeen
    FROM PageVisit
    WHERE createdAt >= ${startMs} AND createdAt < ${endMs}
      ${Prisma.raw(visitFilterSql(eff))}
      ${Prisma.raw(tab)}
    GROUP BY visitorId
    ${having}
    ORDER BY ${Prisma.raw(sortCol)} DESC, visitorId ASC
    LIMIT ${pageSize} OFFSET ${offset}`;

  const [{ c: totalCount }] = await db.$queryRaw<{ c: bigint }[]>`
    SELECT COUNT(*) AS c FROM (
      SELECT visitorId FROM PageVisit
      WHERE createdAt >= ${startMs} AND createdAt < ${endMs}
        ${Prisma.raw(visitFilterSql(eff))}
        ${Prisma.raw(tab)}
      GROUP BY visitorId
      ${having}
    )`;

  const counts = await tabCounts(startMs, endMs, filters);
  const vids = rowsRaw.map((r) => r.visitorId);
  const now = Date.now();
  const ONLINE_MS = 30 * 60_000;
  // کوئری‌های ثانویه فقط برای بازدیدکنندگان همین صفحه (≤ ۵۰)
  const [comboRows, pageRows, refRows, ipCountRows, ipLastRows] = vids.length
    ? await Promise.all([
        // پرتکرارترین ترکیب دستگاه/مرورگر هر بازدیدکننده — window در SQL
        db.$queryRaw<{ visitorId: string; device: string; browser: string; c: bigint }[]>`
          SELECT visitorId, device, browser, c FROM (
            SELECT visitorId, device, browser, COUNT(*) AS c,
                   ROW_NUMBER() OVER (PARTITION BY visitorId ORDER BY COUNT(*) DESC, device ASC, browser ASC) AS rn
            FROM PageVisit
            WHERE visitorId IN (${Prisma.join(vids)}) AND createdAt >= ${startMs} AND createdAt < ${endMs}
              ${Prisma.raw(visitFilterSql(eff))}
            GROUP BY visitorId, device, browser
          ) WHERE rn = 1`,
        // پربازدیدترین صفحهٔ هر بازدیدکننده — window در SQL
        db.$queryRaw<{ visitorId: string; path: string; c: bigint }[]>`
          SELECT visitorId, path, c FROM (
            SELECT visitorId, path, COUNT(*) AS c,
                   ROW_NUMBER() OVER (PARTITION BY visitorId ORDER BY COUNT(*) DESC, path ASC) AS rn
            FROM PageVisit
            WHERE visitorId IN (${Prisma.join(vids)}) AND createdAt >= ${startMs} AND createdAt < ${endMs}
              ${Prisma.raw(visitFilterSql(eff))}
            GROUP BY visitorId, path
          ) WHERE rn = 1`,
        // منبع ورود غالب — بدون ناوبری داخلی و دادهٔ قدیمی
        db.$queryRaw<{ visitorId: string; referrer: string }[]>`
          SELECT visitorId, referrer FROM (
            SELECT visitorId, referrer,
                   ROW_NUMBER() OVER (PARTITION BY visitorId ORDER BY COUNT(*) DESC) AS rn
            FROM PageVisit
            WHERE visitorId IN (${Prisma.join(vids)}) AND createdAt >= ${startMs} AND createdAt < ${endMs}
              ${Prisma.raw(visitFilterSql(eff))}
              AND referrer <> 'internal' AND referrer <> 'legacy'
            GROUP BY visitorId, referrer
          ) WHERE rn = 1`,
        // فقط اعضا — تعداد IPهای ثبت‌شده
        db.$queryRaw<{ userId: string; c: bigint }[]>`
          SELECT userId, COUNT(*) AS c FROM MemberIpLog
          WHERE userId IN (${Prisma.join(memberIdsOf(rowsRaw))})
          GROUP BY userId`,
        // فقط اعضا — جدیدترین IP (سقف ۱؛ فهرست کامل در پنل جزئیات)
        db.$queryRaw<{ userId: string; ip: string; lastSeenAt: number | bigint }[]>`
          SELECT userId, ip, lastSeenAt FROM (
            SELECT userId, ip, lastSeenAt,
                   ROW_NUMBER() OVER (PARTITION BY userId ORDER BY lastSeenAt DESC) AS rn
            FROM MemberIpLog
            WHERE userId IN (${Prisma.join(memberIdsOf(rowsRaw))})
          ) WHERE rn = 1`,
      ])
    : ([[], [], [], [], []] as never[]);

  // بازطبقه‌بندی منابع خودی هنگام خواندن — دامنه‌های خودی = ناوبری داخلی
  const ownDomains = ownReferrerDomains();
  // عنوان‌های فارسی مسیرهای همین صفحه — یک کوئری دسته‌ای (fail-safe)
  let titles: PathTitles = new Map();
  try {
    titles = await attachVisitPathTitles(pageRows.map((p) => p.path));
  } catch {
    // عنوان خام نمایش داده می‌شود — شکست عنوان نباید گزارش را بیندازد
  }
  const rows: VisitorRow[] = rowsRaw.map((r) => {
    // MAX(isBot) از Prisma ممکن است BigInt بیاید → num() برای مقایسهٔ مطمئن
    const isBot = num(r.isBot) === 1;
    const isGuest = !isBot && !r.userId;
    const lastSeenMs = num(r.lastSeen);
    const combo = comboRows.find((x) => x.visitorId === r.visitorId) ?? null;
    const page = pageRows.find((x) => x.visitorId === r.visitorId) ?? null;
    // منبع غالب — نبود (همهٔ ردیف‌ها internal/قدیمی) = بدون منبع → «—»
    const rawRef = refRows.find((x) => x.visitorId === r.visitorId)?.referrer ?? null;
    const refKey = rawRef === null ? null : parseVisitReferrer(rawRef, "", ownDomains);
    const referrer = refKey === null || refKey === "internal" || refKey === "legacy" ? null : refKey;
    const ipCount = isGuest || isBot ? 0 : num(ipCountRows.find((x) => x.userId === r.userId)?.c);
    const lastIp =
      isGuest || isBot ? null : (ipLastRows.find((x) => x.userId === r.userId)?.ip ?? null);
    return {
      id: r.visitorId,
      name: isGuest ? guestLabel(r.visitorId) : isBot ? `ربات ${r.actor !== "مهمان" ? r.actor : ""}`.trim() : r.actor,
      actor: r.actor,
      userId: r.userId,
      isBot,
      isGuest,
      total: num(r.total),
      sessions: num(r.sessions),
      firstSeen: new Date(num(r.firstSeen)).toISOString(),
      lastSeen: new Date(lastSeenMs).toISOString(),
      online: !isBot && lastSeenMs >= now - ONLINE_MS,
      topCombo: combo
        ? {
            device: VISIT_DEVICE_LABELS[combo.device as VisitDeviceKey] ?? combo.device,
            browser: VISIT_BROWSER_LABELS[combo.browser as VisitBrowserKey] ?? combo.browser,
            count: num(combo.c),
          }
        : null,
      topPage: page
        ? { path: page.path, label: labelForPath(page.path, titles), count: num(page.c) }
        : null,
      referrer,
      referrerLabel: referrer ? labelForReferrer(referrer) : "—",
      lastIp,
      ipCount,
    };
  });

  const total = num(totalCount);
  return {
    rows,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    counts,
  };
}

/** userIdهای اعضای همین صفحه — برای کوئری‌های MemberIpLog. */
function memberIdsOf(rows: { userId: string }[]): string[] {
  const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  return ids.length ? ids : ["__none__"];
}
