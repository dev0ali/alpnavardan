/**
 * ریدایرکت دائمی اسلاگ‌های تغییرکرده — نشانی قدیمی هرگز ۴۰۴ نمی‌شود.
 *
 * با هر تغییر اسلاگِ محتوای منتشرشده، یک رکورد «از → به» ثبت می‌شود و صفحات
 * SSR نشانی قدیمی را با ریدایرکت دائمی به نشانی جدید می‌فرستند. قواعد:
 *  - ضد زنجیره: هر ریدایرکتی که به «نشانی قدیمی» اشاره می‌کرد مستقیم به
 *    «نشانی جدید» بازنویسی می‌شود (A→B و بعد B→C ⇒ A→C، نه A→B→C).
 *  - محتوا مقدم است: وقتی محتوای جدیدی نشانی قدیمی را تصاحب می‌کند،
 *    ریدایرکتِ آن نشانی حذف می‌شود (چون lookup همیشه اول محتوا را می‌بیند،
 *    رکورد مانده هم بی‌اثر بود — این پاک‌سازی فقط برای تمیزی است).
 *  - Canonical و Sitemap و لینک‌های داخلی از دیتابیس زنده ساخته می‌شوند،
 *    پس با تغییر اسلاگ خودکار به نشانی جدید می‌روند و نیازی به کار اضافه ندارند.
 *
 * همهٔ عملیات‌ها best-effortند — خطای این جدول هرگز ذخیرهٔ محتوا را خراب نمی‌کند.
 */
import { db } from "@/lib/db";

export type RedirectContentType = "article" | "report" | "program" | "page" | "peak";

/** ثبت تغییر اسلاگ (از → به) با جلوگیری از زنجیره و چرخه. */
export async function recordSlugChange(
  contentType: RedirectContentType,
  fromSlugRaw: string,
  toSlugRaw: string
): Promise<void> {
  const from = (fromSlugRaw ?? "").trim();
  const to = (toSlugRaw ?? "").trim();
  if (!from || !to || from === to) return;
  try {
    // «به» اکنون محتوای زنده است — ریدایرکتِ شروع‌شده از آن باید حذف شود (ضد چرخه)
    await db.slugRedirect.deleteMany({ where: { contentType, fromSlug: to } });
    // ضد زنجیره: ریدایرکت‌هایی که به «از» ختم می‌شدند حالا مستقیم به «به» می‌روند
    await db.slugRedirect.updateMany({ where: { contentType, toSlug: from }, data: { toSlug: to } });
    // خود ریدایرکت
    await db.slugRedirect.upsert({
      where: { contentType_fromSlug: { contentType, fromSlug: from } },
      create: { contentType, fromSlug: from, toSlug: to },
      update: { toSlug: to },
    });
  } catch {
    /* best-effort */
  }
}

/** مقصد ریدایرکت یک نشانی قدیمی (null = ریدایرکتی نیست). */
export async function findRedirect(
  contentType: RedirectContentType,
  fromSlug: string
): Promise<string | null> {
  const from = (fromSlug ?? "").trim();
  if (!from) return null;
  try {
    const row = await db.slugRedirect.findUnique({
      where: { contentType_fromSlug: { contentType, fromSlug: from } },
    });
    return row?.toSlug ?? null;
  } catch {
    return null;
  }
}

/**
 * پاک‌سازی ریدایرکت‌های یک محتوای حذف‌شده — هم مبدأ و هم مقصد؛ چون صفحهٔ مقصد
 * هم دیگر وجود ندارد، ریدایرکت به ۴۰۴ ختم می‌شود و باید برداشته شود.
 */
export async function clearSlugRedirects(
  contentType: RedirectContentType,
  slug: string
): Promise<void> {
  const s = (slug ?? "").trim();
  if (!s) return;
  try {
    await db.slugRedirect.deleteMany({ where: { contentType, OR: [{ fromSlug: s }, { toSlug: s }] } });
  } catch {
    /* best-effort */
  }
}

/**
 * پاک‌سازی مبدأ هنگام ساخت محتوای جدید — اگر محتوای تازه‌ای اسلاگ قدیمیِ
 * ریدایرکت‌شده را تصاحب کند، آن نشانی دیگر نباید به جایی دیگر برود.
 */
export async function takeSlugAddress(
  contentType: RedirectContentType,
  slug: string
): Promise<void> {
  const s = (slug ?? "").trim();
  if (!s) return;
  try {
    await db.slugRedirect.deleteMany({ where: { contentType, fromSlug: s } });
  } catch {
    /* best-effort */
  }
}
