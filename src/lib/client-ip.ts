import type { NextRequest } from "next/server";

/**
 * استخراج IP واقعی کلاینت — برای محدودسازی نرخ، شمارش خطا و بن موقت.
 *
 * ترتیب: اولین ورودی x-forwarded-for (وقتی پشت پروکسی/گیت‌وی هستیم، همان
 * IP واقعی کاربر است) وگرنه x-real-ip. پورت و پیشوند IPv6-mapped (‎::ffff:‎)
 * پاک می‌شود. اگر هیچ‌کدام نبود، "unknown" برمی‌گردد (محدودیت‌ها روی کلید
 * unknown اعمال می‌شوند — بهتر از بی‌دفاع ماندن).
 *
 * تذکر استقرار: اگر سرور مستقیم به اینترنت وصل است و پروکسی ندارید، همین
 * منطق درست کار می‌کند. اگر چند لایه پروکسی دارید، مطمئن شوید فقط پروکسیِ
 * مورداعتماد شما هدر را ست می‌کند، وگرنه مهاجم با جعل هدر از بن فرار می‌کند.
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim() ?? "";
    if (first) return cleanIp(first);
  }
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return cleanIp(real);
  return "unknown";
}

function cleanIp(raw: string): string {
  let ip = raw.trim();
  // IPv6-mapped IPv4 (‎::ffff:1.2.3.4‎) → همان IPv4
  if (ip.startsWith("::ffff:")) ip = ip.slice("::ffff:".length);
  // جدا کردن پورت (1.2.3.4:5678 یا [::1]:5678)
  const bracket = ip.match(/^\[(.+)]:\d+$/);
  if (bracket) return bracket[1];
  const parts = ip.split(":");
  if (parts.length === 2 && /^\d+$/.test(parts[1]) && parts[0].includes(".")) {
    return parts[0];
  }
  return ip || "unknown";
}
