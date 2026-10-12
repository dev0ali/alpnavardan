import { NextRequest, NextResponse } from "next/server";

/**
 * پنل مدیریت (/cgpanel و مسیر قدیمی /admin) در موتورهای جستجو ایندکس نشود —
 * هدر X-Robots-Tag سمت سرور اعمال می‌شود (پشتیبانی رسمی Google) و در صفحه هم
 * متای noindex توسط SPA رندر می‌شود.
 */
export function middleware(req: NextRequest) {
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/cgpanel", "/cgpanel/:path*", "/admin", "/admin/:path*"],
};
