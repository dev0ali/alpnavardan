/**
 * شرایط جوی صعود — رجیستری رشته‌ای ساده روی جدول Setting (کلید: weatherConditions).
 * مثل دسته‌بندی‌ها قابل ویرایش است (افزودن/حذف) اما بدون آیکون؛
 * این فایل client-safe است — شکل داده در سرور و کلاینت یکسان می‌ماند.
 */

/** کلید رجیستری تنظیمات */
export const WEATHER_CONDITIONS_KEY = "weatherConditions";

/** پیش‌فرض‌های اولیه — هنگام خواندن اگر رجیستری خالی بود ساخته می‌شود */
export const WEATHER_CONDITIONS_DEFAULTS: string[] = [
  "آفتابی وزش ملایم",
  "آفتابی",
  "نیمه ابری وزش ملایم",
  "نیمه ابری وزش تند باد",
  "ابری",
  "ابری و کمی بارندگی",
  "ابری به همراه بارندگی شدید",
  "ابری با وزش باد",
  "بارش برف ملایم",
  "بارش کولاک و تگرگ",
];

/** حداکثر طول هر شرط */
export const MAX_WEATHER_LEN = 60;

/** پاک‌سازی و نرمال‌سازی رجیستری — هرگز نمی‌شکند و همیشه آرایهٔ معتبر می‌دهد */
export function parseWeatherRegistry(raw: unknown): string[] {
  let arr: unknown = raw;
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const v = String(item ?? "").trim().slice(0, MAX_WEATHER_LEN);
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

/** پیش‌فرض ∪ رجیستری — ترتیب ذخیره‌شده حفظ می‌شود و پیش‌فرض‌های گم‌شده در انتها می‌آیند */
export function weatherConditionsWithDefaults(stored: string[]): string[] {
  const out = [...stored];
  for (const d of WEATHER_CONDITIONS_DEFAULTS) {
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
