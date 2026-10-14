import { NextRequest, NextResponse } from "next/server";
import { guard, auditActor, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * کتابخانهٔ الگوهای آمادهٔ برنامه‌ها (توصیه‌ها / خط قرمزها / سوالات متداول).
 * GET /api/admin/presets?section=faq — فهرست؛ POST ساخت؛ PUT ویرایش؛ DELETE حذف.
 * دسترسی در سطح پنل (مدیر + ویرایشگر) — مثل خود بخش برنامه‌ها.
 */

export type PresetSection = "includes" | "excludes" | "faq" | "gear";

const SECTIONS: PresetSection[] = ["includes", "excludes", "faq", "gear"];

export interface FaqPresetRow {
  q: string;
  a: string;
}

/** ردیف الگوی تجهیزات — گروه‌بندی {group, items[]} */
export interface GearPresetRow {
  group: string;
  items: string[];
}

const parseItems = (value: unknown): unknown[] => {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
};

/** نرمال‌سازی آیتم‌ها: خالی‌ها حذف، طول‌ها بریده، سقف تعداد. */
function normalizeItems(section: PresetSection, raw: unknown): string[] | FaqPresetRow[] | GearPresetRow[] | null {
  const list = parseItems(raw);
  if (section === "faq") {
    const rows = list
      .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
      .map((r) => ({ q: String(r.q ?? "").trim().slice(0, 200), a: String(r.a ?? "").trim().slice(0, 2000) }))
      .filter((r) => r.q.length > 0)
      .slice(0, 50);
    return rows.length > 0 ? rows : null;
  }
  if (section === "gear") {
    const rows = list
      .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
      .map((r) => ({
        group: String(r.group ?? "").trim().slice(0, 60),
        items: (Array.isArray(r.items) ? r.items : [])
          .map((v) => String(v ?? "").trim().slice(0, 300))
          .filter((v) => v.length > 0)
          .slice(0, 60),
      }))
      .filter((r) => r.group.length > 0 && r.items.length > 0)
      .slice(0, 30);
    return rows.length > 0 ? rows : null;
  }
  const rows = list
    .map((v) => String(v ?? "").trim().slice(0, 300))
    .filter((v) => v.length > 0)
    .slice(0, 100);
  return rows.length > 0 ? rows : null;
}

const shape = (p: { id: string; section: string; title: string; itemsJson: string; updatedAt: Date }) => ({
  id: p.id,
  section: p.section,
  title: p.title,
  items: parseItems(p.itemsJson),
  updatedAt: p.updatedAt.toISOString(),
});

/** GET — فهرست الگوها (با ?section= فقط همان بخش). */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const section = req.nextUrl.searchParams.get("section") ?? "";
  const where = section && (SECTIONS as string[]).includes(section) ? { section } : {};
  const presets = await db.contentPreset.findMany({ where, orderBy: { updatedAt: "desc" } });
  return NextResponse.json({ ok: true, items: presets.map(shape), total: presets.length });
}

/** POST — ساخت الگوی جدید {section, title, items}. */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const actor = await auditActor(req);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const section = String(body?.section ?? "") as PresetSection;
  if (!SECTIONS.includes(section)) return apiErr("بخش الگو معتبر نیست.");
  const title = String(body?.title ?? "").trim().slice(0, 60);
  if (title.length < 2) return apiErr("عنوان الگو را وارد کنید (دست‌کم ۲ نویسه).");
  const items = normalizeItems(section, body?.items);
  if (!items) return apiErr("الگو باید دست‌کم یک ردیف پر داشته باشد.");

  const preset = await db.contentPreset.create({
    data: { section, title, itemsJson: JSON.stringify(items) },
  });
  await logAudit(actor, "create", "الگوی آماده", preset.id, `ساخت الگوی «${title}»`);
  return NextResponse.json({ ok: true, item: shape(preset) });
}

/** PUT — ویرایش عنوان/آیتم‌های الگو {id, title?, items?}. */
export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const actor = await auditActor(req);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(body?.id ?? "");
  if (!id) return apiErr("شناسه الگو الزامی است.");
  const target = await db.contentPreset.findUnique({ where: { id } });
  if (!target) return apiErr("الگو یافت نشد.", 404);

  const data: Record<string, unknown> = {};
  const changes: string[] = [];
  if (body?.title !== undefined) {
    const title = String(body.title).trim().slice(0, 60);
    if (title.length < 2) return apiErr("عنوان الگو را وارد کنید (دست‌کم ۲ نویسه).");
    if (title !== target.title) { data.title = title; changes.push("عنوان"); }
  }
  if (body?.items !== undefined) {
    const items = normalizeItems(target.section as PresetSection, body.items);
    if (!items) return apiErr("الگو باید دست‌کم یک ردیف پر داشته باشد.");
    const json = JSON.stringify(items);
    if (json !== target.itemsJson) { data.itemsJson = json; changes.push(`${items.length} ردیف`); }
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: true, item: shape(target), unchanged: true });
  }
  try {
    const preset = await db.contentPreset.update({ where: { id }, data });
    await logAudit(actor, "update", "الگوی آماده", id, `${target.title} — ${changes.join("، ")}`);
    return NextResponse.json({ ok: true, item: shape(preset) });
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE — حذف الگو (?id=). */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const actor = await auditActor(req);
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) return apiErr("شناسه الگو الزامی است.");
  const target = await db.contentPreset.findUnique({ where: { id } });
  if (!target) return apiErr("الگو یافت نشد.", 404);
  try {
    await db.contentPreset.delete({ where: { id } });
    await logAudit(actor, "delete", "الگوی آماده", id, `حذف الگوی «${target.title}»`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
