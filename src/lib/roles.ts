/**
 * نقش‌های حساب کاربری — مشترک بین سرور و کلاینت (بدون وابستگی به next/server).
 *
 * چهار دسته کاربر سایت:
 * admin   → ادمین (خودش هم عضو ویژه است) — دسترسی کامل پنل، کاربران، تنظیمات و گزارش‌ها
 * editor  → ویرایشگر (خودش هم عضو ویژه است) — دسترسی محتوایی پنل (بدون کاربران/تنظیمات/گزارش‌ها)
 * special → عضو ویژه — کاربر عادی سایت با عضویت ویژه؛ بدون دسترسی به پنل
 * member  → کاربر — حساب عادی سایت، بدون دسترسی به پنل
 *
 * «اعضای ویژهٔ سایت» = admin + editor + special (برای مخاطب اعلان‌ها).
 */
export type PanelRole = "admin" | "editor" | "special" | "member";

export const PANEL_ROLES: PanelRole[] = ["admin", "editor", "special", "member"];

export const ROLE_FA: Record<PanelRole, string> = {
  admin: "مدیر",
  editor: "ویرایشگر",
  special: "عضو ویژه",
  member: "کاربر",
};

/** آیا این نقش، «عضو ویژه» هم هست؟ (ادمین و ویرایشگر ذاتاً عضو ویژه‌اند) */
export const isSpecialMember = (role: string | undefined | null): boolean =>
  role === "admin" || role === "editor" || role === "special";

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
