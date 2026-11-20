import sharp from "sharp";

/**
 * بازتولید اجباری تصویر آپلودی با همان خط لولهٔ فشرده‌سازی سایت
 * (سیاست ضد محتوای پنهان — ۲۰۲۶-۱۱-۰۸).
 *
 * هدف: بایت‌های اصلیِ فایل آپلودشده هرگز روی دیسک ذخیره نشوند — تصویر
 * decode و دوباره encode می‌شود:
 *  - متادیتا (EXIF/GPS، چانک‌های اضافهٔ PNG/GIF، دادهٔ پیوست‌شده در انتهای
 *    فایل و پلی‌گلات‌ها) کاملاً حذف می‌شود (sharp بدون withMetadata می‌نویسد)؛
 *  - بازکدگذاریِ lossy (JPEG mozjpeg ۸۲ / WEBP ۸۲) استگانوگرافی LSB را هم
 *    تخریب می‌کند. PNG بازکدگذاری lossless است: متادیتا کامل پاک می‌شود ولی
 *    LSB پیکسلی عمدتاً باقی می‌ماند (اگر روزی سیاست سخت‌گیرتر خواسته شد،
 *    PNG به WEBP تبدیل شود — با تغییر فرمت/آدرس همراه است)؛
 *  - تصاویر بزرگ‌تر از ۲۵۶۰px داخل همان کادر کوچک می‌شوند (نسبت حفظ).
 *
 * همان تنظیمات دکمهٔ «فشرده‌سازی عکس‌ها» پنل رسانه‌ها — خروجی حتی اگر از
 * ورودی بزرگ‌تر باشد جایگزین می‌شود (مهم ذخیره‌نشدن بایت اصلی است، نه حجم).
 *
 * SVG در مسیر رسانه‌ها از قبل به PNG رستر می‌شود (ضد Stored-XSS) و به این
 * تابع نمی‌رسد. GIF/WEBP انیمیشنی با animated:true دوباره encode می‌شوند تا
 * انیمیشن حفظ شود (نیازمند cgif که در بیلد فعلی موجود است).
 */
export async function regenerateImage(
  buf: Buffer,
  format: "jpeg" | "png" | "webp" | "gif",
  opts?: { animated?: boolean }
): Promise<Buffer> {
  const animated = opts?.animated ?? false;
  let pipeline = sharp(buf, animated ? { animated: true } : {}).rotate();
  if (format === "png") pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
  else if (format === "webp") pipeline = pipeline.webp({ quality: 82 });
  else if (format === "gif") pipeline = pipeline.gif();
  else pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
  return pipeline
    .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
    .toBuffer();
}

/** نگاشت MIME اسنیف‌شده به فرمت خروجی بازتولید. */
export function mimeToRegenFormat(mime: string): "jpeg" | "png" | "webp" | "gif" | null {
  if (mime === "image/jpeg") return "jpeg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return null;
}

/** نگاشت پسوند فایل به فرمت خروجی بازتولید. */
export function extToRegenFormat(ext: string): "jpeg" | "png" | "webp" | "gif" | null {
  const e = ext.toLowerCase();
  if (e === "jpg" || e === "jpeg") return "jpeg";
  if (e === "png") return "png";
  if (e === "webp") return "webp";
  if (e === "gif") return "gif";
  return null;
}
