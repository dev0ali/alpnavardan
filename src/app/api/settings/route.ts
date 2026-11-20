import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";
import { publicSiteSettings } from "@/lib/site-settings";

/** Public site identity — consumed by header/footer/about/login and SEO.
 *  مدارک ترجمه‌گر (weatherTranslateId/Secret) عمداً حذف می‌شوند — فقط پنل ادمین می‌بیند. */
export async function GET() {
  const settings = await getSettings();
  return NextResponse.json(publicSiteSettings(settings), {
    headers: { "Cache-Control": "no-store" },
  });
}
