/**
 * لاگ ساختاریافتهٔ سرور — JSON خط‌به‌خط با سطح، ماژول، رویداد و فیلدهای امن.
 *
 * سیاست‌ها:
 *  - Production: فقط WARN و بالاتر روی کنسول (کم‌سر و بصری در لاگ پلتفرم)؛
 *    INFO فقط برای رویدادهای عملیاتی مهم (ثبت‌نام، بکاپ، بازیابی).
 *  - Development: همهٔ سطوح.
 *  - سطح با env «LOG_LEVEL» (debug|info|warn|error) قابل تنظیم است.
 *
 * امنیت (فاز اول حفظ شود): هرگز رمز، توکن نشست، AUTH_SECRET، محتوای مدارک یا
 * اطلاعات حساس شخصی به فیلدها داده نشود — این ماژول داده را «همان‌طور که
 * می‌گیرد» چاپ می‌کند؛ تمیزکردن مسئولیت فراخواننده است. safeErr فقط
 * name/message (بدون stack در production) برمی‌گرداند تا مسیر فایل و جزئیات
 * داخلی به لاگ/مرورگر نچکد.
 */

export type LogLevel = "debug" | "info" | "warn" | "error" | "fatal";

const LEVEL_NUM: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, fatal: 50 };

function envLevel(): number {
  const raw = (process.env.LOG_LEVEL ?? "").trim().toLowerCase();
  if (raw in LEVEL_NUM) return LEVEL_NUM[raw as LogLevel];
  return process.env.NODE_ENV === "production" ? LEVEL_NUM.info : LEVEL_NUM.debug;
}

/** خطای امن برای لاگ — name + message (بدون stack در production). */
export function safeErr(e: unknown): { name: string; message: string } {
  if (e instanceof Error) {
    return {
      name: e.name,
      message: process.env.NODE_ENV === "production" ? e.message.slice(0, 300) : e.message,
    };
  }
  return { name: "UnknownError", message: String(e).slice(0, 300) };
}

export interface LogFields {
  [key: string]: unknown;
}

function write(level: LogLevel, module: string, event: string, fields?: LogFields): void {
  if (LEVEL_NUM[level] < envLevel()) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    module,
    event,
    ...(fields ?? {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error" || level === "fatal") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  fatal(event: string, fields?: LogFields): void;
}

/** ساخت لاگر با پیشوند ماژول — مثل log = logger("booking"). */
export function logger(module: string): Logger {
  return {
    debug: (event, fields) => write("debug", module, event, fields),
    info: (event, fields) => write("info", module, event, fields),
    warn: (event, fields) => write("warn", module, event, fields),
    error: (event, fields) => write("error", module, event, fields),
    fatal: (event, fields) => write("fatal", module, event, fields),
  };
}

/** سنجش مدت اجرا — durationMs به فیلدها اضافه می‌شود. */
export async function timed<T>(fn: () => Promise<T>): Promise<{ result: T; ms: number }> {
  const t0 = Date.now();
  const result = await fn();
  return { result, ms: Date.now() - t0 };
}
