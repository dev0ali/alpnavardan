import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import {
  HOME_HERO_SETTING_KEY,
  HOME_SECTIONS_SETTING_KEY,
  sanitizeHero,
  sanitizeSections,
  isSectionsPayloadValid,
} from "@/lib/home-config";

export const dynamic = "force-dynamic";

/** Read both Setting rows and merge over the defaults (safe against legacy rows). */
export async function readHomeConfig() {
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
  const heroRow = rows.find((r) => r.key === HOME_HERO_SETTING_KEY)?.value;
  const sectionsRow = rows.find((r) => r.key === HOME_SECTIONS_SETTING_KEY)?.value;
  return {
    hero: sanitizeHero(parse(heroRow)),
    sections: sanitizeSections(parse(sectionsRow)),
  };
}

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ ok: true, ...(await readHomeConfig()) });
  } catch (e) {
    return dbError(e);
  }
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as
    | { hero?: unknown; sections?: unknown }
    | null;
  if (!body || typeof body !== "object") return apiErr("بدنه درخواست نامعتبر است.");
  if (!body.hero || typeof body.hero !== "object")
    return apiErr("اطلاعات هیرو صفحه اصلی نامعتبر است.");
  if (!isSectionsPayloadValid(body.sections))
    return apiErr("فهرست بخش‌ها باید شامل هر ۹ بخش، بدون تکرار باشد.");

  const hero = sanitizeHero(body.hero);
  if (!hero.title.trim()) return apiErr("عنوان هیرو الزامی است.");
  const sections = sanitizeSections(body.sections);

  try {
    const heroValue = JSON.stringify(hero);
    await db.setting.upsert({
      where: { key: HOME_HERO_SETTING_KEY },
      update: { value: heroValue },
      create: { key: HOME_HERO_SETTING_KEY, value: heroValue },
    });
    // Labels are derived, not stored — persist key + enabled (+ weather config).
    const sectionsValue = JSON.stringify(
      sections.map(({ key, enabled, config }) => (config ? { key, enabled, config } : { key, enabled }))
    );
    await db.setting.upsert({
      where: { key: HOME_SECTIONS_SETTING_KEY },
      update: { value: sectionsValue },
      create: { key: HOME_SECTIONS_SETTING_KEY, value: sectionsValue },
    });
    await logAudit("مدیر", "update", "سفارشی‌سازی سایت", "home", "ذخیره سفارشی‌سازی صفحهٔ اول سایت (هیرو و ترتیب بخش‌ها)");
    return NextResponse.json({ ok: true, hero, sections });
  } catch (e) {
    return dbError(e);
  }
}
