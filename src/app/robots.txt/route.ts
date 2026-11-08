import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";
import { buildRobotsTxt } from "@/lib/sitemap-build";

export const dynamic = "force-dynamic";

/**
 * /robots.txt — فایل واقعی سایت؛ محتوای سفارشی پنل (تنظیمات سایت ← SEO ←
 * Robots.txt) یا نسخهٔ پیش‌فرض خودکار با خط Sitemap هم‌گام با دامنهٔ تنظیمات.
 */
export async function GET() {
  const s = await getSettings();
  return new NextResponse(buildRobotsTxt(s.robotsTxt, s.domain), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
