import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { effectiveStatus, UPCOMING_STATUSES } from "@/lib/status";
import { getSettings } from "@/lib/settings";
import { parsePinnedPrograms } from "@/lib/site-settings";
import { sweepExpiredPrograms } from "@/lib/sweep";
import { applyGuideLabels } from "@/lib/guide-label";
import { applyTrackAltitudes } from "@/lib/track-altitude";

export const dynamic = "force-dynamic";

const hydrate = <T extends Record<string, unknown>>(r: T) => ({
  ...r,
  // D6: past-date programs are automatically «پایان یافته» → registration closed
  status: effectiveStatus(r as unknown as { startISO: string; status: string }),
  itinerary: JSON.parse(String(r.itinerary)),
  meals: JSON.parse(String(r.meals)),
  gear: JSON.parse(String(r.gear)),
  faq: JSON.parse(String(r.faq)),
  includes: JSON.parse(String(r.includes)),
  excludes: JSON.parse(String(r.excludes)),
  guide: JSON.parse(String(r.guide)),
});

/** GET /api/programs — filtered, sorted, paginated program list. */
export async function GET(req: NextRequest) {
  // auto-expiry: past-date programs are persistently flipped to «پایان یافته»
  await sweepExpiredPrograms();
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  const category = sp.get("category") ?? "";
  const difficulty = sp.get("difficulty") ?? "";
  const province = sp.get("province") ?? "";
  const sort = sp.get("sort") ?? "newest";
  const limitParam = sp.get("limit");
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(24, Math.max(1, Number(sp.get("pageSize") ?? 6) || 6));
  // scope=upcoming → فقط برنامه‌های پیش‌رو (لغوشده/پایان‌یافته حذف)؛ در غیر این صورت همه
  const scope = sp.get("scope") ?? "";

  const where: Record<string, unknown> = { published: true };
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { peakName: { contains: q } },
      { province: { contains: q } },
      { cityRegion: { contains: q } },
      { summary: { contains: q } },
    ];
  }
  if (category && category !== "همه") where.category = category;
  if (difficulty && difficulty !== "همه سطوح") where.difficulty = difficulty;
  if (province && province !== "همه استان‌ها") where.province = province;
  // همهٔ برنامه‌های یک قله (اجراشده + در حال اجرا) — برای صفحهٔ قله و «برنامه‌های پیشین»
  const peak = sp.get("peak")?.trim();
  if (peak) {
    where.peakName = peak;
    delete where.OR;
  }
  const month = sp.get("month");
  if (month && month !== "همه ماه‌ها") where.startDateLabel = { contains: month };

  const orderBy =
    sort === "date"
      ? { startISO: "asc" as const }
      : sort === "priceAsc"
        ? { priceMember: "asc" as const }
        : sort === "priceDesc"
          ? { priceMember: "desc" as const }
          : { createdAt: "desc" as const };

  const [settings, rows] = await Promise.all([
    getSettings(),
    db.program.findMany({
      where,
      orderBy: [orderBy],
    }),
  ]);
  const pinnedSlugs = parsePinnedPrograms(settings.pinnedPrograms);
  const rank = new Map(pinnedSlugs.map((s, i) => [s, i]));

  let items = rows.map((r) => ({
    ...hydrate(r),
    pinned: rank.has(r.slug),
  }));
  // فیلتر پیش‌رو — روی وضعیت مؤثر (زمان‌محور) اعمال می‌شود، نه مقدار خام دیتابیس
  if (scope === "upcoming") {
    items = items.filter((p) => UPCOMING_STATUSES.includes(p.status));
  }
  // پین‌شده‌ها اول (به‌ترتیب انتخاب ادمین) — مرتب‌سازی پایدار، ترتیب قبلی بقیه حفظ می‌شود
  if (pinnedSlugs.length > 0) {
    items = [...items].sort(
      (a, b) => (rank.has(a.slug) ? rank.get(a.slug)! : Infinity) - (rank.has(b.slug) ? rank.get(b.slug)! : Infinity)
    );
  }

  const total = items.length;
  const paged = limitParam ? items.slice(0, Number(limitParam)) : items.slice((page - 1) * pageSize, page * pageSize);

  return NextResponse.json({
    // ارتفاع صفر → از حداکثر ارتفاع ترک مسیر لینک‌شده
    items: await applyTrackAltitudes(await applyGuideLabels(paged)),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    pinnedSlugs,
  });
}
