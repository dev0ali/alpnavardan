import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { normalizeTripDifficulty } from "@/lib/fa";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({
  ...r,
  difficulty: normalizeTripDifficulty(r.difficulty),
  stats: JSON.parse(String(r.stats)),
  images: JSON.parse(String(r.images)),
});

/** تعداد دیدگاه‌های هر گزارش — برای «(n دیدگاه)» روی کارت‌ها */
async function commentCounts(): Promise<Map<string, number>> {
  const grouped = await db.comment.groupBy({
    by: ["reportSlug"],
    where: { reportSlug: { not: "" }, approved: true },
    _count: { _all: true },
  });
  return new Map(grouped.map((c) => [c.reportSlug, c._count._all]));
}

/** GET /api/reports — trip reports list (?peak= matches related reports).
 *  با پارامتر page/pageSize فقط همان صفحه برمی‌گردد (نه همهٔ گزارش‌ها). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = sp.get("limit");
  const peak = sp.get("peak");
  const q = sp.get("q")?.trim() ?? "";
  const type = sp.get("type")?.trim() ?? "";
  const difficulty = sp.get("difficulty")?.trim() ?? "";
  const sort = sp.get("sort") ?? "newest";
  const hasPage = sp.has("page");
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(24, Math.max(1, Number(sp.get("pageSize") ?? 6) || 6));
  const [rows, counts, ratings, members, peakTracks] = await Promise.all([
    db.report.findMany({
      where: { published: true },
      orderBy: { dateISO: "desc" },
      ...(limit ? { take: Number(limit) } : {}),
    }),
    commentCounts(),
    db.rating.groupBy({
      by: ["slug"],
      where: { kind: "report" },
      _avg: { value: true },
    }),
    // Member profiles -> author avatar matched by full name (same as articles list)
    db.member.findMany({ select: { fullName: true, avatar: true } }),
    peak
      ? db.track.findMany({
          where: { peakName: peak, published: true },
          select: { id: true, reportSlug: true },
        })
      : Promise.resolve([]),
  ]);
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }
  const avgBySlug = new Map(ratings.map((r) => [r.slug, r._avg.value ? Math.round(r._avg.value * 10) / 10 : 0]));
  const peakTrackIds = new Set(peakTracks.map((t) => t.id).filter(Boolean));
  const peakReportSlugs = new Set(peakTracks.map((t) => t.reportSlug).filter(Boolean));
  const items = peak
    ? rows.filter(
        (r) =>
          (r.trackSlug && peakTrackIds.has(r.trackSlug)) ||
          peakReportSlugs.has(r.slug)
      )
    : rows;
  const settings = await getSettings();
  const headerSlug = settings.reportHeader.trim();
  const ordered =
    headerSlug && items.some((r) => r.slug === headerSlug)
      ? [items.find((r) => r.slug === headerSlug)!, ...items.filter((r) => r.slug !== headerSlug)]
      : items;

  /* آمار نوار بالای صفحهٔ گزارش‌ها — مستقل از فیلترهای سمت کلاینت:
     کل گزارش‌های منتشرشده، تفکیک دسته‌ها و شمار نویسنده‌های یکتا. */
  const stats = {
    total: rows.length,
    mountaineering: rows.filter((r) => (r.type ?? "کوهنوردی") === "کوهنوردی").length,
    nature: rows.filter((r) => (r.type ?? "").includes("طبیعت")).length,
    authors: new Set(rows.map((r) => (r.author ?? "").trim()).filter(Boolean)).size,
  };

  const decorate = (r: (typeof rows)[number]) => ({
    ...hydrate(r),
    reviewsCount: counts.get(r.slug) ?? 0,
    rating: avgBySlug.get(r.slug) ?? 0,
    authorAvatar: avatarOf.get(String(r.author ?? "").trim()) ?? null,
  });

  /* ── حالت صفحه‌بندی‌شده: فقط همان صفحه به کلاینت می‌رود ── */
  if (hasPage) {
    const needle = q.toLowerCase();
    let filtered = ordered.filter((r) => {
      if (type && type !== "همه" && (r.type ?? "کوهنوردی") !== type) return false;
      if (difficulty && difficulty !== "همه سطوح" && normalizeTripDifficulty(r.difficulty) !== difficulty) return false;
      if (!needle) return true;
      return [
        r.title, r.excerpt, r.programTitle, r.author,
        r.province, r.cityRegion, r.difficulty, r.type,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    filtered = [...filtered].sort((a, b) =>
      sort === "old"
        ? (a.dateISO ?? "").localeCompare(b.dateISO ?? "")
        : (b.dateISO ?? "").localeCompare(a.dateISO ?? "")
    );

    const featured =
      filtered.find((r) => r.slug === headerSlug) ?? filtered[0] ?? null;
    const rest = featured ? filtered.filter((r) => r.slug !== featured.slug) : filtered;
    const totalPages = Math.max(1, Math.ceil(rest.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pageItems = rest.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      items: pageItems.map(decorate),
      featured: featured ? decorate(featured) : null,
      total: filtered.length,
      page: safePage,
      pageSize,
      totalPages,
      headerSlug,
      stats,
      types: [...new Set(rows.map((r) => (r.type ?? "کوهنوردی").trim()).filter(Boolean))],
    });
  }

  return NextResponse.json({
    items: ordered.map(decorate),
    total: items.length,
    headerSlug,
    stats,
  });
}
