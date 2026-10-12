import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr, dbError } from "@/lib/admin-helpers";
import { getSettings, saveSettings } from "@/lib/settings";
import { logAudit } from "@/lib/audit";

/** Admin read/write for Site Identity settings. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, settings: await getSettings() });
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return apiErr("بدنه درخواست نامعتبر است.");
  try {
    const saved = await getSettings();
    const result = await saveSettings(body);
    const changed = Object.keys(body).filter((k) => k in result && body[k] !== (saved as Record<string, string>)[k]);
    await logAudit("مدیر", "update", "تنظیمات", "site-identity", `ویرایش: ${changed.join("، ") || "بدون تغییر"}`);
    return NextResponse.json({ ok: true, settings: result });
  } catch (e) {
    return dbError(e);
  }
}
