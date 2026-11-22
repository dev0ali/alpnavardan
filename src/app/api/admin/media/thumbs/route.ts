import { NextRequest, NextResponse } from "next/server";
import { apiErr, guard } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { clearAllThumbCaches } from "@/lib/media-thumbs";

export const dynamic = "force-dynamic";

/**
 * پاک‌سازی کش تصاویر بندانگشتی سایت (.thumbs و .thumbs-cards).
 * پس از جایگزینی تصویر با نام مشابه، پاک‌کردن این کش باعث تولید دوبارهٔ بندانگشتی تازه می‌شود.
 */
async function handleClear(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const { cleared } = await clearAllThumbCaches();
    await logAudit("مدیر", "delete", "رسانه‌ها", "thumbs-cache", `حذف کش بندانگشتی (${cleared} فایل)`);
    return NextResponse.json({ ok: true, cleared });
  } catch (e) {
    console.error("[admin-media:thumbs-clear]", e);
    return apiErr("خطای سرور در حذف کش تصاویر بندانگشتی.", 500);
  }
}

export async function POST(req: NextRequest) {
  return handleClear(req);
}

export async function DELETE(req: NextRequest) {
  return handleClear(req);
}
