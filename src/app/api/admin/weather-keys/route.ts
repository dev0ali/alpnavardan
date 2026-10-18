import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardAdmin, apiErr, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

/**
 * Admin-only weather provider credentials (OpenWeatherMap API key,
 * MeteoSource API key). NEVER exposed publicly — /api/settings
 * only merges whitelisted SiteSettings keys.
 */
const KEYS = ["weatherOwmKey", "weatherMsKey"] as const;

export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  try {
    const rows = await db.setting.findMany({ where: { key: { in: [...KEYS] } } });
    const out: Record<string, string> = {};
    for (const k of KEYS) out[k] = rows.find((r) => r.key === k)?.value ?? "";
    // رمزها را کامل برنگردان — فقط «ثبت شده / نشده» + ۴ رقم آخر برای تشخیص
    return NextResponse.json({
      ok: true,
      keys: {
        weatherOwmKey: out.weatherOwmKey
          ? { set: true, hint: `…${out.weatherOwmKey.slice(-4)}` }
          : { set: false, hint: "" },
        weatherMsKey: out.weatherMsKey
          ? { set: true, hint: `…${out.weatherMsKey.slice(-4)}` }
          : { set: false, hint: "" },
      },
    });
  } catch (e) {
    return dbError(e);
  }
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return apiErr("بدنه درخواست نامعتبر است.");
  const ops = KEYS.filter((k) => typeof body[k] === "string").map((k) =>
    db.setting.upsert({
      where: { key: k },
      update: { value: String(body[k]), updatedAt: new Date() },
      create: { key: k, value: String(body[k]) },
    })
  );
  if (ops.length === 0) return apiErr("کلیدی برای ذخیره ارسال نشده است.");
  try {
    await db.$transaction(ops);
    await logAudit("مدیر", "update", "آب‌وهوا", "weather-keys", "به‌روزرسانی کلیدهای ارائه‌دهنده");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return dbError(e);
  }
}
