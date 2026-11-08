import { NextRequest, NextResponse } from "next/server";
import { isMaintenance } from "@/lib/maintenance";

/**
 * - حالت تعمیر (هنگام ریستور): صفحات و API عمومی ۵۰۳ برمی‌گردانند؛ پنل مدیریت،
 *   API ادمین و ورود همچنان کار می‌کنند تا مدیر پیشرفت را ببیند.
 * - پنل (/cgpanel و /admin) هدر X-Robots-Tag می‌گیرد تا ایندکس نشود.
 */
const OPEN_PREFIXES = ["/cgpanel", "/admin", "/api/admin", "/api/auth", "/_next"];

const MAINTENANCE_HTML = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>در حال به‌روزرسانی</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:Tahoma,sans-serif;background:#f6f1e7;color:#1f3b2d"><div style="text-align:center;padding:24px"><h1 style="font-size:22px">سایت در حال به‌روزرسانی است</h1><p style="font-size:15px;line-height:1.9">لطفاً چند دقیقه دیگر دوباره مراجعه کنید.</p></div></body></html>`;

function isOpen(pathname: string): boolean {
  if (/\.[a-z0-9]+$/i.test(pathname)) return true;
  return OPEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** ثبت یک‌بارهٔ هر Host — برای تشخیص دامنهٔ واقعی پیش‌نمایش در لاگ سرور */
const seenHosts = new Set<string>();

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const host = req.headers.get("host");
  if (host && !seenHosts.has(host)) {
    seenHosts.add(host);
    console.log(`[proxy-host] ${host}`);
  }

  if (isMaintenance() && !isOpen(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "سایت در حال به‌روزرسانی است. لطفاً بعداً تلاش کنید." },
        { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } }
      );
    }
    return new NextResponse(MAINTENANCE_HTML, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }

  const res = NextResponse.next();
  if (pathname.startsWith("/cgpanel") || pathname.startsWith("/admin")) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
