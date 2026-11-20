import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { effectiveStatus } from "@/lib/status";
import { applyGuideLabels } from "@/lib/guide-label";
import { applyPeakAltitudes } from "@/lib/peak-altitude";
import { storedSeo } from "@/lib/seo-server";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";

export const dynamic = "force-dynamic";

const hydrate = (r: Record<string, unknown>) => ({
  ...r,
  // D6: past-date programs are automatically «پایان یافته»
  status: effectiveStatus(r as unknown as { startISO: string; status: string }),
  itinerary: JSON.parse(String(r.itinerary)),
  meals: JSON.parse(String(r.meals)),
  gear: JSON.parse(String(r.gear)),
  faq: JSON.parse(String(r.faq)),
  includes: JSON.parse(String(r.includes)),
  excludes: JSON.parse(String(r.excludes)),
  guide: JSON.parse(String(r.guide)),
});

/** وضعیت‌های مجاز «برنامه‌های پیشنهادی» صفحهٔ جزئیات — فقط برنامه‌های
 *  قابل پیگیری؛ پایان‌یافته، لغوشده و در حال اجرا پیشنهاد نمی‌شوند (خواستهٔ کاربر). */
const SUGGEST_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "به‌زودی"];

/** GET /api/programs/[slug] — single program + similar programs. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  // مسیر فارسی Percent-Encoded می‌رسد — دقیقاً یک‌بار decode (ضد Double Encoding)
  const slug = decodePathSegment(slugRaw);
  const program = await db.program.findUnique({ where: { slug } });
  if (!program || program.published === false) {
    // نشانی قدیمی (اسلاگ تغییرکرده) → ریدایرکت دائمی به نشانی جدید — نه ۴۰۴
    const to = await findRedirect("program", slug);
    if (to) return NextResponse.redirect(new URL(`/api/programs/${encodePathSegment(to)}`, req.url), 301);
    return NextResponse.json({ error: "برنامه یافت نشد" }, { status: 404 });
  }
  // کاندیدها بدون سقف خوانده می‌شوند؛ وضعیتِ مؤثر (تاریخ‌گذشته = «پایان یافته»)
  // داخل hydrate اعمال می‌شود و فیلترِ پیشنهادی بعد از آن، قبل از برشِ ۲تایی
  const similarRows = await db.program.findMany({
    where: { slug: { not: slug }, published: true, OR: [{ province: program.province }, { difficulty: program.difficulty }] },
    orderBy: { createdAt: "desc" },
  });
  const [programHydrated, ...similarAll] = await applyPeakAltitudes(
    await applyGuideLabels([hydrate(program), ...similarRows.map(hydrate)])
  );
  const similar = similarAll.filter((s) => SUGGEST_STATUSES.includes(s.status)).slice(0, 2);
  // لینک هواشناسی دقیق — لینک اختصاصی برنامه؛ اگر خالی بود از قلهٔ هم‌نام ارث می‌برد
  let forecastUrl = program.forecastUrl?.trim() ?? "";
  if (!forecastUrl && program.peakName.trim()) {
    const peak = await db.peak.findFirst({
      where: { name: program.peakName.trim() },
      select: { forecastUrl: true },
    });
    forecastUrl = peak?.forecastUrl?.trim() ?? "";
  }
  // تنظیمات سئوی برنامه (تب SEO) — برای head سمت کلاینت در ناوبری درون‌برنامه‌ای
  const seo = await storedSeo("program", program.id);
  return NextResponse.json({
    program: { ...programHydrated, forecastUrl, ownForecastUrl: program.forecastUrl ?? "" },
    similar,
    seo,
  });
}
