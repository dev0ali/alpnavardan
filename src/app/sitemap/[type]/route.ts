import { NextRequest, NextResponse } from "next/server";
import { buildSitemapSections, renderUrlset, SITEMAP_SECTION_LABELS, type SitemapSectionType } from "@/lib/sitemap-build";

export const dynamic = "force-dynamic";

/**
 * /sitemap/[type] — نقشهٔ فرعی هر نوع محتوا (programs | articles | reports |
 * pages | peaks | home). بخش غیرفعال در سیاست سئو 404 برمی‌گرداند تا در ایندکس
 * نیاید و URL مرده در فایل‌ها نماند.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ type: string }> }
) {
  const { type } = await params;
  if (!(type in SITEMAP_SECTION_LABELS)) {
    return new NextResponse("Unknown sitemap section", { status: 404 });
  }
  const { sections } = await buildSitemapSections();
  const sec = sections.find((s) => s.type === (type as SitemapSectionType));
  if (!sec) return new NextResponse("Unknown sitemap section", { status: 404 });
  if (!sec.enabled) {
    return new NextResponse("This sitemap section is disabled by SEO policy", { status: 404 });
  }
  return new NextResponse(renderUrlset(sec.urls), {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
