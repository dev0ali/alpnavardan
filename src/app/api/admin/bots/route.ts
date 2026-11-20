import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr, apiOk, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { getBotMasked, saveBotConfig, BOT_LABEL_FA, type BotKind } from "@/lib/bot-settings";

export const dynamic = "force-dynamic";

/**
 * تنظیمات ربات تلگرام و بله — بخش «اعلان‌ها» پنل، تب ربات‌ها.
 *
 * - GET /api/admin/bots → { bots: { telegram: {enabled, hasToken}, bale: {...} } }
 * - PUT /api/admin/bots → بدنه: { kind: "telegram"|"bale", enabled?, token? }
 *   توکن خالی = نگه‌داشتن مقدار قبلی؛ توکن هرگز به مرورگر برنمی‌گردد.
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, bots: await getBotMasked() });
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    kind?: unknown; enabled?: unknown; token?: unknown;
  } | null;
  const kind = body?.kind;
  if (kind !== "telegram" && kind !== "bale") return apiErr("نوع ربات نامعتبر است.");
  if (body?.enabled !== undefined && typeof body.enabled !== "boolean") {
    return apiErr("وضعیت فعال بودن ربات نامعتبر است.");
  }
  if (body?.token !== undefined && typeof body.token !== "string") {
    return apiErr("توکن ربات نامعتبر است.");
  }

  try {
    const masked = await saveBotConfig(kind as BotKind, {
      enabled: typeof body?.enabled === "boolean" ? body.enabled : undefined,
      token: typeof body?.token === "string" ? body.token : undefined,
    });
    await logAudit(
      "مدیر",
      "update",
      "تنظیمات",
      `bot-${kind}`,
      `${BOT_LABEL_FA[kind as BotKind]}: ${masked.enabled ? "فعال" : "غیرفعال"}${masked.hasToken ? " — توکن ثبت شده" : " — بدون توکن"}`
    );
    return apiOk({ bots: await getBotMasked() });
  } catch (e) {
    return dbError(e);
  }
}
