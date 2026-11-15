import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiOk } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { clearForecastCaches, getForecastStats } from "@/lib/mountain-forecast";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/weather-cache — پاک‌کردن دستی همهٔ کش‌های کرولر
 * mountain-forecast (دکمهٔ پنل: تنظیمات ← هواشناسی ← نمایش آب و هوا).
 *
 * فقط کش درون‌حافظه‌ای را خالی می‌کند — فراخوانِ بعدیِ هر قله کرول تازه انجام
 * می‌دهد و چیدمانِ ستون‌های جدول دقیقاً مثل منبع (مثلاً حذفِ ستونِ «صبح» امروز
 * بعد از گذشت صبح) به‌روز می‌شود.
 */
export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const cleared = clearForecastCaches();
  const stats = getForecastStats();
  await logAudit("مدیر", "update", "تنظیمات", "weather-cache", `پاک‌کردن دستی کش کرولر — ${cleared} ورودی`);
  return apiOk({ cleared, stats });
}
