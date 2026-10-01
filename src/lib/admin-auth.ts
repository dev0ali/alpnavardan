import type { NextRequest } from "next/server";

/**
 * Admin CMS shared secret. The client stores it (zustand persist «hk-admin»)
 * and echoes it on every admin request via the «x-admin-key» header.
 */
export const ADMIN_TOKEN = process.env.ADMIN_PASSWORD ?? "alpnavardan-1404";

/**
 * Admin panel login credentials (user request): ورود با یوزر «admin» و همان
 * رمز عبور ادمینی که قبلاً وجود داشت.
 */
export const ADMIN_USERNAME = process.env.ADMIN_USERNAME ?? "admin";

/** Display name of the site manager shown inside the admin panel. */
export const ADMIN_MANAGER_NAME = "سید آرمین دریاباری";

/** Header check for every admin API route (login route included as the issuer). */
export function isAdmin(req: NextRequest): boolean {
  return req.headers.get("x-admin-key") === ADMIN_TOKEN;
}
