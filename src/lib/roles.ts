/**
 * نقش‌های پنل مدیریت — مشترک بین سرور و کلاینت (بدون وابستگی به next/server).
 *
 * admin  → دسترسی کامل پنل، مدیریت کاربران، تنظیمات سایت و گزارش فعالیت‌ها
 * editor → دسترسی محتوایی پنل (بدون کاربران/تنظیمات/گزارش فعالیت‌ها)
 * member → کاربر عادی سایت، بدون دسترسی به پنل
 */
export type PanelRole = "admin" | "editor" | "member";

export const PANEL_ROLES: PanelRole[] = ["admin", "editor", "member"];

export const ROLE_FA: Record<PanelRole, string> = {
  admin: "مدیر",
  editor: "ویرایشگر",
  member: "عضو عادی",
};

/** برچسب «نقش نویسنده» در مقالات/گزارش‌ها/برنامه‌ها — از نقش حساب کاربری. */
export function authorRoleFor(role: string | undefined): string {
  if (role === "admin") return "مدیر سایت";
  if (role === "editor") return "نویسنده";
  return "عضو تیم محتوا";
}

export const isPanelRole = (role: string | undefined | null): boolean =>
  role === "admin" || role === "editor";

/** نام کوکی نشست کاربر — httpOnly، مسیر / ، همان دامنه (SameSite=Lax). */
export const SESSION_COOKIE = "cg_session";
