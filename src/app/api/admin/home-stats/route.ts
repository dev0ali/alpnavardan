import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { HOME_STATS_SETTING_KEY, sanitizeHomeStats } from "@/lib/home-config";

export const dynamic = "force-dynamic";

/** Read the stats-band row (null = unconfigured → live defaults). */
export async function readHomeStats() {
  const row = await db.setting.findUnique({ where: { key: HOME_STATS_SETTING_KEY } });
  if (!row?.value) return null;
  try {
    return sanitizeHomeStats(JSON.parse(row.value));
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ ok: true, stats: await readHomeStats() });
  } catch (e) {
    return dbError(e);
  }
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as unknown;
  const stats = sanitizeHomeStats(body);
  if (!stats) return apiErr("تنظیمات نوار شمارنده نامعتبر است.");
  try {
    const value = JSON.stringify(stats);
    await db.setting.upsert({
      where: { key: HOME_STATS_SETTING_KEY },
      update: { value },
      create: { key: HOME_STATS_SETTING_KEY, value },
    });
    await logAudit("مدیر", "update", "نوار شمارنده", "home-stats", "ذخیره نوار شمارنده صفحه اصلی");
    return NextResponse.json({ ok: true, stats });
  } catch (e) {
    return dbError(e);
  }
}
