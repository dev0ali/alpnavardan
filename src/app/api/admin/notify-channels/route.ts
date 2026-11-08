import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, auditActor, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { getBotMasked } from "@/lib/bot-settings";
import { getSettings } from "@/lib/settings";
import {
  getEmailTemplate,
  getMergedNotifyTypes,
  saveNotifyConfig,
  DEFAULT_EMAIL_TEMPLATE,
  type NotifyConfigMap,
} from "@/lib/notify-config";
import { invalidateNotifyDefs } from "@/lib/notify-dispatch";

export const dynamic = "force-dynamic";

/**
 * باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها) + قالب ایمیل (تنظیمات ← ایمیل و SMS).
 *
 * - GET  → فهرست کامل انواع اعلان با کانال‌ها و قالب‌های فعلی + وضعیت ربات‌ها
 * - PUT  → ذخیرهٔ بازنویسی‌ها (merge) و/یا قالب ایمیل
 *      بدنه: { config?: { [typeKey]: { channels?, templates? } }, emailTemplate?: string }
 */

async function payload() {
  const [types, emailTemplate, bots, settings] = await Promise.all([
    getMergedNotifyTypes(),
    getEmailTemplate(),
    getBotMasked(),
    getSettings(),
  ]);
  return {
    ok: true,
    types,
    emailTemplate,
    emailTemplateIsDefault: emailTemplate === DEFAULT_EMAIL_TEMPLATE,
    bots,
    clubName: settings.clubName,
  };
}

export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return NextResponse.json(await payload());
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const actor = await auditActor(req);

  const body = (await req.json().catch(() => null)) as {
    config?: NotifyConfigMap;
    emailTemplate?: string;
  } | null;

  if (!body || (body.config === undefined && body.emailTemplate === undefined)) {
    return apiErr("داده‌ای برای ذخیره ارسال نشده است.");
  }

  try {
    await saveNotifyConfig({
      config: body.config,
      emailTemplate: typeof body.emailTemplate === "string" ? body.emailTemplate : undefined,
    });
    invalidateNotifyDefs();
    await logAudit(actor, "update", "اعلان‌ها", "", "تنظیم کانال‌های ارسال و قالب پیام‌ها");
    return NextResponse.json(await payload());
  } catch {
    return apiErr("ذخیرهٔ تنظیمات ارسال پیام‌ها انجام نشد.", 500);
  }
}
