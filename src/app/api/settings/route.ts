import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";

/** Public site identity — consumed by header/footer/about/login and SEO. */
export async function GET() {
  const settings = await getSettings();
  return NextResponse.json(settings, {
    headers: { "Cache-Control": "no-store" },
  });
}
