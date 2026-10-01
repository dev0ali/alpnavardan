import type { NextRequest } from "next/server";

/**
 * Admin CMS shared secret — legacy ops fallback. The primary gate is now the
 * user session (src/lib/auth.ts, cookie «cg_session»); this key still unlocks
 * admin APIs for scripts/ops via the «x-admin-key» header.
 */
export const ADMIN_TOKEN = process.env.ADMIN_PASSWORD ?? "alpnavardan-1404";

/**
 * حساب مدیر اصلی — ورود از صفحه ورود/ثبت‌نام سایت با همین ایمیل و رمز عبور
 * ادمینی (ADMIN_PASSWORD). حساب در اولین فراخوانی لاگین/ثبت‌نام ساخته می‌شود.
 */
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "arminkooh@alpnavardan.ir";

/** Display name of the site manager shown inside the admin panel. */
export const ADMIN_MANAGER_NAME = "سید آرمین دریاباری";

/** Legacy shared-secret header check (ops/scripts fallback → نقش admin). */
export function isAdmin(req: NextRequest): boolean {
  return req.headers.get("x-admin-key") === ADMIN_TOKEN;
}
