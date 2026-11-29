import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * هدرهای امنیتی — روی همه پاسخ‌ها (صفحات و API) اعمال می‌شوند؛ هم در Docker و
 * هم پشت Caddy. CSP فقط منابع واقعاً استفاده‌شده را مجاز می‌کند: فونت‌های self-host،
 * کاشی‌های OpenStreetMap، iframe نقشه گوگل و تصاویر data/blob.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self' https:${isDev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // گواهی https دامنهٔ پیش‌نمایش در لایهٔ پلتفرم خراب است؛ HSTS مرورگر را به‌صورت قطعی روی https قفل می‌کرد.
  // max-age=0 موجودیت ذخیره‌شدهٔ قبلی را در مرورگر پاک می‌کند تا دست‌کم انتخاب http ممکن بماند.
  { key: "Strict-Transport-Security", value: "max-age=0" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  devIndicators: false,
  // فایل‌واتچر Turbopack (inotify) روی فایل‌سیستم کانتینرِ سندباکس گاهی در
  // حلقهٔ بیمارگرد می‌افتد: بدون هیچ تغییر فایلی در پروژه، نخ اصلیِ پروسه
  // ۱۰۰٪ CPU در حالت kernel می‌سوزاند (stime بالا، utime صفر)، صف futex پر
  // می‌شود و سرور حتی به درخواست HTTP ساده هم پاسخ نمی‌دهد — سایت تا
  // ری‌استارت «متوقف» به نظر می‌رسد. راه‌حل استاندارد محیط‌های کانتینری:
  // کنارگذاشتن inotify و رفتن به polling با بازهٔ ۵ ثانیه (تأخیر HMR
  // ناچیز است و CPU در حالت کاربرِ عادی می‌ماند). فقط روی dev اثر دارد.
  watchOptions: {
    pollIntervalMs: 5000,
  },
  experimental: {
    // فایل ریستور بکاپ (.alpbak) ممکن است از حد پیش‌فرض ۱۰ مگابایت بزرگتر باشد
    proxyClientMaxBodySize: "300mb",
    // Next 16 بهطور پیشفرض «MCP سرور Dev» را فعال میکند. در این حالت هر پیام
    // کنسول مرورگر (مثلاً هشدار React DevTools) در هر بار لود صفحه به فایل
    // .next/dev/logs/next-development.log نوشته میشود. Turbopack این نوشتنها را
    // تغییر فایل در درخت پروژه میبیند، پیام restart روی HMR میفرستد، مرورگر
    // ریلود کامل میکند و دوباره لاگ نوشته میشود — حلقهٔ بیپایان رفرش.
    // غیرفعالکردن آن (همراه با انتقال لاگهای استارت به بیرون پروژه) چرخه را
    // قطع میکند. روی سرور Production اثری ندارد.
    mcpServer: false,
  },
  async headers() {
    // هدرهای امنیتی روی همهٔ پاسخ‌ها؛ قواعد زیر برای ثبات و سرعتِ رفرش‌ها:
    // فایل‌های آپلودشده و استاتیک سایت مدت‌زند در مرورگر می‌مانند تا هر رفرش
    // باعث درخواست مجددِ ده‌ها تصویر از سرور (و افت تصادفی بعضی‌ها) نشود.
    const cacheHeaders = [
      { source: "/uploads/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      { source: "/uploads/tracks/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      // آواتارها نام تصادفیِ هر بارگذاری دارند → URL تغییر کند یعنی فایل جدید؛
      // کش بلند (۳۰ روز) امن است و رفرش‌ها تصویر پروفایل را دوباره نمی‌گیرند.
      { source: "/uploads/avatars/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
      // مدارک کاربران از public حذف شده‌اند و فقط از مسیر احراز هویت‌شدهٔ
      // /api/auth/docs/[name] با Cache-Control خصوصی سرو می‌شوند — کش عمومی ندارند.
      { source: "/images/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
      { source: "/icons/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
      { source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
      { source: "/og-image.png", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      { source: "/logo.svg", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      { source: "/favicon.svg", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    ];
    return [{ source: "/:path*", headers: securityHeaders }, ...cacheHeaders];
  },
  // دسترسی از دستگاه‌های دیگر شبکه — بدون این، Next.js 16 درخواست‌های dev
  // (HMR و …) از هر هاست غیر localhost را با 403 می‌بندد و صفحه ناقص می‌ماند.
  // نکته: «127.0.0.1» با «localhost» یکی حساب نمی‌شود؛ اگر در allowedDevOrigins
  // نباشد، WebSocket مربوط به HMR رد می‌شود و صفحه مدام رفرش می‌شود.
  allowedDevOrigins: ["127.0.0.1", "10.*.*.*", "192.168.*.*", "172.16.*.*", "172.17.*.*", "172.18.*.*", "172.19.*.*", "172.20.*.*", "172.21.*.*", "172.22.*.*", "172.23.*.*", "172.24.*.*", "172.25.*.*", "172.26.*.*", "172.27.*.*", "172.28.*.*", "172.29.*.*", "172.30.*.*", "172.31.*.*"],
  async rewrites() {
    // Single-page app: any unmatched path serves «/» so clean URLs
    // (/programs/damavand-south…) survive hard reloads and bookmarks.
    // NOTE: must stay in `fallback` (runs AFTER dynamic routes) — in
    // `afterFiles` it shadows every dynamic API route ([slug]) and the
    // app shell HTML would be returned instead of JSON.
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [{ source: "/:path*", destination: "/" }],
    };
  },
  images: {
    // تصاویر مستقیم و بدون بهینه‌سروِ پروکسی سرو می‌شوند —
    // یعنی بدون پیشوند /_next/image در آدرس‌ها. همه تصاویر لوکال‌اند (public/cdn).
    unoptimized: true,
  },
  // کاهش حجم بستهٔ استقرار — بدون این‌ها خروجی standalone به ~۲۳۰مگ و
  // tar.gz استقرار به ~۱۰۱مگ می‌رسد که ممکن است از سقف آپلود پلتفرم بزرگ‌تر باشد.
  // حذف‌شده‌ها فقط «ردیابیِ» زمان build هستند و هیچکدام در اجرا خوانده نمی‌شوند:
  // - download/ و skills/: آرتیفکت سورس/اسکیل — در اجرا لازم نیست
  // - src/: سورس کامپایل‌شده در .next هست؛ نسخهٔ خام فقط برای sourcemap ردیابی می‌شود
  // - sharp ورژن musl (آلپاین): محیط استقرار debian/glibc است — فقط linux-x64 لازم است
  // - runtimeهای wasm و edge پرایزما: پروژه sqlite با library engine است؛
  //   فایل‌های wasm-base64 مربوط به postgres/mysql/cockroach/sqlserver و
  //   موتور wasm مرزی هرگز در سرور نودی لود نمی‌شوند.
  outputFileTracingExcludes: {
    "*": [
      "./download/**/*",
      "./skills/**/*",
      "./src/**/*",
      "./mini-services/**/*",
      "node_modules/@img/sharp-libvips-linuxmusl-*/**/*",
      "node_modules/@img/sharp-linuxmusl-*/**/*",
      "node_modules/@prisma/client/runtime/*wasm*",
      "node_modules/@prisma/client/runtime/edge*",
      "node_modules/.prisma/client/*wasm*",
    ],
  },
};

export default nextConfig;

