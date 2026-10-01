import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  HOME_HERO_SETTING_KEY,
  HOME_SECTIONS_SETTING_KEY,
  sanitizeHero,
  sanitizeSections,
  type HomeConfig,
} from "@/lib/home-config";

export const dynamic = "force-dynamic";

/**
 * GET /api/home-config — public homepage configuration (hero + section order).
 * Always merges over defaults; any DB failure silently falls back so the
 * homepage never breaks. no-store: the admin expects instant reflection.
 */
export async function GET() {
  let hero: HomeConfig["hero"] = sanitizeHero(undefined);
  let sections: HomeConfig["sections"] = sanitizeSections(undefined);
  try {
    const rows = await db.setting.findMany({
      where: { key: { in: [HOME_HERO_SETTING_KEY, HOME_SECTIONS_SETTING_KEY] } },
    });
    const parse = (raw: string | undefined): unknown => {
      if (!raw) return undefined;
      try {
        return JSON.parse(raw);
      } catch {
        return undefined;
      }
    };
    hero = sanitizeHero(parse(rows.find((r) => r.key === HOME_HERO_SETTING_KEY)?.value));
    sections = sanitizeSections(parse(rows.find((r) => r.key === HOME_SECTIONS_SETTING_KEY)?.value));
  } catch (e) {
    console.error("[home-config] falling back to defaults:", e);
  }
  return NextResponse.json({ hero, sections }, { headers: { "Cache-Control": "no-store" } });
}
