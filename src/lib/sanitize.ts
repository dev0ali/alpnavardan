/**
 * پاک‌سازی HTML تولیدشده توسط ویرایشگر متن (B10) — allowlist ساده اما سخت‌گیرانه:
 * فقط تگ‌ها و ویژگی‌های مطمئن نگه داشته می‌شوند؛ رویدادها (onerror و…) و
 * جاوااسکریپت حذف می‌شوند. رندر سمت نمایش همیشه با همین تابع انجام شود.
 */

const ALLOWED_TAGS = new Set([
  "p", "br", "hr", "b", "strong", "i", "em", "u", "s", "span", "div",
  "h2", "h3", "h4", "blockquote", "ul", "ol", "li",
  "table", "thead", "tbody", "tr", "th", "td",
  "a", "img", "figure", "figcaption",
]);

const ALLOWED_ATTRS = new Set([
  "dir", "style", "href", "target", "rel", "src", "alt", "title", "colspan", "rowspan", "width", "height",
  // نشانه‌گذاری عناصر ساختاری ویرایشگر: گام‌ها (data-el="steps")، ترک مسیر
  // (data-el="track")، گالری (data-el="gallery") و نشانگرهای تصاویر گالری
  "data-el", "data-track", "data-gallery-img", "data-gallery-thumb",
  // نگه‌دارنده‌های غیرقابل‌ویرایش (دایرهٔ شمارهٔ گام، جای‌نگهدار ترک) — در نمایش بی‌اثر است
  "contenteditable",
]);

const URL_ATTRS = new Set(["href", "src"]);

/** حذف همهٔ تگ‌ها و ویژگی‌های مجاز-ناخالص از رشتهٔ HTML. */
export function sanitizeRichHtml(input: string): string {
  if (!input || typeof input !== "string") return "";

  let html = input
    // حذف کامنت‌ها و اسکریپت/استایل کامل
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(iframe|object|embed|form|input|button|textarea|select|link|meta|base|svg|video|audio|source)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(iframe|object|embed|form|input|button|textarea|select|link|meta|base|svg|video|audio|source)[^>]*\/?>/gi, "")
    // سازگاری جدول‌های قدیمی ویرایشگر — نوار سربرگ و زبرای نیمه‌شفاف به رنگ
    // توپر توکن‌های سایت تبدیل می‌شود تا پس‌زمینهٔ جدول در هر صفحه یکدست بماند
    .replace(/background:\s*color-mix\(in srgb,\s*var\(--color-forest\)\s*10%,\s*transparent\)/gi, "background:var(--color-forest-tint,#e9eef6)")
    .replace(/background:\s*color-mix\(in srgb,\s*var\(--color-cream\)\s*60%,\s*transparent\)/gi, "background:var(--color-cream,#fafbfc)")
    // جدول‌ها تا لبهٔ قاب خودشان بنشینند (بدون نوار سفید بالا/پایین) و بدون
    // خطوط سلولیِ قاعدهٔ سراسری — شبیه جدول اقامت و وعده‌های برنامه‌ها
    .replace(/(<table\b[^>]*style=")([^"]*)"/gi, (m, p: string, inner: string) =>
      /margin\s*:/i.test(inner) ? m : `${p}margin:0;${inner}"`
    )
    .replace(/(<t[hd]\b[^>]*style=")([^"]*)"/gi, (m, p: string, inner: string) => {
      let s = inner;
      if (!/border\s*:/i.test(s)) s += "border:none;";
      if (/^<th/i.test(m) && !/background\s*:/i.test(s)) s += "background:transparent;";
      return `${p}${s}"`;
    });

  // بازسازی تگ‌های مجاز با فیلتر ویژگی‌ها
  html = html.replace(/<\/?([a-zA-Z0-9-]+)((?:\s+[^<>]*)?)\s*\/?>/g, (match, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";

    const closing = match.startsWith("</");
    if (closing) return `</${tag}>`;

    // جمع‌آوری ویژگی‌های مجاز
    const attrs: string[] = [];
    const attrRe = /([a-zA-Z0-9-]+)\s*=\s*"([^"]*)"|([a-zA-Z0-9-]+)\s*=\s*'([^']*)'/g;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(rawAttrs))) {
      const name = (m[1] || m[3] || "").toLowerCase();
      const val = m[2] ?? m[4] ?? "";
      if (!ALLOWED_ATTRS.has(name)) continue;
      if (name.startsWith("on")) continue;
      if (URL_ATTRS.has(name) && /^\s*javascript:/i.test(val)) continue;
      if (name === "rel" && tag === "a") continue; // base rel خودمان می‌سازیم
      attrs.push(`${name}="${val.replace(/"/g, "&quot;")}"`);
    }
    if (tag === "a") attrs.push('rel="noopener noreferrer nofollow"');
    const selfClose = tag === "br" || tag === "hr" || tag === "img";
    return `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}${selfClose ? " /" : ""}>`;
  });

  return html;
}

/** تشخیص اینکه محتوا HTML است یا متن سادهٔ پاراگراف‌محور (سازگاری با داده‌های قدیمی). */
export function looksLikeHtml(s: string): boolean {
  return /<(p|div|br|h[1-6]|ul|ol|li|table|blockquote|img|a|strong|em|b|i|u)\b/i.test(s);
}
