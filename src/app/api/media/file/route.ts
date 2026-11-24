import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import {
  cleanUploadRel,
  getOrCreateCardThumb,
  getOrCreateThumb,
  MEDIA_MIME,
  uploadDiskPath,
} from "@/lib/media-thumbs";

export const dynamic = "force-dynamic";

/**
 * GET /api/media/file?p=<مسیر نسبی زیر public/uploads>[&thumb=1|2]
 *
 * سرو پویای فایل‌های /uploads:
 * - بدون thumb: فایل اصلی
 * - thumb=1: بندانگشتی کوچک کتابخانه رسانه (پنل ادمین) — هر بار اعتبارسنجی می‌شود تا ادمین همیشه نسخهٔ تازه ببیند
 * - thumb=2: بندانگشتی WebP باکیفیت هم‌ابعاد کارت‌های عمومی سایت (.thumbs-cards-v2) —
 *   کش مرورگر ۴ ساعت + stale-while-revalidate ۷ روز: بازدید تکرار بدون هیچ درخواست شبکه
 *   و نمایش فوری از کُش، به‌روزرسانی در پس‌زمینه. (قبلاً max-age=0 و must-revalidate
 *   بود یعنی برای هر عکسِ هر بازدید یک رفت‌وبرگشت اعتبارسنجی — علت اصلی احساس کندی.)
 * با ETag بر پایهٔ زمان تغییر فایل، بعد از بازتولید کش نسخهٔ تازه سرو می‌شود.
 */

const notFound = () => new NextResponse("فایل یافت نشد.", { status: 404 });

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams.get("p") ?? "";
  const thumb = req.nextUrl.searchParams.get("thumb") ?? "";

  const clean = cleanUploadRel(p);
  if (!clean) return notFound();

  const target = uploadDiskPath(clean);
  if (!target) {
    return new NextResponse("مسیر مجاز نیست.", { status: 403 });
  }

  try {
    const st = await stat(target);
    if (!st.isFile()) return notFound();

    if (thumb === "1" || thumb === "2") {
      const result =
        thumb === "2"
          ? await getOrCreateCardThumb(target, clean)
          : await getOrCreateThumb(target, clean);
      const etag = `"t${thumb}-${Math.floor(st.mtimeMs)}-${Math.floor(result.mtimeMs)}-${result.size}"`;
      // کارت‌های سایت: کش بلند مرورگر (۴ ساعت تازه + ۷ روز نمایش کهنه با به‌روزرسانی پس‌زمینه).
      // پنل ادمین (thumb=1): اعتبارسنجی همیشگی — بعد از جایگزینی/فشرده‌سازی، ادمین فوراً نسخهٔ جدید می‌بیند.
      const cacheControl =
        thumb === "2"
          ? "public, max-age=14400, stale-while-revalidate=604800"
          : "public, max-age=0, must-revalidate";
      if (req.headers.get("if-none-match") === etag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            ETag: etag,
            "Cache-Control": cacheControl,
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
      return new NextResponse(new Uint8Array(result.buf), {
        headers: {
          "Content-Type": result.contentType,
          "Content-Length": String(result.size),
          ETag: etag,
          "Cache-Control": cacheControl,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const buf = await readFile(target);
    // آواتارها نام تصادفیِ هر بارگذاری دارند → URL جدید یعنی فایل جدید؛ کش
    // بلند (۳۰ روز) امن است. سایر فایل‌ها با ETag و stale-while-revalidate سرو می‌شوند تا هیروها سریع باز شوند.
    const isAvatar = clean.startsWith("avatars/");
    const fileEtag = `"f-${Math.floor(st.mtimeMs)}-${st.size}"`;
    const cacheControl = isAvatar
      ? "public, max-age=2592000"
      : "public, max-age=300, stale-while-revalidate=86400";
    if (!isAvatar && req.headers.get("if-none-match") === fileEtag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: fileEtag,
          "Cache-Control": cacheControl,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": MEDIA_MIME[path.extname(target).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": String(st.size),
        ETag: fileEtag,
        "Cache-Control": cacheControl,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
