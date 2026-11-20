import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger, safeErr } from "@/lib/logger";
import { METRIC_STARTED_AT } from "@/lib/metrics";

export const dynamic = "force-dynamic";

const log = logger("health");

/**
 * GET /api/health — بررسی سلامت عمومی (عمومی و بدون احراز هویت).
 *
 * فقط حداقل اطلاعات: زنده‌بودن برنامه، دسترسی دیتابیس و uptime.
 * هیچ جزئیات حساسی (مسیر فایل، نسخه، آمار داخلی، وضعیت بکاپ…) اینجا
 * افشا نمی‌شود — نسخهٔ کامل در /api/admin/health با احراز هویت پنل است.
 * پاسخ کش نمی‌شود.
 */
export async function GET() {
  let dbOk = false;
  try {
    await db.$queryRawUnsafe("SELECT 1");
    dbOk = true;
  } catch (e) {
    log.error("health-db-down", { err: safeErr(e) });
  }

  if (!dbOk) {
    return NextResponse.json(
      { ok: false, db: "down" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      db: "up",
      uptimeSec: Math.floor((Date.now() - METRIC_STARTED_AT.getTime()) / 1000),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
