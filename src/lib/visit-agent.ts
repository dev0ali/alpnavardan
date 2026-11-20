/**
 * visit-agent — تحلیل User-Agent و منبع ورود بازدیدها (خالص و بدون وابستگی).
 *
 * برای آمار «بازدید هر کاربر از چه مرورگری و با چه دستگاهی» استفاده می‌شود:
 *  - parseVisitDevice(ua) → desktop | mobile | tablet | unknown
 *  - parseVisitBrowser(ua) → chrome | firefox | safari | edge | opera | samsung | ie | bot | other
 *  - isVisitBot(ua) → ربات/کلاینت خودکار بودن (تفکیک آمار ربات‌ها)
 *  - parseVisitReferrer(ref, ownOrigin, ownDomains?) → direct | internal | دامنهٔ ارجاع‌دهنده
 *
 * تحلیل‌پذیری خالص: این ماژول فقط «خلاصهٔ تحلیل‌شده» تولید می‌کند؛ خود UA و
 * URL کامل referrer هرگز ذخیره نمی‌شوند. طبق سیاست حریم خصوصی (نسخهٔ ۴)،
 * IP فقط برای اعضای واردشده در جدول جداگانهٔ MemberIpLog (با نگهداری ۹۰ روز)
 * ذخیره می‌شود و فقط به مدیر نمایش داده می‌شود.
 *
 * برچسب‌های فارسی هم همین‌جا نگه داشته می‌شود تا API و UI همیشه هم‌خوان باشند.
 */

export type VisitDeviceKey = "desktop" | "mobile" | "tablet" | "unknown";

export const VISIT_DEVICE_LABELS: Record<VisitDeviceKey, string> = {
  desktop: "دسکتاپ",
  mobile: "موبایل",
  tablet: "تبلت",
  unknown: "نامشخص",
};

export const VISIT_DEVICE_KEYS: VisitDeviceKey[] = ["desktop", "mobile", "tablet", "unknown"];

/** مرورگرهای شناخته‌شده + «ربات» برای خزنده‌ها و «other» برای بقیه. */
export type VisitBrowserKey =
  | "chrome"
  | "firefox"
  | "safari"
  | "edge"
  | "opera"
  | "samsung"
  | "ie"
  | "bot"
  | "other";

export const VISIT_BROWSER_LABELS: Record<VisitBrowserKey, string> = {
  // نام‌های لاتین مطابق الگوی پنل نمونه (Chrome/Safari/Firefox/Edge/…)
  chrome: "Chrome",
  firefox: "Firefox",
  safari: "Safari",
  edge: "Edge",
  opera: "Opera",
  samsung: "Samsung Internet",
  ie: "Internet Explorer",
  bot: "ربات / خودکار",
  other: "سایر",
};

export const VISIT_BROWSER_KEYS: VisitBrowserKey[] = [
  "chrome",
  "firefox",
  "safari",
  "edge",
  "opera",
  "samsung",
  "ie",
  "bot",
  "other",
];

/** نوع دستگاه از روی User-Agent — خالی/نامشخص = unknown. */
export function parseVisitDevice(ua: string | null | undefined): VisitDeviceKey {
  const s = (ua ?? "").toLowerCase();
  if (!s) return "unknown";
  // تبلت‌ها — پیش از موبایل چک می‌شوند (برخی «Android» بدون Mobile تبلت‌اند)
  if (
    s.includes("ipad") ||
    s.includes("tablet") ||
    s.includes("playbook") ||
    s.includes("silk") ||
    (/android/.test(s) && !/mobile/.test(s))
  ) {
    return "tablet";
  }
  if (
    s.includes("mobile") ||
    s.includes("iphone") ||
    s.includes("ipod") ||
    s.includes("windows phone") ||
    s.includes("blackberry") ||
    s.includes("opera mini") ||
    s.includes("opera mobi")
  ) {
    return "mobile";
  }
  // درصدهای اصلی دسکتاپ — هرچه باقی بماند هم دسکتاپ فرض می‌شود
  if (
    s.includes("windows nt") ||
    s.includes("macintosh") ||
    s.includes("cros") ||
    s.includes("x11") ||
    s.includes("linux")
  ) {
    return "desktop";
  }
  return "unknown";
}

/** مرورگر از روی User-Agent — ترتیب مهم است: موتورهای مشترک (Blink) اول تفکیک می‌شوند. */
export function parseVisitBrowser(ua: string | null | undefined): VisitBrowserKey {
  const s = (ua ?? "").toLowerCase();
  if (!s) return "other";
  // خزنده‌ها و کلاینت‌های خودکار — پیش از بقیه
  if (isVisitBot(s)) {
    return "bot";
  }
  if (s.includes("edg/") || s.includes("edga/") || s.includes("edgios/") || s.includes("edge/")) return "edge";
  if (s.includes("opr/") || s.includes("opera")) return "opera";
  if (s.includes("samsungbrowser")) return "samsung";
  if (s.includes("firefox") || s.includes("fxios")) return "firefox";
  // IE پیش از Chrome/سافاری — Trident خودش UA کروم ندارد ولی محض اطمینان
  if (s.includes("msie") || s.includes("trident/")) return "ie";
  if (s.includes("chrome") || s.includes("crios")) return "chrome";
  if (s.includes("safari")) return "safari";
  return "other";
}

/** نام ربات‌های شناخته‌شده برای باکس «ترافیک ربات‌ها» — خروجی parseVisitBotName.
 *
 * «legacy» (botName ردیف‌های مهاجرت‌یافتهٔ قدیمی) در کلیدها نیست — ردیف‌های
 * با botName=legacy هنگام گزارش در «ربات / خودکار» (other) ادغام می‌شوند.
 */
export type VisitBotNameKey =
  | "googlebot"
  | "bingbot"
  | "yandex"
  | "duckduckgo"
  | "facebook"
  | "ai"
  | "tool"
  | "other";

export const VISIT_BOT_NAME_LABELS: Record<VisitBotNameKey, string> = {
  googlebot: "Googlebot",
  bingbot: "Bingbot",
  yandex: "Yandex",
  duckduckgo: "DuckDuckGo",
  facebook: "Facebook",
  ai: "ربات‌های هوش مصنوعی",
  tool: "ابزار خودکار",
  other: "ربات / خودکار",
};

export const VISIT_BOT_NAME_KEYS: VisitBotNameKey[] = [
  "googlebot",
  "bingbot",
  "yandex",
  "duckduckgo",
  "facebook",
  "ai",
  "tool",
  "other",
];

/** نام ربات از روی User-Agent — فقط برای ردیف‌های isBot=true معنا دارد.
 *
 * خزنده‌های اصلی موتورهای جست‌وجو و شبکه‌های اجتماعی با نام خودشان
 * تفکیک می‌شوند؛ کرالرهای هوش مصنوعی (GPTBot/ClaudeBot/…) دستهٔ «ai»،
 * ابزارهای خط فرمان/کتابخانه‌ای دستهٔ «tool» و بقیه «other» می‌گیرند.
 */
export function parseVisitBotName(ua: string | null | undefined): VisitBotNameKey {
  const s = (ua ?? "").toLowerCase();
  if (!s) return "other";
  if (s.includes("googlebot")) return "googlebot";
  if (s.includes("bingbot") || s.includes("bingpreview") || s.includes("msnbot")) return "bingbot";
  if (s.includes("yandex")) return "yandex";
  if (s.includes("duckduck")) return "duckduckgo";
  if (s.includes("facebookexternalhit") || s.includes("meta-externalagent") || s.includes("facebook")) {
    return "facebook";
  }
  if (
    s.includes("gptbot") ||
    s.includes("chatgpt-user") ||
    s.includes("claudebot") ||
    s.includes("claude-web") ||
    s.includes("anthropic") ||
    s.includes("perplexitybot") ||
    s.includes("ccbot") ||
    s.includes("google-extended") ||
    s.includes("bytespider")
  ) {
    return "ai";
  }
  if (
    s.includes("curl") ||
    s.includes("wget") ||
    s.includes("python-") ||
    s.includes("aiohttp") ||
    s.includes("go-http-client") ||
    s.includes("okhttp") ||
    s.includes("java/") ||
    s.includes("httpclient") ||
    s.includes("node-fetch") ||
    s.includes("axios") ||
    s.includes("postman") ||
    s.includes("insomnia") ||
    s.includes("headless") ||
    s.includes("puppeteer") ||
    s.includes("playwright") ||
    s.includes("phantomjs") ||
    s.includes("selenium") ||
    s.includes("lighthouse")
  ) {
    return "tool";
  }
  return "other";
}

/** ربات/خزنده/کلاینت خودکار بودن — مستقل از مرورگر، برای تفکیک آمار ربات‌ها.
 *
 * توجه: مرورگر درون‌برنامه‌ای‌هایی که انسان واقعی هم از آن‌ها استفاده می‌کند
 * (واتس‌اپ با FBAN، تلگرام با Telegram/4، اینستاگرام با Instagram X) عمداً
 * ربات شمرده نمی‌شوند؛ فقط ابزارهای فاقد رابط انسانی فلگ می‌خورند.
 */
export function isVisitBot(ua: string | null | undefined): boolean {
  const s = (ua ?? "").toLowerCase();
  if (!s) return false;
  // نشانه‌های عمومی «خودکار بودن»
  if (
    s.includes("bot") ||
    s.includes("spider") ||
    s.includes("crawl") ||
    s.includes("slurp") ||
    s.includes("headless") ||
    s.includes("lighthouse") ||
    s.includes("monitor") ||
    s.includes("fetcher") ||
    s.includes("scraper") ||
    s.includes("preview") ||
    s.includes("facebookexternalhit")
  ) {
    return true;
  }
  // ابزارهای خط فرمان / کتابخانه‌ای رایج — هیچ‌وقت مرورگر انسانی نیستند
  if (
    s.includes("curl") ||
    s.includes("wget") ||
    s.includes("python-requests") ||
    s.includes("python-urllib") ||
    s.includes("aiohttp") ||
    s.includes("go-http-client") ||
    s.includes("okhttp") ||
    s.includes("java/") ||
    s.includes("apache-httpclient") ||
    s.includes("httpclient") ||
    s.includes("node-fetch") ||
    s.includes("axios") ||
    s.includes("postman") ||
    s.includes("insomnia") ||
    s.includes("puppeteer") ||
    s.includes("playwright") ||
    s.includes("phantomjs") ||
    s.includes("selenium") ||
    s.includes("zend_http") ||
    s.includes("libwww") ||
    s.includes("http_unit")
  ) {
    return true;
  }
  return false;
}

/**
 * طبقه‌بندی منبع ورود — خروجی یکی از این‌ها:
 *  - "direct"    ← بدون referrer (ورود مستقیم / بوکمارک)
 *  - "internal"  ← ناوبری داخل خود سایت (از آمار منبع ورود کنار گذاشته می‌شود)
 *  - "legacy"    ← داده‌های قدیمی مهاجرت‌شده (قبل از نسخهٔ ۲)
 *  - دامنهٔ ارجاع‌دهنده مثل "google.com" یا "t.me"
 *
 * ورودی فقط «نام میزبان» (hostname) است — کلاینت URL کامل نمی‌فرستد تا
 * مسیر و کوئری‌استرینگ (دادهٔ حساس بالقوه) هرگز روی سیم حرکت نکند.
 *
 * پارامتر سوم (ownDomains) فهرست صریح دامنه‌های خودی است: پشت پروکسی،
 * req.nextUrl.origin ممکن است دامنهٔ عمومی واقعی را درست نگیرد؛ دامنه‌های
 * این فهرست (با زیردامنه‌هایشان) هم «internal» حساب می‌شوند. همین تابع
 * هنگام «خواندن» ردیف‌های قدیمی هم برای بازطبقه‌بندی استفاده می‌شود.
 */
export function parseVisitReferrer(
  referrer: string | null | undefined,
  ownOrigin: string,
  ownDomains: readonly string[] = []
): "direct" | "internal" | "legacy" | string {
  const s = (referrer ?? "").trim().toLowerCase().replace(/^www\./, "");
  if (!s || s === "direct") return "direct";
  if (s === "legacy") return "legacy";

  // استخراج hostname — ورودی ممکن است hostname خالی یا URL کامل باشد
  let host = s;
  try {
    if (s.includes("://") || /^[a-z0-9.-]+\//.test(s)) {
      host = new URL(s).hostname;
    }
  } catch {
    return "direct";
  }
  host = host.replace(/\.$/, "").replace(/^www\./, "").split(":")[0];
  // localhost (توسعهٔ محلی) هم میزبان معتبر است — به‌علاوهٔ دامنه‌های کامل
  if (host !== "localhost" && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return "direct";

  // دامنهٔ خودمان (با زیردامنه‌ها) → ناوبری داخلی
  let own = "";
  try {
    own = new URL(ownOrigin).hostname.replace(/^www\./, "");
  } catch {
    own = String(ownOrigin ?? "").replace(/^www\./, "");
  }
  const owns = new Set<string>([own, ...ownDomains.map((d) => d.toLowerCase().replace(/^www\./, ""))]);
  for (const o of owns) {
    if (o && (host === o || host.endsWith(`.${o}`) || o.endsWith(`.${host}`))) {
      return "internal";
    }
  }
  return host;
}
