import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  HOME_HERO_SETTING_KEY,
  HOME_SECTIONS_SETTING_KEY,
  HOME_STATS_SETTING_KEY,
  sanitizeHero,
  sanitizeHomeStats,
  sanitizeSections,
  sanitizeTeamConfig,
  sanitizeTestimonialsConfig,
  type HomeConfig,
  type HomeGalleryItem,
  type HomeTeamMember,
  type HomeTestimonial,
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
  let team: HomeTeamMember[] = [];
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

  // «تیم حرفه‌ای ما» — نام و عکس پروفایل اعضای انتخاب‌شده از فهرست کاربران (فقط دادهٔ عمومی امن)
  const teamCfg = sanitizeTeamConfig(sections.find((s) => s.key === "team")?.config);
  if (teamCfg.members.length > 0) {
    try {
      const users = await db.member.findMany({
        where: { id: { in: teamCfg.members.map((m) => m.userId) } },
        select: { id: true, fullName: true, avatar: true },
      });
      const byId = new Map(users.map((u) => [u.id, u]));
      team = teamCfg.members.flatMap((m) => {
        const u = byId.get(m.userId);
        if (!u) return []; // کاربر حذف‌شده از فهرست پرش می‌شود
        return [{ userId: m.userId, name: u.fullName, avatar: u.avatar ?? "", role: m.role, years: m.years }];
      });
    } catch (e) {
      console.error("[home-config] team resolve fallback:", e);
    }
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
      // توضیح تصویر از کتابخانه رسانه — زیر عکس در لایت‌باکس صفحهٔ اصلی
      caption: e.row?.caption || e.row?.description || "",
      tall: Boolean(e.row?.tall),
      layout: e.layout,
      crop: e.crop,
    }));
    gallery = { curated: resolved.curated, items };
  } catch (e) {
    console.error("[home-config] gallery fallback:", e);
  }

  // «صدای همراهان ما» — نظرات منتخب انتخابی پنل (به همان ترتیب) با عکس پروفایل دستی
  const testiCfg = sanitizeTestimonialsConfig(sections.find((s) => s.key === "testimonials")?.config);
  let testimonials: HomeTestimonial[] = [];
  if (testiCfg.ids.length > 0) {
    try {
      const rows = await db.testimonial.findMany({ where: { id: { in: testiCfg.ids } } });
      const byId = new Map(rows.map((r) => [r.id, r]));
      testimonials = testiCfg.ids.flatMap((id) => {
        const t = byId.get(id);
        if (!t) return []; // نظر حذف‌شده از فهرست پرش می‌شود
        return [
          {
            id: t.id,
            name: t.name,
            role: t.role,
            content: t.content,
            rating: t.rating,
            programLabel: t.programLabel,
            avatar: t.avatar ?? "",
          },
        ];
      });
    } catch (e) {
      console.error("[home-config] testimonials resolve fallback:", e);
    }
  }

  return NextResponse.json({ hero, sections, gallery, stats, team, testimonials }, { headers: { "Cache-Control": "no-store" } });
}
