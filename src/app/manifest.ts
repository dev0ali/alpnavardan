import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/settings";
import { SITE_SETTINGS_DEFAULTS } from "@/lib/site-settings";

/**
 * مانیفست PWA — داینامیک از «تنظیمات سایت» ساخته می‌شود تا نام/توضیح برنامهٔ
 * نصب‌شدنی (Add to Home Screen) همیشه با نام فعلی گروه (آلپ نوردان تهران)
 * هم‌گام بماند. نسخهٔ ثابت قدیمی public/manifest.json حذف شد — نام قالب
 * «همراه کوه» در آنجا مانده بود و پس از نصب، اسم اشتباه نشان می‌داد.
 */
export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = await getSettings();
  const name = s.clubName.trim() || SITE_SETTINGS_DEFAULTS.clubName;
  const shortName = s.clubShortName.trim() || name;
  const description = s.seoDescription.trim() || SITE_SETTINGS_DEFAULTS.seoDescription;

  // آیکون‌ها — لوگوی سفارشی سایت (اگر مسیر داخلی باشد) + آیکون‌های پایه؛ بدون تکرار
  const icons: NonNullable<MetadataRoute.Manifest["icons"]> = [];
  const logo = s.logo.trim();
  if (logo.startsWith("/") && !logo.startsWith("//")) {
    icons.push({ src: logo, sizes: "any", purpose: "any" });
  }
  const BASE_ICONS: { src: string; sizes: string; type: string; purpose: "any" | "maskable" }[] = [
    { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    { src: "/logo.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
  ];
  for (const base of BASE_ICONS) {
    if (!icons.some((i) => i.src === base.src)) icons.push(base);
  }

  return {
    name,
    short_name: shortName,
    description,
    lang: "fa",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#FAFAF7",
    theme_color: "#2D5016",
    icons,
  };
}
