import type { NextRequest } from "next/server";

/**
 * استخراج IP واقعی کلاینت — برای محدودسازی نرخ، شمارش خطا و بن موقت.
 *
 * ترتیب: اولین ورودی x-forwarded-for (وقتی پشت پروکسی/گیت‌وی هستیم، همان
 * IP واقعی کاربر است) وگرنه x-real-ip. پورت و پیشوند IPv6-mapped (‎::ffff:‎)
 * پاک می‌شود. اگر هیچ‌کدام نبود، "unknown" برمی‌گردد (محدودیت‌ها روی کلید
 * unknown اعمال می‌شوند — بهتر از بی‌دفاع ماندن).
 *
 * ⚠ جعل‌پذیری XFF و پیکربندی hop معتبر:
 * هدر x-forwarded-for توسط هر لایهٔ پروکسی به «چپِ» مقدار قبلی اضافه
 * می‌شود؛ کلاینت می‌تواند مقدار اول را جعل کند. اگر استقرار دقیقاً N لایه
 * پروکسیِ مورداعتماد جلوی سرور دارد، با env «ALP_TRUSTED_PROXY_HOPS=N»
 * IP از «N-اُمین ورودی از راست» خوانده می‌شود (N=1 یعنی آخرین مقداری که
 * فقط پروکسی خودتان افزوده). پیش‌فرض 0 = همان رفتار قبلی (اولین ورودی) —
 * یعنی ست نکردن env هیچ رفتاری را تغییر نمی‌دهد.
 *
 * استقرار فعلی (پیش‌نمایش space-z): یک لایه گیت‌وی معتبر جلوی Next است؛
 * توصیه: ALP_TRUSTED_PROXY_HOPS=1 تا IP جعل‌شده از کلاینت نادیده گرفته شود.
 *
 * تذکر استقرار: اگر سرور مستقیم به اینترنت وصل است و پروکسی ندارید، همین
 * منطق درست کار می‌کند. اگر چند لایه پروکسی دارید، مطمئن شوید فقط پروکسیِ
 * مورداعتماد شما هدر را ست می‌کند، وگرنه مهاجم با جعل هدر از بن فرار می‌کند.
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    // hop معتبر: 0 (پیش‌فرض) = اولین ورودی؛ N≥1 = N-اُمین ورودی از راست
    const hops = Number(process.env.ALP_TRUSTED_PROXY_HOPS);
    const idx =
      Number.isFinite(hops) && hops >= 1 ? Math.max(0, parts.length - Math.floor(hops)) : 0;
    const picked = parts[Math.min(idx, parts.length - 1)];
    if (picked) return cleanIp(picked);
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
