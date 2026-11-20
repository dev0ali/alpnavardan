/* ── کادر برداشت تصویر هیرو (خواستهٔ صاحب سایت) ──────────────────────────────
 * در پنل، بعد از انتخاب تصویر هیرو، یک کادر مستطیلی هم‌مقیاس با هیروی نمایشی
 * روی تصویر می‌نشیند و مدیر مشخص می‌کند برداشتِ نمایش از کجای تصویر انجام
 * شود. نتیجه به‌صورت «X% Y%» (همان object-position استاندارد CSS) ذخیره
 * می‌شود؛ مزیت: با تغییر هر اندازهٔ هیرو در آینده، همان درصدها بی‌درنگ
 * نسبت جدید را درست پوشش می‌دهند و کادر انتخاب هم از همین ثابت‌ها
 * مقیاس می‌گیرد.
 *
 * این اعداد آینهٔ CSS هیروهای سایت هستند — اگر ارتفاع/نسبت هیرو در سایت
 * تغییر کرد، همین‌جا به‌روز شوند تا کادر پنل هم‌مقیاس بماند:
 *  - هیرو صفحات: عرض کامل صفحه × ارتفاع ثابت ۴۶۰px (کلاس h-[460px])
 *  - هیرو صفحه اصلی: عرض کامل × ارتفاع ۷۲۰px دسکتاپ (min-h-[720px])
 */

/** کادر مرجع هیرو صفحات (عرض/ارتفاع بر حسب پیکسل در نمایشگر مرجع ۱۴۴۰px) */
export const PAGE_HERO_FRAME = { w: 1440, h: 460 } as const;

/** کادر مرجع هیرو صفحه اصلی */
export const HOME_HERO_FRAME = { w: 1440, h: 720 } as const;

/** مقدار پیش‌فرض focus هر هیرو — همان object-position پیش‌فرض نمایش فعلی */
export const PAGE_HERO_FOCUS_DEFAULT = "50% 30%";
export const HOME_HERO_FOCUS_DEFAULT = "50% 50%";

/**
 * نرمال‌سازی مقدار ذخیره‌شدهٔ focus — فقط الگوی معتبر «X% Y%» (۰ تا ۱۰۰)
 * پاس می‌شود؛ هر چیز دیگری (از جمله رشتهٔ خالی) به مقدار پیش‌فرض برمی‌گردد.
 */
export function sanitizeHeroFocus(v: unknown, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const m = v.trim().match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
  if (!m) return fallback;
  const x = Math.min(100, Math.max(0, Number(m[1])));
  const y = Math.min(100, Math.max(0, Number(m[2])));
  return `${x}% ${y}%`;
}

/** اجزای عددی focus — برای نمایش در پنل (null = مقدار پیش‌فرض/بدون کادر) */
export function heroFocusParts(v: string | undefined | null): { x: number; y: number } | null {
  const m = (v ?? "").trim().match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
  if (!m) return null;
  return { x: Number(m[1]), y: Number(m[2]) };
}
