import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { HOME_GALLERY_SETTING_KEY, sanitizeHomeGalleryUrls } from "@/lib/home-config";
import { resolveHomeGallery, type GalleryRow } from "@/lib/home-gallery-server";

export const dynamic = "force-dynamic";

/**
 * گالری صفحه اصلی — انتخاب مرتب‌شدهٔ تصاویر از کتابخانه رسانه.
 *
 * GET  → فهرست فعلی (انتخاب دستی، یا حالت سازگاری: تازه‌ترین‌های پوشهٔ «گالری»)
 * PUT  → ذخیرهٔ آرایهٔ مرتب URLها (کلید Setting «homeGallery»)
 *
 * حذف از این فهرست فقط یعنی «خروج از گالری صفحه اصلی» — ردیف و فایل تصویر در
 * کتابخانه رسانه دست‌نخورده می‌ماند.
 */

/** Shape a resolved entry for the admin manager (MediaItem-compatible + inLibrary). */
function shapeItem(e: { url: string; row: GalleryRow | null }) {
  if (!e.row) {
    // آدرس دستی خارج از کتابخانه — فقط نمایش، ویرایش متادیتا ندارد
    return {
      id: e.url,
      url: e.url,
      title: "آدرس دستی",
      dateLabel: "",
      location: "",
      peak: "",
      photographer: "",
      category: "",
      tall: false,
      alt: "",
      caption: "",
      description: "",
      folder: "",
      tags: [] as string[],
      inLibrary: false,
    };
  }
  const row = e.row;
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags) as unknown;
    if (Array.isArray(parsed)) tags = parsed.map(String);
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    dateLabel: row.dateLabel,
    location: row.location,
    peak: row.peak,
    photographer: row.photographer,
    category: row.category,
    tall: row.tall,
    alt: row.alt,
    caption: row.caption,
    description: row.description,
    folder: row.folder,
    tags,
    inLibrary: true,
  };
}

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    const resolved = await resolveHomeGallery();
    return NextResponse.json({ ok: true, curated: resolved.curated, items: resolved.entries.map(shapeItem) });
  } catch (e) {
    return dbError(e);
  }
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as { urls?: unknown } | null;
  if (!body || typeof body !== "object") return apiErr("بدنه درخواست نامعتبر است.");

  const urls = sanitizeHomeGalleryUrls(body.urls);
  if (urls === null) return apiErr("فهرست تصاویر باید آرایه‌ای از آدرس‌ها باشد.");

  try {
    const value = JSON.stringify(urls);
    await db.setting.upsert({
      where: { key: HOME_GALLERY_SETTING_KEY },
      update: { value },
      create: { key: HOME_GALLERY_SETTING_KEY, value },
    });
    await logAudit(
      "مدیر",
      "update",
      "گالری صفحه اصلی",
      "home-gallery",
      `ذخیرهٔ گالری صفحه اصلی با ${urls.length.toLocaleString("fa-IR")} تصویر`
    );
    return NextResponse.json({ ok: true, count: urls.length });
  } catch (e) {
    return dbError(e);
  }
}
