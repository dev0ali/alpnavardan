import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sanitizeSeoData, type SeoContentType } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * GET /api/seo?type=page&id=xxx — تنظیمات سئوی عمومی یک محتوا برای هد سمت
 * کلاینت (ناوبری درون‌برنامه‌ای صفحات). این داده‌ها اساساً عمومی‌اند (همان
 * چیزی که در HTML صفحه دیده می‌شود)؛ محتوای خصوصی بازگردانده نمی‌شود.
 */
const VALID_TYPES: SeoContentType[] = ["article", "report", "program", "page"];

export async function GET(req: NextRequest) {
  const type = (req.nextUrl.searchParams.get("type") ?? "").trim() as SeoContentType;
  const id = (req.nextUrl.searchParams.get("id") ?? "").trim();
  if (!VALID_TYPES.includes(type) || !id) {
    return NextResponse.json({ seo: null });
  }
  try {
    const row = await db.seoMeta.findUnique({ where: { contentType_contentId: { contentType: type, contentId: id } } });
    return NextResponse.json({ seo: row ? sanitizeSeoData(row) : null });
  } catch {
    return NextResponse.json({ seo: null });
  }
}
