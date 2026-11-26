import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/admin-helpers";
import { authorProfiles, memberAvatarsById } from "@/lib/author-profile";
import { getReportDetails } from "@/lib/report-details";
import { storedSeo } from "@/lib/seo-server";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";
import { normalizeTripDifficulty } from "@/lib/fa";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({
  ...r,
  difficulty: normalizeTripDifficulty(r.difficulty),
  stats: JSON.parse(String(r.stats)),
  images: JSON.parse(String(r.images)),
  guide: parseJson(r.guide, {} as Record<string, unknown>),
  itinerary: parseJson(r.itinerary, [] as unknown[]),
});

/** GET /api/reports/[slug] — report detail + comments + related. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  // مسیر فارسی Percent-Encoded می‌رسد — دقیقاً یک‌بار decode (ضد Double Encoding)
  const slug = decodePathSegment(slugRaw);
  const report = await db.report.findUnique({ where: { slug } });
  if (!report || report.published === false) {
    // نشانی قدیمی (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("report", slug);
    if (to) return NextResponse.redirect(new URL(`/api/reports/${encodePathSegment(to)}`, req.url), 301);
    return NextResponse.json({ error: "گزارش یافت نشد" }, { status: 404 });
  }
  const stats = JSON.parse(String(report.stats || "{}")) as Record<string, string>;
  const [comments, related, grouped, ratingAgg, profiles, details] = await Promise.all([
    db.comment.findMany({ where: { reportSlug: slug, approved: true }, orderBy: { createdAt: "desc" } }),
    db.report.findMany({ where: { slug: { not: slug }, published: true }, take: 3, orderBy: { dateISO: "desc" } }),
    db.comment.groupBy({ by: ["reportSlug"], where: { reportSlug: { not: "" }, approved: true }, _count: { _all: true } }),
    db.rating.groupBy({ by: ["slug"], where: { kind: "report" }, _avg: { value: true } }),
    authorProfiles([report.author]),
    getReportDetails({
      programTitle: report.programTitle,
      trackSlug: report.trackSlug || undefined,
      fallbackStartTime: stats.startTime,
      fallbackReturnTime: stats.returnTime,
      fallbackLocation: report.cityRegion,
    }),
  ]);
  const counts = new Map(grouped.map((c) => [c.reportSlug, c._count._all]));
  const avgBySlug = new Map(ratingAgg.map((r) => [r.slug, r._avg.value ? Math.round(r._avg.value * 10) / 10 : 0]));
  // عکس و نقشِ گروهیِ نویسنده از پروفایل اعضا می‌آید (تازه‌تر از مقدار ذخیره‌شده)
  const profile = profiles.get(report.author);
  // عکس پروفایل نویسندهٔ هر دیدگاه — با شناسهٔ حساب (ownerId)
  const commentAvatars = await memberAvatarsById(comments.map((c) => c.ownerId ?? ""));
  return NextResponse.json({
    report: {
      ...hydrate(report),
      reviewsCount: comments.length,
      rating: avgBySlug.get(slug) ?? 0,
      authorAvatar: profile?.avatar ?? "",
      authorTeamRole: profile?.teamRole ?? "",
    },
    details,
    comments: comments.map((c) => ({ ...c, avatar: commentAvatars.get(c.ownerId ?? "") ?? "" })),
    related: related.map((r) => ({ ...hydrate(r), reviewsCount: counts.get(r.slug) ?? 0, rating: avgBySlug.get(r.slug) ?? 0 })),
    // تنظیمات سئوی گزارش (تب SEO — همان مدل مشترک مقالات) برای head کلاینت
    seo: await storedSeo("report", report.id),
  });
}
