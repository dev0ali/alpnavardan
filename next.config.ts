import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  devIndicators: false,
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
    remotePatterns: [
      { protocol: "https", hostname: "z-cdn.chatglm.cn" },
      { protocol: "https", hostname: "sfile.chatglm.cn" },
    ],
  },
};

export default nextConfig;
