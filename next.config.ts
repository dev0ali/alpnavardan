import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * هدرهای امنیتی — روی همه پاسخ‌ها (صفحات و API) اعمال می‌شوند؛ هم در Docker و
 * هم پشت Caddy. CSP فقط منابع واقعاً استفاده‌شده را مجاز می‌کند: فونت گوگل،
 * کاشی‌های OpenStreetMap، iframe نقشه گوگل و تصاویر data/blob.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self' https:${isDev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // دسترسی از دستگاه‌های دیگر شبکه — بدون این، Next.js 16 درخواست‌های dev
  // (HMR و …) از هر هاست غیر localhost را با 403 می‌بندد و صفحه ناقص می‌ماند
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.16.*.*", "172.17.*.*", "172.18.*.*", "172.19.*.*", "172.20.*.*", "172.21.*.*", "172.22.*.*", "172.23.*.*", "172.24.*.*", "172.25.*.*", "172.26.*.*", "172.27.*.*", "172.28.*.*", "172.29.*.*", "172.30.*.*", "172.31.*.*"],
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
};

export default nextConfig;
