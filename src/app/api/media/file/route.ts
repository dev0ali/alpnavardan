import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

/**
 * GET /api/media/file?p=<مسیر نسبی زیر public/uploads>
 *
 * سرو پویای فایل‌های /uploads برای پیش‌نمایشِ پنل ادمین (previewSrc).
 *
 * - مسیر با حذف قطعه‌های «.» و «..» و resolve+startsWith داخل
 *   public/uploads قفل می‌شود (path traversal ممکن نیست).
 * - محتوای این پوشه اساساً عمومی است (همان فایل‌ها از /uploads/... هم
 *   بدون احراز سرو می‌شوند)؛ پس این مسیر هم احراز نمی‌خواهد.
 * - Cache-Control: no-store — بعد از rename/آپلود، پنل همیشه نسخهٔ
 *   تازه می‌گیرد و کش مرورگر تصویر کهنه نشان نمی‌دهد.
 */

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".gpx": "application/gpx+xml",
  ".pdf": "application/pdf",
};

const notFound = () => new NextResponse("فایل یافت نشد.", { status: 404 });

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams.get("p") ?? "";
  // پاک‌سازی قطعه‌های مسیر — بدون نقطه‌گذری
  const clean = p
    .replace(/\\/g, "/")
    .split("/")
    .filter((s) => s && s !== "." && s !== "..")
    .join("/");
  if (!clean) return notFound();

  const root = path.join(process.cwd(), "public", "uploads");
  const target = path.resolve(root, clean);
  if (!target.startsWith(root + path.sep)) {
    return new NextResponse("مسیر مجاز نیست.", { status: 403 });
  }

  try {
    const st = await stat(target);
    if (!st.isFile()) return notFound();
    const buf = await readFile(target);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": MIME[path.extname(target).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": String(st.size),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
