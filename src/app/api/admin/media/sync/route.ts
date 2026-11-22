import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { syncMediaLibrary } from "@/lib/media-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/admin/media/sync — همگام‌سازی کتابخانهٔ رسانه با پوشهٔ
 * public/uploads/media (دکمهٔ «بروزرسانی تصاویر» در پنل):
 *  - فایل روی دیسک بدون رکورد → ثبت در کتابخانه
 *  - رکورد بدون فایل روی دیسک → حذف از کتابخانه
 * همچنین همین منطق بعد از هر آپلود/حذف و بعد از ریستور بخش رسانه‌ها
 * به‌صورت خودکار اجرا می‌شود (src/lib/media-sync.ts).
 */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const res = await syncMediaLibrary(db);
    if (!res.ok) return apiErr(res.errors[0] ?? "همگام‌سازی رسانه‌ها ممکن نشد.", 500);
    await logAudit(
      "مدیر",
      "update",
      "رسانه‌ها",
      "sync",
      `همگام‌سازی با دیسک: ${res.added.length} تصویر ثبت شد، ${res.removed.length} رکورد بی‌فایل حذف شد`
    );
    return NextResponse.json({
      ok: true,
      diskCount: res.diskCount,
      dbCount: res.dbCount,
      added: res.added,
      removed: res.removed,
      errors: res.errors,
    });
  } catch (e) {
    console.error("[admin-media:sync]", e);
    return apiErr("خطای سرور در همگام‌سازی رسانه‌ها.", 500);
  }
}
