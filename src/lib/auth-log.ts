import { db } from "@/lib/db";

/**
 * لاگ تلاش‌های ورود/ثبت‌نام — موفق و ناموفق، از پنل ورود/ثبت‌نام سایت.
 * خواستهٔ کاربر: هر تلاش (موفق/ناموفق) با شناسهٔ تلاش‌شده، علت، IP کلاینت و
 * تاریخ ثبت شود. ثبت هرگز جریان اصلی احراز هویت را نمی‌شکند (try/catch).
 */
export async function logAuthAttempt(entry: {
  event:
    | "login"
    | "register"
    | "register-code"
    | "otp-request"
    | "otp-verify"
    | "totp-setup"
    | "totp-confirm"
    | "totp-disable"
    | "login-2fa"
    | "2fa-enable"
    | "2fa-disable"
    | "password-reset"
    | "session-revoke";
  /** روش تلاش — password | otp | totp | … */
  method?: string;
  /** شناسهٔ تلاش‌شده (شماره موبایل یا ایمیل) — اگر کاربر چیزی وارد نکرده خالی */
  username?: string;
  success: boolean;
  /** علت شکست یا توضیح کوتاه موفقیت */
  reason?: string;
  ip?: string;
  userAgent?: string;
  /** نقش حساب در موفقیت — member | editor | admin */
  role?: string;
}): Promise<void> {
  try {
    await db.authLog.create({
      data: {
        event: entry.event,
        method: (entry.method ?? "").slice(0, 40),
        username: (entry.username ?? "").trim().slice(0, 200),
        success: entry.success,
        reason: (entry.reason ?? "").slice(0, 300),
        ip: (entry.ip ?? "").slice(0, 60),
        userAgent: (entry.userAgent ?? "").slice(0, 250),
        role: (entry.role ?? "").slice(0, 40),
      },
    });
  } catch (e) {
    console.error("[auth-log]", e);
  }
}
