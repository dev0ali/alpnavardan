import path from "node:path";
import fs from "node:fs";

/**
 * پوشهٔ دادهٔ پایدار سایت — همان جایی که دیتابیس SQLite زندگی می‌کند.
 *
 * چرا لازم است؟ در استقرار، سرور از داخل «next-service-dist» یا «.next/standalone» اجرا می‌شود اما
 * دیتابیس در «db» قرار دارد؛ یعنی process.cwd() با محل واقعی
 * داده‌ها یکی نیست. هر فایل پایداری که نسبت به cwd ساخته شود (رمز نشست، مدارک
 * کاربران) بین ری‌استارت‌ها گم می‌شود یا از volume جدا می‌افتد.
 *
 * اولویت resolve:
 *   1. env «DATA_DIR» (تنظیم صریح)
 *   2. شاخهٔ فایل «DATABASE_URL» با الگوی file: (مطلق یا نسبی به cwd) در صورت وجود
 *   3. مسیرهای کاندیدای استاندارد (cwd/db، ../db، /app/applet/db، /app/db)
 */
export function dataDir(): string {
  const env = process.env.DATA_DIR?.trim();
  if (env) return env;

  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (url.startsWith("file:")) {
    const p = url.slice("file:".length).split("?")[0];
    if (p) {
      const abs = path.isAbsolute(p) ? p : path.resolve(/*turbopackIgnore: true*/ process.cwd(), p);
      const dir = path.dirname(abs);
      if (fs.existsSync(/*turbopackIgnore: true*/ dir)) {
        return dir;
      }
    }
  }

  for (const candidate of [
    path.join(process.cwd(), "db"),
    path.resolve(process.cwd(), "../db"),
    path.join(process.cwd(), ".next/standalone/db"),
    "/app/applet/db",
    "/app/db",
  ]) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate;
    }
  }

  return path.join(process.cwd(), "db");
}

/**
 * پوشهٔ خصوصی مدارک کاربران — «uploads/docs» داخل پوشهٔ داده، نه داخل public.
 * فایل‌های این پوشه هرگز استاتیک سرو نمی‌شوند و فقط از مسیر احراز هویت‌شدهٔ
 * «/api/auth/docs/[name]» (مالک مدرک یا نقش پنل) قابل دریافت‌اند.
 */
export function docsDir(): string {
  return path.join(dataDir(), "uploads", "docs");
}
