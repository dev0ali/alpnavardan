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

/**
 * برچسب «نقش نویسنده» در مقالات/گزارش‌ها — اولویت با «نقش کاربر در گروه»
 * که در پروفایل («پروفایل من») تعریف می‌شود؛ اگر خالی باشد برچسب عمومی
 * می‌نشیند (نه «مدیر سایت» — نقش گروهی مهم‌تر از سطح دسترسی پنل است).
 */
export function authorRoleFor(role: string | undefined, teamRole?: string): string {
  const t = teamRole?.trim();
  if (t) return t;
  if (role === "editor") return "نویسنده";
  return "عضو گروه";
}

export const isPanelRole = (role: string | undefined | null): boolean =>
  role === "admin" || role === "editor";

/** نام کوکی نشست کاربر — httpOnly، مسیر / ، همان دامنه (SameSite=Lax). */
export const SESSION_COOKIE = "cg_session";
