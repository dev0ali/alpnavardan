import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "sonner";
import { SiteProviders } from "@/components/site/providers";
import { getSettings } from "@/lib/settings";
import { SITE_SETTINGS_DEFAULTS, type SiteSettings } from "@/lib/site-settings";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAF7" },
    { media: "(prefers-color-scheme: dark)", color: "#0F140D" },
  ],
  width: "device-width",
  initialScale: 1,
};

/** Static keyword base — brand terms come from settings at request time. */
const BASE_KEYWORDS = [
  "کوهنوردی",
  "صعود قله",
  "دماوند",
  "علم‌کوه",
  "طبیعت‌گردی",
  "گروه کوهنوردی",
  "آموزش کوهنوردی",
  "تور صعود قله",
];

/** SEO metadata — brand, description and domain all come from تنظیمات سایت. */
export async function generateMetadata(): Promise<Metadata> {
  const s: SiteSettings = await getSettings();
  const brand = s.clubName.trim() || SITE_SETTINGS_DEFAULTS.clubName;
  const title = s.seoTitle.trim() || `${brand} | ${s.slogan}`;
  const description = s.seoDescription.trim() || s.shortDescription;
  return {
    metadataBase: new URL(`https://${s.domain.trim() || SITE_SETTINGS_DEFAULTS.domain}`),
    title: {
      default: title,
      template: `%s | ${s.clubShortName.trim() || brand}`,
    },
    description,
    keywords: [brand, s.clubShortName, ...BASE_KEYWORDS],
    authors: [{ name: brand }],
    icons: { icon: s.favicon.trim() || "/favicon.svg" },
    manifest: "/manifest.json",
    openGraph: {
      title,
      description,
      siteName: brand,
      type: "website",
      locale: "fa_IR",
      images: [{ url: "/og-image.png", width: 1344, height: 768, alt: `قله دماوند بالای ابرها — ${brand}` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-image.png"],
    },
    robots: { index: true, follow: true },
  };
}

/** Structured data — Organization + WebSite (fa-IR), from تنظیمات سایت. */
function buildJsonLd(s: SiteSettings) {
  const base = `https://${s.domain.trim() || SITE_SETTINGS_DEFAULTS.domain}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${base}/#org`,
        name: s.clubName,
        alternateName: s.clubShortName,
        url: `${base}/`,
        description: s.shortDescription,
        foundingDate: "2009",
        telephone: s.phone,
        email: s.email,
        address: {
          "@type": "PostalAddress",
          addressCountry: "IR",
          addressLocality: "تهران",
          streetAddress: s.address,
        },
        logo: `${base}${s.logo || "/logo.svg"}`,
      },
      {
        "@type": "WebSite",
        "@id": `${base}/#site`,
        url: `${base}/`,
        name: s.clubName,
        inLanguage: "fa-IR",
        publisher: { "@id": `${base}/#org` },
      },
    ],
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings: SiteSettings = await getSettings();
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* کاشی‌های نقشه مستقیم از مبدأ مرجع (OpenStreetMap) می‌آیند — preconnect
            باعث می‌شود DNS و دست‌دهی TLS از پیش آماده باشد و اولین کاشی
            دیرتر نرسد. */}
        <link rel="preconnect" href="https://tile.openstreetmap.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://tile.openstreetmap.org" />
        {/* فونت‌های فارسی به‌صورت global در root layout لود می‌شوند — قاعدهٔ
            no-page-custom-font مربوط به pages/_document است و اینجا بی‌معناست */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Lalezar&family=Vazirmatn:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-cream text-ink min-h-screen flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildJsonLd(settings)) }}
        />
        <SiteProviders>{children}</SiteProviders>
        <Toaster
          dir="rtl"
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{ style: { fontFamily: "Vazirmatn, sans-serif" } }}
        />
      </body>
    </html>
  );
}
