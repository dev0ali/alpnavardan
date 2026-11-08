"use client";

import { useEffect } from "react";
import { formatSeoTitle } from "@/lib/site-settings";
import { useSettings } from "@/lib/use-settings";

/**
 * usePageTitle — عنوان تب مرورگر برای هر صفحه، بر اساس قالب «عنوان نمایشی سایت»
 * که مدیر از پنل (تنظیمات سایت ← SEO) انتخاب می‌کند — خواستهٔ کاربر:
 *   «{نام کامل گروه} | {عنوان صفحه}»، «{عنوان صفحه} | {نام کامل گروه}»،
 *   «{عنوان صفحه}» و همین سه حالت با نام کوتاه گروه.
 * نام گروه (کامل/کوتاه) از تب «هویت برند» تنظیمات سایت می‌آید تا با هویت برند
 * همیشه هم‌خوان بماند؛ عنوان صفحه:
 *   - صفحات اصلی ثابت → عنوان هیروی همان صفحه (قابل ویرایش از «هیرو صفحات» پنل)
 *   - صفحات فرعی (جزئیات برنامه/قله/گزارش/مقاله) → عنوان واقعی محتوا، و تا
 *     رسیدن داده، همان slug مسیر
 *   - رشتهٔ خالی (صفحهٔ اصلی) → «{نام گروه} | {شعار}» طبق همان قالب
 */
export function usePageTitle(pageTitle: string) {
  const settings = useSettings();
  const t = pageTitle.trim();
  useEffect(() => {
    document.title = formatSeoTitle(settings, t);
  }, [settings, t]);
}
