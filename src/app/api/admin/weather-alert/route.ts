import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr, apiOk, dbError } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { getWeatherAlertConfig, saveWeatherAlertConfig, type WeatherAlertConfig } from "@/lib/weather-alert";

export const dynamic = "force-dynamic";

/**
 * پیکربندی «سامانه اعلام وضعیت هشدار» (تنظیمات ← هواشناسی).
 *
 * - GET /api/admin/weather-alert → { config }
 * - PUT /api/admin/weather-alert → بدنه: { enabled, windKmh, rainEnabled, rainMm }
 *   سوییچ خاموش/روشن + آستانهٔ باد (km/h) + آستانهٔ بارش (mm، با سوییچ جدا).
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, config: await getWeatherAlertConfig() });
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<WeatherAlertConfig> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");
  const wind = Number(body.windKmh);
  const rain = Number(body.rainMm);
  if (!Number.isFinite(wind) || wind < 1 || wind > 150) return apiErr("آستانهٔ باد باید عددی بین ۱ تا ۱۵۰ کیلومتر بر ساعت باشد.");
  if (!Number.isFinite(rain) || rain < 1 || rain > 200) return apiErr("آستانهٔ بارش باید عددی بین ۱ تا ۲۰۰ میلی‌متر باشد.");

  try {
    const cfg = await saveWeatherAlertConfig({
      enabled: body.enabled === true,
      windKmh: Math.round(wind),
      rainEnabled: body.rainEnabled !== false,
      rainMm: Math.round(rain),
    });
    await logAudit(
      "مدیر",
      "update",
      "تنظیمات",
      "weather-alert",
      `سامانه هشدار: ${cfg.enabled ? "روشن" : "خاموش"} — باد ${cfg.windKmh}km/h${cfg.rainEnabled ? `، بارش ${cfg.rainMm}mm` : ""}`
    );
    return apiOk({ config: cfg });
  } catch (e) {
    return dbError(e);
  }
}
