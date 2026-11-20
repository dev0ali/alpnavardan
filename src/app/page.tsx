import AppShell from "@/components/site/app-shell";

/**
 * صفحهٔ اصلی — پوستهٔ سایت (AppShell) را رندر می‌کند. مسیرهای SSR محتوا
 * (برنامه/گزارش/مقاله/صفحه) همان AppShell را با متادیتای اختصاصی رندر
 * می‌کنند تا رفتار ناوبری یکسان بماند.
 */
export default function Page() {
  return <AppShell />;
}
