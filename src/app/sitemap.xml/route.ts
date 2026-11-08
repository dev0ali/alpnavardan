import { NextResponse } from "next/server";
import { buildSitemapSections, renderSitemapIndex } from "@/lib/sitemap-build";

export const dynamic = "force-dynamic";

/**
 * /sitemap.xml — Sitemap Index واقعی (فرمت استاندارد sitemaps.org).
 * فقط بخش‌های فعال در سیاست سئو لیست می‌شوند؛ هر بخش نقشهٔ فرعی خودش را در
 * /sitemap/[type] دارد. خروجی از دیتابیس ساخته می‌شود و با تغییر محتوا
 * خودکار به‌روز است (نیازی به بیلد مجدد نیست).
 */
export async function GET() {
  const { sections } = await buildSitemapSections();
  return new NextResponse(renderSitemapIndex(sections), {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
