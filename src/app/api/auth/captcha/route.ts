import { NextRequest, NextResponse } from "next/server";
import { issueCaptcha } from "@/lib/captcha";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/captcha — صدور چالش تصویری (SVG + توکن امضاشدهٔ تک‌مصرف).
 * سقف سبک ضد فارمینگ چالش: ۳۰ عدد در دقیقه برای هر IP.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`captcha:${ip}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "درخواست‌های زیاد؛ لحظاتی دیگر تلاش کنید." },
      { status: 429 }
    );
  }
  const c = issueCaptcha();
  return NextResponse.json({ ok: true, token: c.token, svg: c.svg, expiresInSec: c.expiresInSec });
}
