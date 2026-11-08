import { notFound, permanentRedirect } from "next/navigation";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { findRedirect } from "@/lib/slug-redirect";
import AppShell from "@/components/site/app-shell";

export const dynamic = "force-dynamic";

/**
 * مسیرهای چندسگمنتی خارج از مسیرهای واقعی محتوا — فقط جزئیات قله‌ها
 * (peaks/[name] که داده‌اش کلاینت‌ساید خوانده می‌شود) پوستهٔ سایت را
 * می‌گیرند؛ هر نشانی ناشناختهٔ دیگر (مثل /foo/bar) کد وضعیت ۴۰۴ واقعی
 * برمی‌گرداند، نه صفحهٔ اصلی با محتوای ناهمخوان.
 */
export default async function MultiSegmentPage({ params }: { params: Promise<{ rest: string[] }> }) {
  const { rest } = await params;
  const [first, second, ...more] = rest;
  // جزئیات قله — نمای کلاینت‌ساید؛ نامعتبر بودن قله در همان نما ۴۰۴ نمایشی می‌دهد
  if (first === "peaks" && !!second && more.length === 0) {
    // نام قدیمی قله (تغییرکرده) → ریدایرکت دائمی به نام جدید — نه ۴۰۴
    const to = await findRedirect("peak", decodePathSegment(second));
    if (to) permanentRedirect(`/peaks/${encodePathSegment(to)}`);
    return <AppShell initialPath={`/${first}/${second}`} />;
  }
  notFound();
}
