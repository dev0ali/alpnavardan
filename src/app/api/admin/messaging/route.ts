import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr, dbError } from "@/lib/admin-helpers";
import { getMessagingMasked, saveMessaging } from "@/lib/messaging";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/messaging — پیکربندی ماسک‌شدهٔ ایمیل/پیامک (فقط مدیر).
 * مقدار هیچ رازی (رمز SMTP، کلید پیامک) هرگز ارسال نمی‌شود؛ فقط پرچم has*.
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, ...(await getMessagingMasked()) });
}

/**
 * PUT /api/admin/messaging — ذخیرهٔ {smtp?, sms?} (فقط مدیر).
 * فیلد خالیِ راز = نگه‌داشتن مقدار قبلی. لاگ حسابرسی فقط نام فیلدهاست، نه مقدارها.
 */
export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as {
    smtp?: Record<string, unknown>;
    sms?: Record<string, unknown>;
  } | null;
  if (!body || typeof body !== "object") return apiErr("بدنه درخواست نامعتبر است.");
  try {
    const { changed } = await saveMessaging({
      smtp: body.smtp && typeof body.smtp === "object" ? body.smtp : undefined,
      sms: body.sms && typeof body.sms === "object" ? body.sms : undefined,
    });
    await logAudit("مدیر", "update", "تنظیمات پیام‌رسانی", "messaging", `ویرایش: ${changed.join("، ") || "بدون تغییر"}`);
    return NextResponse.json({ ok: true, ...(await getMessagingMasked()) });
  } catch (e) {
    if (e instanceof Error && !/prisma/i.test(e.message)) return apiErr(e.message);
    return dbError(e);
  }
}
