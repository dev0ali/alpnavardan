/**
 * ترجمهٔ ان→فارسی خلاصه‌های وضعیت هوا — انتخاب ترجمه‌گر از
 * «پنل ادمین ← تنظیمات سایت ← تب هواشناسی ← سیستم ترجمه خلاصه وضعیت هوا».
 *
 * ترجمه‌گرها:
 *  ۱) «laratranslate» — Lara Translate با SDK رسمی (@translated/lara)؛ تا ۴ جفت
 *     مدارک ID/Secret دارد که «لودبالانسر» عمل می‌کند: اگر کلید ۱ خطا داد
 *     (اتمام اعتبار، مدارک، شبکه…)، سرور خودکار سراغ کلید ۲ و بعد ۳ و ۴ می‌رود.
 *     کلید موفق «چسبنده» است (ترجیح دوباره به همان) و کلیدی که با اتمام
 *     اعتبار خطا دهد، ۳۰ دقیقه در استراحت می‌رود تا هزینهٔ تلاش دوباره نپردازد.
 *     (داکیومنت: developers.laratranslate.com/docs/translate-text)
 *  ۲) «google» — ترجمهٔ خودکار سمت مرورگر: سرور اصلاً ترجمه نمی‌کند و خلاصهٔ
 *     انگلیسی می‌ماند؛ به محض نمایش متن، همان مرورگرِ بازدیدکننده بدون هیچ
 *     دکمه و بدون هیچ API/مدارکی آن را به فارسی برمی‌گرداند
 *     — پیاده‌سازی در weather-panel.tsx.
 *
 * نمونهٔ ترجمهٔ واقعی با مدارک فعال (آبان ۱۴۰۵):
 *   "A mix of clouds and sun. Temperatures will be mild …"
 *   → «ترکیبی از ابر و آفتاب. دما معتدل خواهد بود و بادهای ملایمی از شمال غربی می‌وزد…»
 *
 * این ماژول سرور-تنهاست (SDK + خواندن تنظیمات) و فقط از کد سمت سرور ایمپورت می‌شود.
 * شکست ترجمه هرگز کرال را نمی‌شکند — متن انگلیسی سر جایش می‌ماند (مدارشکن سمت
 * صداکننده در mountain-forecast.ts تصمیم می‌گیرد).
 */
import { AccessKey, LaraApiError, LaraError, TimeoutError, Translator } from "@translated/lara";
import { getSettings } from "@/lib/settings";
import { parseWeatherTranslateKeys } from "@/lib/site-settings";

/** زبان مبدأ/مقصد — فارسی در Lara فقط با کد fa-IR پشتیبانی می‌شود (getLanguages). */
const SRC_LANG = "en-US";
const TARGET_LANG = "fa-IR";

/** سقف متن ورودی — خلاصه‌های منبع خیلی کوتاه‌ترند؛ فقط محافظ است. */
const MAX_TEXT_CHARS = 2000;

export interface WeatherTranslateResult {
  ok: boolean;
  /** ترجمهٔ فارسی — فقط وقتی ok */
  text?: string;
  /** پیام فارسیِ قابل‌نمایش/قابل‌لاگ — فقط وقتی خطا */
  error?: string;
  /** دستهٔ خطا — برای لودبالانسر و مدارشکن‌ها */
  kind?: TranslateErrorKind;
}

export type TranslateErrorKind = "quota" | "auth" | "timeout" | "network" | "config" | "other";

/** کلیدهای انتخاب ترجمه‌گر در تنظیمات سایت — Lara (سرور) و Google (دستی مرورگر). */
export const WEATHER_TRANSLATE_PROVIDERS = ["laratranslate", "google"] as const;
export type WeatherTranslateProvider = (typeof WEATHER_TRANSLATE_PROVIDERS)[number];

/** نرمال‌سازی انتخاب ترجمه‌گر — نامعتبر/خالی = google (پیش‌فرض کاربر). */
export function weatherTranslateProvider(raw: string | undefined | null): WeatherTranslateProvider {
  const k = (raw ?? "").trim().toLowerCase();
  return (WEATHER_TRANSLATE_PROVIDERS as readonly string[]).includes(k)
    ? (k as WeatherTranslateProvider)
    : "google";
}

/** ترجمه‌گر فعالِ همین لحظه — از تنظیمات سایت (DB)؛ DB نبود = google. */
export async function weatherTranslateMode(): Promise<WeatherTranslateProvider> {
  try {
    const s = await getSettings();
    return weatherTranslateProvider(s.weatherTranslateProvider);
  } catch {
    return "google";
  }
}

export interface WeatherTranslateCreds {
  id: string;
  secret: string;
}

/**
 * همهٔ جفت‌های مدارک Lara — کلید ۱ (تنظیمات سایت → متغیر محیطی) و کلیدهای
 * ۲–۴ (JSON در weatherTranslateKeys). فقط جفت‌های پُر؛ بدون تکرار؛ به همان
 * ترتیب پنل (۱ تا ۴) تا زنجیرهٔ failover قابل‌فهم بماند.
 */
export async function weatherTranslateKeysAll(): Promise<WeatherTranslateCreds[]> {
  let provider: WeatherTranslateProvider = "google";
  let id1 = "";
  let secret1 = "";
  let extra: { id: string; secret: string }[] = [];
  try {
    const s = await getSettings();
    provider = weatherTranslateProvider(s.weatherTranslateProvider);
    id1 = (s.weatherTranslateId ?? "").trim();
    secret1 = (s.weatherTranslateSecret ?? "").trim();
    extra = parseWeatherTranslateKeys(s.weatherTranslateKeys);
  } catch {
    /* DB در دسترس نیست → فقط محیط */
  }
  if (provider !== "laratranslate") return []; // گوگل = ترجمهٔ سمت مرورگر؛ سرور کاری ندارد
  if (!id1 || !secret1) {
    id1 = (process.env.WEATHER_TRANSLATE_ID ?? "").trim();
    secret1 = (process.env.WEATHER_TRANSLATE_SECRET ?? "").trim();
  }
  const all: WeatherTranslateCreds[] = [];
  if (id1 && secret1) all.push({ id: id1, secret: secret1 });
  for (const k of extra) {
    if (k.id && k.secret && !all.some((c) => c.id === k.id && c.secret === k.secret)) {
      all.push({ id: k.id, secret: k.secret });
    }
  }
  return all;
}

/* ── نمونه‌سازی Translator با کش — هر جفت مدارک فقط یک بار ساخته می‌شود ── */

const CONNECTION_TIMEOUT_MS = 8_000;
const translators = new Map<string, Translator>();

function translatorFor(creds: WeatherTranslateCreds): Translator {
  const key = `${creds.id}:${creds.secret}`;
  let t = translators.get(key);
  if (!t) {
    t = new Translator(new AccessKey(creds.id, creds.secret), {
      connectionTimeoutMs: CONNECTION_TIMEOUT_MS,
    });
    translators.set(key, t);
  }
  return t;
}

/** پیام خطای خام SDK → پیام فارسیِ مفهوم + دستهٔ خطا (برای لودبالانسر). */
function explainLaraError(e: unknown): { message: string; kind: TranslateErrorKind } {
  if (e instanceof TimeoutError) {
    return { message: "ترجمهٔ Lara منقضی شد (تایم‌اوت).", kind: "timeout" };
  }
  if (e instanceof LaraApiError) {
    const st = e.statusCode;
    if (st === 401 || st === 403) {
      return {
        message: "مدارک Lara (ID/Secret) پذیرفته نشد — تنظیمات سایت ← هواشناسی را بررسی کنید.",
        kind: "auth",
      };
    }
    if (st === 402 || st === 429) {
      return { message: `سهمیهٔ Lara تمام/محدود شده است (کد ${st}).`, kind: "quota" };
    }
    if (st >= 500) {
      return { message: "سرور Lara خطا داد (۵xx).", kind: "network" };
    }
    return { message: `خطای Lara (کد ${st}): ${e.message}`, kind: "other" };
  }
  if (e instanceof LaraError) return { message: `خطای Lara: ${e.message}`, kind: "other" };
  if (e instanceof Error && /fetch|network|ECONN|ENOTFOUND|abort/i.test(e.message)) {
    return { message: "اتصال به سرویس Lara برقرار نشد (شبکه/تایم‌اوت).", kind: "network" };
  }
  return {
    message: e instanceof Error ? `خطای ترجمه: ${e.message}` : "خطای ناشناختهٔ ترجمه.",
    kind: "other",
  };
}

/**
 * ترجمهٔ یک متن با Lara — یک درخواست برای کل متن (سقف کوتاه MyMemory قدیم را
 * ندارد؛ خلاصه‌ها چند صد نویسه‌اند). خروجی فارسی یا خطای مفهوم + دسته.
 */
export async function laraTranslate(
  text: string,
  creds: WeatherTranslateCreds,
  timeoutMs = 15_000
): Promise<WeatherTranslateResult> {
  const source = text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_CHARS);
  if (!source) return { ok: false, kind: "other", error: "متنی برای ترجمه نبود." };
  try {
    const res = await translatorFor(creds).translate(source, SRC_LANG, TARGET_LANG, {
      timeoutInMillis: timeoutMs,
    });
    const out = typeof res.translation === "string" ? res.translation.trim() : "";
    if (!out) return { ok: false, kind: "other", error: "ترجمهٔ Lara خالی بود." };
    return { ok: true, text: out };
  } catch (e) {
    const { message, kind } = explainLaraError(e);
    return { ok: false, kind, error: message };
  }
}

/* ── لودبالانسر Lara — تا ۴ کلید، سوییچ خودکار روی خطا (خواستهٔ کاربر) ──
 * «اگه ترجمه روی API اولی بدلیل اتمام اعتبار انجام نشد، روی دومی، اگر همان
 * خطا را داد سومی و در نهایت چهارمی برود». کلید موفق چسبنده می‌ماند و کلیدِ
 * خطاکار بسته به نوع خطا مدتی استراحت می‌کند. */

const KEY_COOLDOWN_QUOTA_MS = 30 * 60 * 1000; // اعتبار/سهمیه تمام — ۳۰ دقیقه استراحت
const KEY_COOLDOWN_AUTH_MS = 10 * 60 * 1000; // مدارک رد شد — ۱۰ دقیقه (تا ادمین درستش کند)
const KEY_COOLDOWN_TRANSIENT_MS = 2 * 60 * 1000; // شبکه/۵xx/تایم‌اوت گذرا — ۲ دقیقه

const keyCooldownUntil = new Map<string, number>();
/** کلید آخرین موفقیت — تلاش بعدی از همان شروع می‌شود (چسبنده، مثل لودبالانسر). */
let preferredKeyIdx = 0;

function keyCooldownFor(kind: TranslateErrorKind | undefined): number {
  if (kind === "quota") return KEY_COOLDOWN_QUOTA_MS;
  if (kind === "auth") return KEY_COOLDOWN_AUTH_MS;
  if (kind === "timeout" || kind === "network") return KEY_COOLDOWN_TRANSIENT_MS;
  return 0; // خطای دیگر (مثلاً خالی بودن خروجی) — کلید همان‌جا دوباره امتحان می‌شود
}

/**
 * ترجمهٔ ان→فارسی با لودبالانسر ۴ کلیدی Lara — ترتیب تلاش از «کلید آخرین
 * موفقیت» شروع و در خطا به کلید بعدی می‌رود (۱→۲→۳→۴ و دور برگشت).
 * همهٔ کلیدها شکست خوردند → خطای آخرین کلید برمی‌گردد (انگلیسی می‌ماند).
 */
export async function laraTranslateWithFailover(
  text: string,
  timeoutMs = 15_000,
  /** فقط برای تست — جای‌گزین فهرست کلیدهای تنظیمات */
  keysOverride?: WeatherTranslateCreds[]
): Promise<WeatherTranslateResult> {
  const keys = keysOverride ?? (await weatherTranslateKeysAll());
  if (keys.length === 0) {
    return {
      ok: false,
      kind: "config",
      error: "مدارک Lara پیکربندی نشده است — پنل ← تنظیمات سایت ← هواشناسی.",
    };
  }
  // ترتیب تلاش: از کلید ترجیحی (چسبنده) شروع و به دنبالش بقیه به ترتیب پنل
  const start = Math.min(Math.max(preferredKeyIdx, 0), keys.length - 1);
  const order: number[] = [];
  for (let i = 0; i < keys.length; i++) order.push((start + i) % keys.length);

  let last: WeatherTranslateResult | null = null;
  for (const idx of order) {
    const creds = keys[idx];
    const tag = `${creds.id.slice(0, 6)}…`;
    const cooldownUntil = keyCooldownUntil.get(tag) ?? 0;
    if (Date.now() < cooldownUntil) {
      console.log(
        `[mf-forecast] lara key #${idx + 1} (${tag}) in cooldown for ${Math.ceil((cooldownUntil - Date.now()) / 60_000)}m — skipped`
      );
      continue;
    }
    const r = await laraTranslate(text, creds, timeoutMs);
    if (r.ok) {
      preferredKeyIdx = idx;
      keyCooldownUntil.delete(tag);
      console.log(`[mf-forecast] translated via lara key #${idx + 1} (${keys.length} configured)`);
      return r;
    }
    // شکست این کلید → استراحت (بسته به نوع خطا) و سوییچ به بعدی
    const cd = keyCooldownFor(r.kind);
    if (cd > 0) keyCooldownUntil.set(tag, Date.now() + cd);
    console.log(
      `[mf-forecast] lara key #${idx + 1} (${tag}) failed (${r.kind ?? "other"}): ${r.error}` +
        (cd > 0 ? ` — cooldown ${Math.round(cd / 60_000)}m` : " — trying next key")
    );
    last = r;
  }
  return (
    last ?? { ok: false, kind: "other", error: "هیچ‌کدام از کلیدهای Lara ترجمه را انجام ندادند." }
  );
}

/**
 * ترجمهٔ ان→فارسی با ترجمه‌گر انتخابی تنظیمات سایت — نقطهٔ ورود mountain-forecast.
 * - laratranslate → لودبالانسر ۴ کلیدی
 * - google → خطای «disabled» (ترجمهٔ خودکار سمت مرورگر انجام می‌شود؛ سرور کاری ندارد)
 * - مدارک نبود → خطای مفهوم (انگلیسی می‌ماند، کرال نمی‌شکند)
 */
export async function weatherTranslateEnToFa(
  text: string,
  timeoutMs = 15_000
): Promise<WeatherTranslateResult> {
  const mode = await weatherTranslateMode();
  if (mode === "google") {
    return {
      ok: false,
      kind: "config",
      error: "ترجمه‌گر گوگل فعال است — ترجمهٔ خودکار در مرورگر بازدیدکننده انجام می‌شود.",
    };
  }
  return laraTranslateWithFailover(text, timeoutMs);
}
