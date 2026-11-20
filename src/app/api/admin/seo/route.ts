import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr, apiOk } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { sanitizeSeoData, type SeoContentType } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * تنظیمات سئوی تک‌تک محتواها (تب SEO فرم‌های محتوا) — یک endpoint مشترک برای
 * همهٔ انواع محتوا؛ مدل واحد SeoMeta با contentType + contentId.
 */

const VALID_TYPES: SeoContentType[] = ["article", "report", "program", "page"];

function typeOf(raw: string | null): SeoContentType | null {
  const t = (raw ?? "").trim() as SeoContentType;
  return VALID_TYPES.includes(t) ? t : null;
}

/** GET /api/admin/seo?contentType=article&contentId=slug — رکورد سئو یا پیش‌فرض خالی. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const contentType = typeOf(req.nextUrl.searchParams.get("contentType"));
  const contentId = (req.nextUrl.searchParams.get("contentId") ?? "").trim();
  if (!contentType) return apiErr("نوع محتوا نامعتبر است.");
  if (!contentId) return apiErr("شناسهٔ محتوا الزامی است.");
  const row = await db.seoMeta.findUnique({
    where: { contentType_contentId: { contentType, contentId } },
  });
  return NextResponse.json({ ok: true, seo: row ? sanitizeSeoData(row) : null });
}

/** PUT — ذخیره/به‌روزرسانی تنظیمات سئوی یک محتوا (upsert). */
export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");
  const contentType = typeOf(String(body.contentType ?? ""));
  const contentId = String(body.contentId ?? "").trim();
  if (!contentType) return apiErr("نوع محتوا نامعتبر است.");
  if (!contentId) return apiErr("شناسهٔ محتوا الزامی است.");
  const seo = sanitizeSeoData(body);
  try {
    const row = await db.seoMeta.upsert({
      where: { contentType_contentId: { contentType, contentId } },
      update: { ...seo, updatedAt: new Date() },
      create: { contentType, contentId, ...seo },
    });
    await logAudit("مدیر", "update", "تنظیمات سئو", `${contentType}:${contentId}`, seo.seoTitle || seo.metaDescription || "بدون عنوان دستی");
    return NextResponse.json({ ok: true, seo: sanitizeSeoData(row) });
  } catch {
    return apiErr("خطای سرور در ذخیرهٔ تنظیمات سئو.", 500);
  }
}

/** DELETE — حذف رکورد سئو (با حذف محتوا یا بازنشانی دستی). */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const contentType = typeOf(req.nextUrl.searchParams.get("contentType"));
  const contentId = (req.nextUrl.searchParams.get("contentId") ?? "").trim();
  if (!contentType || !contentId) return apiErr("نوع و شناسهٔ محتوا الزامی است.");
  await db.seoMeta.deleteMany({ where: { contentType, contentId } });
  return apiOk();
}
