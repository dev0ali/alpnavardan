import { NextResponse } from "next/server";
import { getBotMasked } from "@/lib/bot-settings";

export const dynamic = "force-dynamic";

/**
 * GET /api/bots/status — وضعیت عمومی ربات‌های پیام‌رسان سایت برای بخش
 * «دسترسی به ربات تلگرام و بله» در پروفایل کاربر.
 *
 * فقط پرچم‌های غیرحساس برمی‌گرداند (فعال بودن + ثبت‌بودن توکن)؛ توکن هرگز
 * به مرورگر برنمی‌گردد.
 */
export async function GET() {
  try {
    const bots = await getBotMasked();
    return NextResponse.json({
      ok: true,
      bots: {
        telegram: { enabled: bots.telegram.enabled, hasToken: bots.telegram.hasToken },
        bale: { enabled: bots.bale.enabled, hasToken: bots.bale.hasToken },
      },
    });
  } catch {
    return NextResponse.json({ ok: false, bots: null }, { status: 500 });
  }
}
