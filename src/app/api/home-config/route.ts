import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  HOME_HERO_SETTING_KEY,
  HOME_SECTIONS_SETTING_KEY,
  HOME_STATS_SETTING_KEY,
  sanitizeHero,
  sanitizeHomeStats,
  sanitizeSections,
  type HomeConfig,
  type HomeGalleryItem,
} from "@/lib/home-config";
import { resolveHomeGallery } from "@/lib/home-gallery-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/home-config — public homepage configuration (hero + section order
 * + home gallery). Always merges over defaults; any DB failure silently falls
 * back so the homepage never breaks. no-store: the admin expects instant
 * reflection.
 */
export async function GET() {
  let hero: HomeConfig["hero"] = sanitizeHero(undefined);
  let sections: HomeConfig["sections"] = sanitizeSections(undefined);
  let stats: HomeConfig["stats"] = null;
  try {
    const rows = await db.setting.findMany({
      where: { key: { in: [HOME_HERO_SETTING_KEY, HOME_SECTIONS_SETTING_KEY, HOME_STATS_SETTING_KEY] } },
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
    stats = sanitizeHomeStats(parse(rows.find((r) => r.key === HOME_STATS_SETTING_KEY)?.value));
  } catch (e) {
    console.error("[home-config] falling back to defaults:", e);
  }

  // گالری صفحه اصلی — انتخاب دستی از کتابخانه رسانه (یا حالت سازگاری پوشهٔ «گالری»)
  let gallery: HomeConfig["gallery"] = { curated: false, items: [] };
  try {
    const resolved = await resolveHomeGallery();
    const items: HomeGalleryItem[] = resolved.entries.map((e) => ({
      id: e.row?.id ?? e.url,
      url: e.url,
      title: e.row?.title ?? "",
      alt: e.row?.alt ?? "",
    }));
    gallery = { curated: resolved.curated, items };
  } catch (e) {
    console.error("[home-config] gallery fallback:", e);
  }

  return NextResponse.json({ hero, sections, gallery, stats }, { headers: { "Cache-Control": "no-store" } });
}
