import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin-helpers";
import { buildSitemapSections, renderSitemapIndex, renderUrlset, SITEMAP_SECTION_LABELS, type SitemapSectionType } from "@/lib/sitemap-build";

export const dynamic = "force-dynamic";

/**
 * کاوشگر نقشهٔ سایت (تنظیمات سایت ← SEO ← Sitemap) — همان داده‌ای که فایل‌های
 * XML واقعی از آن ساخته می‌شوند را با شمارش URLها برمی‌گرداند تا نمای پنل
 * همیشه با خروجی واقعی یکی باشد. با ?type=x فقط URLهای همان بخش می‌آیند.
 */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const type = req.nextUrl.searchParams.get("type") as SitemapSectionType | null;
  const { sections, host } = await buildSitemapSections();

  if (type) {
    const sec = sections.find((x) => x.type === type);
    if (!sec) return NextResponse.json({ ok: false, error: "بخش نقشهٔ سایت ناشناخته است." }, { status: 404 });
    return NextResponse.json({
      ok: true,
      host,
      section: { type: sec.type, label: sec.label, sitemapUrl: sec.sitemapUrl, count: sec.urls.length, enabled: sec.enabled, generatedAt: sec.generatedAt },
      urls: sec.urls,
      xml: renderUrlset(sec.urls),
    });
  }

  return NextResponse.json({
    ok: true,
    host,
    totalUrls: sections.reduce((n, s) => n + (s.enabled ? s.urls.length : 0), 0),
    sections: sections.map((sec) => ({
      type: sec.type,
      label: sec.label,
      sitemapUrl: sec.sitemapUrl,
      count: sec.urls.length,
      enabled: sec.enabled,
      generatedAt: sec.generatedAt,
      lastmod: sec.urls.map((u) => u.lastmod).filter(Boolean).sort().pop() ?? null,
    })),
    indexXml: renderSitemapIndex(sections),
    labels: SITEMAP_SECTION_LABELS,
  });
}
