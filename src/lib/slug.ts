/**
 * استاندارد اسلاگ در کل سایت — فارسی و انگلیسی، هر دو مجاز.
 *
 * قوانین (سند استانداردسازی Slug و URL):
 *  ۱. اسلاگ فارسی و انگلیسی هر دو مجازند — هیچ تبدیل اجباری به لاتین/فینگلیش نیست.
 *  ۲. فاصله بین کلمات → خط تیره «-».
 *  ۳. نیم‌فاصله (ZWNJ) → خط تیره.
 *  ۴. کاراکترهای نامعتبر (علائم، اعراب، کشیده و…) حذف می‌شوند.
 *  ۵. حروف فارسی به‌صورت استاندارد UTF-8 پشتیبانی می‌شوند.
 *  ۶. در URLهای خروجی فقط یک‌بار Percent Encoding انجام می‌شود (ضد Double Encoding).
 *
 * قرارداد کلی: اسلاگ در سراسر کد «خام» (decode‌شده) نگه داشته می‌شود و فقط
 * لحظهٔ ساخت رشتهٔ URL یک‌بار encode می‌شود (encodePathSegment). مسیرهایی که
 * از بیرون می‌آیند (params مسیر، pathname) بلافاصله decode می‌شوند.
 */

/** تولید اسلاگ از متن آزاد (عنوان مقاله و…) — فارسی/لاتین بدون فینگلیش. */
export function slugifyFa(text: string): string {
  const src = text
    .replace(/<[^>]*>/g, " ") // تگ‌های HTML (متن ادیتور) حذف
    .replace(/\u06C0/g, "ه") // «ۀ» پیش‌ترکیب → «ه» (هم‌ارز با حذف همزای ترکیبی)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // اعراب و نشانهٔ کشیدگی (تبدیل به خط تیره نشوند)
    .replace(/\u200c/g, " ") // نیم‌فاصله → فاصله
    .trim();
  if (!src) return "";
  return src
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-") // هر نویسهٔ غیر حرف/عدد → یک خط تیره
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/**
 * پاک‌سازی اسلاگِ دستی (ورودی کاربر در فرم‌ها) — همان قوانین slugifyFa اما
 * خط تیرهٔ موجود حفظ می‌شود و نیم‌فاصله مستقیم به خط تیره می‌رود. برای
 * اسلاگ‌های لاتین موجود رفتار قبلی حفظ می‌شود (idempotent).
 */
export function sanitizeSlugUniversal(raw: string): string {
  const src = raw
    .replace(/\u06C0/g, "ه") // «ۀ» پیش‌ترکیب → «ه» (یکسان با رفتار slugifyFa)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // اعراب و کشیده حذف (شامل همزای ترکیبی «هٔ")
    .replace(/\u200c/g, "-") // نیم‌فاصله → خط تیره
    .replace(/[\s_]+/g, "-") // فاصله و زیرخط → خط تیره
    .trim();
  if (!src) return "";
  return src
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, "") // نویسهٔ نامعتبر حذف (خط تیره حفظ می‌شود)
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** آیا رشته از قبل شامل Percent-Encoding معتبر است؟ (برای تشخیص encode تکراری) */
function looksEncoded(seg: string): boolean {
  return /%[0-9A-Fa-f]{2}/.test(seg);
}

/** Decode امن یک سگمنت مسیر — رشتهٔ خراب دست‌نخورده برمی‌گردد (هرگز throw نمی‌کند). */
export function decodePathSegment(seg: string): string {
  if (!seg || !looksEncoded(seg)) return seg;
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

/**
 * Encode تک‌سگمنت با ضمانت «فقط یک‌بار» — اگر ورودی از قبل encode شده باشد
 * اول decode و بعد دوباره encode می‌شود؛ نتیجه هرگز Double-Encoded نیست.
 */
export function encodePathSegment(seg: string): string {
  return encodeURIComponent(decodePathSegment(seg));
}

/**
 * نام قله → سگمنت URL — فاصله و نیم‌فاصله به خط تیره تبدیل می‌شوند تا URL
 * کوتاه و خوانا بماند (مثل «زردکوه بختیاری» → «زردکوه-بختیاری»).
 * آدرس‌های قدیمی با فاصله/نیم‌فاصله هنوز resolve می‌شوند (تطبیق تحمل‌پذیر).
 */
export function peakUrlName(name: string): string {
  return name
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\s\u200c]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}
