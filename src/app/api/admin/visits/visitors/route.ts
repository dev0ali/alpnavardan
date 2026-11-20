import { NextRequest, NextResponse } from "next/server";
import { guardAdmin } from "@/lib/admin-helpers";
import { parseVisitFilterOptions, parseVisitRange } from "@/lib/visit-filters";
import {
  aggregateVisitors,
  VISITOR_TABS,
  VISITOR_SORTS,
  type VisitorTab,
  type VisitorSort,
} from "@/lib/visit-aggregates";

/**
 * GET /api/admin/visits/visitors — جدول بازدیدکنندگان (نسخهٔ ۶).
 *
 * جدول با تب‌ها، مرتب‌سازی و صفحه‌بندی سمت سرور. تجمیع در SQL با
 * GROUP BY visitorId؛ کوئری‌های ثانویه فقط برای بازدیدکنندگان همان صفحه.
 *
 * پارامترها:
 *  - tab     : all (پیش‌فرض) | members | guests | bots
 *  - q       : جستجوی نام (INSTR روی actor تجمیع‌شده) — در UI حذف شده، فقط سازگاری
 *  - sort    : lastSeen (پیش‌فرض) | total | sessions
 *  - page    : ۱-مبنا (پیش‌فرض ۱) · pageSize : حداکثر ۸ (پیش‌فرض ۸)
 *  - فیلترهای مشترک بازه/ربات (from/to/days/bots) — مدیران همیشه کنار
 *
 * سیاست IP: برای اعضا فقط «جدیدترین IP» برمی‌گردد (فهرست کامل در پنل
 * جزئیات) — نمایش IP دیگر AuditLog نمی‌شود (خواستهٔ صاحب سایت).
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const sp = req.nextUrl.searchParams;
  const filters = parseVisitFilterOptions(sp);
  const range = parseVisitRange(sp);

  const tabRaw = sp.get("tab");
  const tab = (VISITOR_TABS as string[]).includes(tabRaw ?? "") ? (tabRaw as VisitorTab) : "all";
  const sortRaw = sp.get("sort");
  const sort = (VISITOR_SORTS as string[]).includes(sortRaw ?? "") ? (sortRaw as VisitorSort) : "lastSeen";
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(8, Math.max(1, Number(sp.get("pageSize")) || 8));

  const result = await aggregateVisitors(range.startMs, range.endMs, filters, {
    tab,
    q: sp.get("q") ?? "",
    sort,
    page,
    pageSize,
  });

  return NextResponse.json({
    ok: true,
    tab,
    sort,
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    pageCount: result.pageCount,
    counts: result.counts,
    rows: result.rows,
  });
}
