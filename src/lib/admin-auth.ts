/**
 * پیکربندی حساب مدیر اصلی.
 *
 * امنیتی (P0):
 * - هیچ رمز/secret پیش‌فرضی در کد وجود ندارد (hard-coded fallback حذف شد).
 * - ADMIN_PASSWORD فقط از environment خوانده می‌شود و «فقط» هنگام ساخته‌شدنِ
 *   اولیهٔ حساب ادمین (ensureAdminUser در src/lib/auth.ts) استفاده می‌شود؛
 *   اگر حساب ادمین از قبل موجود باشد، این مقدار نادیده گرفته می‌شود و هرگز
 *   رمز موجود را بازنویسی نمی‌کند.
 * - مسیر احراز هویت مبتنی بر هدر secret («x-admin-key») به‌طور کامل حذف شده
 *   است؛ تنها راه دسترسی ادمین، نشست واقعی کاربر (کوکی cg_session یا توکن
 *   Bearer امضاشده) با نقش admin در دیتابیس است.
 */

/** ایمیل حساب مدیر اصلی — شناسهٔ حساب است (نه رمز) و برای یافتن/ساختن حساب به‌کار می‌رود. */
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL?.trim() || "arminkooh@alpnavardan.ir";

/** Display name of the site manager shown inside the admin panel. */
export const ADMIN_MANAGER_NAME = "سید آرمین دریاباری";

/**
 * رمز اولیهٔ حساب مدیر — فقط از environment، بدون هیچ مقدار پیش‌فرض.
 * رشتهٔ خالی یعنی «تنظیم نشده»؛ در این حالت اگر حساب ادمین هنوز ساخته نشده
 * باشد، ensureAdminUser با خطای واضح شکست می‌خورد (هیچ حسابی با رمز پیش‌فرض
 * ساخته نمی‌شود). این مقدار هرگز لاگ/بر‌نگشت/ذخیره در کد نمی‌شود.
 */
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD?.trim() ?? "";
