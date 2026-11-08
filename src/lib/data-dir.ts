import path from "node:path";

/**
 * پوشهٔ دادهٔ پایدار سایت — همان جایی که دیتابیس SQLite زندگی می‌کند.
 *
 * چرا لازم است؟ در استقرار، سرور از داخل «next-service-dist» اجرا می‌شود اما
 * دیتابیس در «/app/db» قرار دارد (start.sh)؛ یعنی process.cwd() با محل واقعی
 * داده‌ها یکی نیست. هر فایل پایداری که نسبت به cwd ساخته شود (رمز نشست، مدارک
 * کاربران) بین ری‌استارت‌ها گم می‌شود یا از volume جدا می‌افتد.
 *
 * اولویت resolve:
 *   1. env «DATA_DIR» (تنظیم صریح)
 *   2. شاخهٔ فایل «DATABASE_URL» با الگوی file: (مطلق یا نسبی به cwd)
 *   3. پیش‌فرض: <cwd>/db (رفتار قدیمی dev)
 */
export function dataDir(): string {
  const env = process.env.DATA_DIR?.trim();
  if (env) return env;

  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (url.startsWith("file:")) {
    const p = url.slice("file:".length).split("?")[0];
    if (p) {
      const abs = path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
      return path.dirname(abs);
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
