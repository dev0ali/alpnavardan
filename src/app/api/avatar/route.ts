import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { getSessionUser } from "@/lib/auth";
import { UPLOADS_ROOT } from "@/lib/media-thumbs";

export const dynamic = "force-dynamic";

/**
 * POST /api/avatar — آپلود عکس پروفایل برش‌خورده (multipart «file»).
 *
 * چرا فایل و نه base64 در دیتابیس؟ آواتار data-URL (~۳۸KB متن) در همهٔ
 * پاسخ‌های لیست (تیم خانه، نویسندهٔ مقاله/گزارش، سرپرست برنامه) تکرار
 * می‌شود و صفحات را سنگین می‌کند. این مسیر خروجی را به‌صورت «فایل» در
 * public/uploads/avatars ذخیره می‌کند و فقط URL کوتاه برمی‌گرداند.
 *
 * امنیت/پردازش — همان خط لولهٔ رسانه‌ها (سیاست ضد محتوای پنهان):
 *  - احراز هویت عضو (کوکی نشست) الزامی است
 *  - بایت اصلی هرگز روی دیسک نمی‌نشیند؛ decode + بازکدگذاری sharp
 *    (متادیتا/EXIF حذف، استگانوگرافی LSB تخریب)
 *  - خروجی «همیشه مربع» دقیقاً ۳۲۰×۳۲۰ (fit: cover) — حتی اگر تصویر
 *    غیرمربع مستقیم به این مسیر پست شود، از مرکز مربع برش می‌خورد؛
 *    نمایش دایره‌ای فقط با CSS (rounded-full + object-cover) انجام می‌شود
 *  - فشرده‌سازی نسبتاً بالا: JPEG کیفیت ۷۰ mozjpeg (~۵KB) — چون آواتار
 *    در ابعاد کوچک نمایش داده می‌شود، افت کیفیت محسوس نیست
 *  - نام با فرمت ثابت «av-<hex>.jpg» — تصادفی، غیرقابل حدس و با هر
 *    بارگذاری عوض می‌شود (فایل قبلی از دیسک پاک می‌شود؛ ر. ک. auth/profile)
 */
const MAX_BYTES = 4 * 1024 * 1024; // ۴ مگابایت ورودی
const MAX_DIM = 320;
const AVATAR_DIR = path.join(UPLOADS_ROOT, "avatars");

/** Basic magic-byte sniff (jpeg/png/webp) — client mime قابل اعتماد نیست. */
function sniffImage(buf: Uint8Array): "jpeg" | "png" | "webp" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length > 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (
    buf.length > 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  )
    return "webp";
  return null;
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "بدنه درخواست نامعتبر است." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "فایلی ارسال نشده است." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "حجم فایل بیش از ۴ مگابایت است." }, { status: 413 });
  }

  const raw = Buffer.from(await file.arrayBuffer());
  const kind = sniffImage(new Uint8Array(raw));
  if (!kind) {
    return NextResponse.json({ ok: false, error: "فقط تصویر JPG، PNG یا WEBP مجاز است." }, { status: 415 });
  }

  let jpeg: Buffer;
  try {
    // fit: "cover" ⇒ خروجی همیشه مربع ۳۲۰×۳۲۰ است؛ ورودی مربع (خروجی برش
    // دایره‌ای کلاینت) بدون تغییر کوچک می‌شود و ورودی غیرمربع از مرکز برش می‌خورد.
    jpeg = await sharp(raw, { failOn: "none" })
      .rotate()
      .resize({ width: MAX_DIM, height: MAX_DIM, fit: "cover", position: "centre" })
      .jpeg({ quality: 70, mozjpeg: true })
      .toBuffer();
  } catch (e) {
    console.error("[avatar-upload]", e);
    return NextResponse.json({ ok: false, error: "پردازش تصویر ممکن نشد." }, { status: 415 });
  }

  const name = `av-${randomBytes(6).toString("hex")}.jpg`;
  try {
    await mkdir(AVATAR_DIR, { recursive: true });
    await writeFile(path.join(AVATAR_DIR, name), jpeg);
  } catch (e) {
    console.error("[avatar-upload:write]", e);
    return NextResponse.json({ ok: false, error: "ذخیره‌سازی تصویر ناموفق بود." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, url: `/uploads/avatars/${name}` }, { headers: { "Cache-Control": "no-store" } });
}
