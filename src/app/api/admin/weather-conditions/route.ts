import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import {
  MAX_WEATHER_LEN,
  WEATHER_CONDITIONS_DEFAULTS,
  WEATHER_CONDITIONS_KEY,
  parseWeatherRegistry,
} from "@/lib/weather-conditions";

export const dynamic = "force-dynamic";

/**
 * شرایط جوی صعود — فهرست قابل ادیت روی Setting (کلید: weatherConditions).
 *  GET            → فهرست کامل (رجیستری ∪ پیش‌فرض‌ها)
 *  POST {items}   → جایگزینی کل فهرست (افزودن/حذف/ترتیب)
 */

async function readRegistry(): Promise<string[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: WEATHER_CONDITIONS_KEY } });
    return row ? parseWeatherRegistry(row.value) : [];
  } catch {
    return [];
  }
}

const readAll = async () => {
  const stored = await readRegistry();
  return stored.length > 0 ? parseWeatherRegistry(JSON.stringify(stored)) || stored : [...WEATHER_CONDITIONS_DEFAULTS];
};

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    const conditions = await readAll();
    return NextResponse.json({ ok: true, conditions });
  } catch (e) {
    console.error("[weather-conditions:GET]", e);
    return apiErr("خطا در خواندن شرایط جوی.", 500);
  }
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { items?: unknown } | null;
    if (!body) return apiErr("بدنه درخواست نامعتبر است.");
    const conditions = Array.isArray(body.items)
      ? parseWeatherRegistry(JSON.stringify(body.items))
      : [];
    if (conditions.length === 0) return apiErr("حداقل یک شرح جوی الزامی است.");
    const value = JSON.stringify(conditions);
    await db.setting.upsert({
      where: { key: WEATHER_CONDITIONS_KEY },
      create: { key: WEATHER_CONDITIONS_KEY, value },
      update: { value },
    });
    await logAudit("مدیر", "update", "شرایط جوی صعود", "", "فهرست شرایط جوی به‌روزرسانی شد");
    return NextResponse.json({ ok: true, conditions });
  } catch (e) {
    console.error("[weather-conditions:POST]", e);
    return apiErr("خطا در ذخیره‌سازی شرایط جوی.", 500);
  }
}
