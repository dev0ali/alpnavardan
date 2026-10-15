import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  devIndicators: false,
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
