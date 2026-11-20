import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { normalizeFa, type SeoContentType } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * بررسی یکتایی عبارت کلیدی — چند صفحهٔ دیگر همین Focus Keyphrase را دارند؟
 * (برای تحلیل سئو در تب SEO فرم‌های محتوا)
 */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const phrase = normalizeFa(req.nextUrl.searchParams.get("phrase") ?? "");
  if (!phrase) return NextResponse.json({ ok: true, duplicates: 0, where: [] });
  const excludeType = (req.nextUrl.searchParams.get("excludeType") ?? "").trim() as SeoContentType | "";
  const excludeId = (req.nextUrl.searchParams.get("excludeId") ?? "").trim();

  const rows = await db.seoMeta.findMany({
    where: { focusKeyphrase: { not: "" } },
    select: { contentType: true, contentId: true, focusKeyphrase: true },
  });
  const where: { contentType: string; contentId: string }[] = [];
  for (const r of rows) {
    if (r.contentType === excludeType && r.contentId === excludeId) continue;
    if (normalizeFa(r.focusKeyphrase) === phrase) where.push({ contentType: r.contentType, contentId: r.contentId });
  }
  return NextResponse.json({ ok: true, duplicates: where.length, where });
}
