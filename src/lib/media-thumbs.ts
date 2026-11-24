import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

function resolveUploadsRoot(): string {
  const candidates = [
    path.join(process.cwd(), "public", "uploads"),
    path.resolve(process.cwd(), ".next", "standalone", "public", "uploads"),
    path.resolve(process.cwd(), "..", "public", "uploads"),
    path.resolve(process.cwd(), "..", "..", "public", "uploads"),
    "/app/applet/public/uploads",
    "/app/public/uploads",
  ];
  for (const dir of candidates) {
    try {
      if (existsSync(path.join(dir, "media"))) return dir;
    } catch {
      /* ignore */
    }
  }
  for (const dir of candidates) {
    try {
      if (existsSync(dir)) return dir;
    } catch {
      /* ignore */
    }
  }
  return path.join(process.cwd(), "public", "uploads");
}

export const UPLOADS_ROOT = resolveUploadsRoot();
/** نسخهٔ تنظیمات کُش: با هر تغییر پارامترهای فشرده‌سازی بالا می‌رود تا
 *  کُش‌های قدیمیِ سرورهای دیپلوی‌شده به‌طور خودکار بی‌اعتبار شوند (پوشهٔ جدید، بازتولید تازه). */
const THUMBS_CACHE_VERSION = "v2";
/** کش بندانگشتی خیلی کوچک برای پنل ادمین (?thumb=1) */
export const THUMBS_ROOT = path.join(UPLOADS_ROOT, `.thumbs-${THUMBS_CACHE_VERSION}`);
/** کش بندانگشتی باکیفیت و هم‌ابعاد کارت‌های عمومی سایت (?thumb=2، WebP) */
export const THUMBS_CARD_ROOT = path.join(UPLOADS_ROOT, `.thumbs-cards-${THUMBS_CACHE_VERSION}`);

const THUMB_MAX_DIM = 220;
/** حداکثر ابعاد نمایشی کارت‌های سایت (کارت ویژه ۵۶۰px، کارت شبکه ۳۸۰px) */
const CARD_THUMB_MAX_DIM = 580;
const ORIGINAL_MAX_DIM = 2560;
const THUMB_COMPRESS_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export const MEDIA_MIME: Record<string, string> = {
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

/** پاک‌سازی مسیر نسبی داخل uploads (جلوگیری از path traversal و دسترسی مستقیم به پوشه‌های کش .thumbs). */
export function cleanUploadRel(raw: string): string {
  const parts = raw
    .replace(/\\/g, "/")
    .split("/")
    .filter((s) => s && s !== "." && s !== "..");
  if (parts.length === 0 || parts.some((s) => s.startsWith(".thumbs"))) return "";
  return parts.join("/");
}

/** استخراج مسیر نسبی از URL `/uploads/...` */
export function relFromUploadUrl(url: string): string {
  if (!url.startsWith("/uploads/")) return "";
  return cleanUploadRel(url.slice("/uploads/".length));
}

export function uploadDiskPath(rel: string): string | null {
  const clean = cleanUploadRel(rel);
  if (!clean) return null;
  const target = path.resolve(UPLOADS_ROOT, clean);
  if (!target.startsWith(UPLOADS_ROOT + path.sep)) return null;
  return target;
}

export function thumbDiskPath(rel: string): string | null {
  const clean = cleanUploadRel(rel);
  if (!clean) return null;
  const target = path.resolve(THUMBS_ROOT, clean);
  if (!target.startsWith(THUMBS_ROOT + path.sep)) return null;
  return target;
}

export function cardThumbDiskPath(rel: string): string | null {
  const clean = cleanUploadRel(rel);
  if (!clean) return null;
  const target = path.resolve(THUMBS_CARD_ROOT, `${clean}.webp`);
  if (!target.startsWith(THUMBS_CARD_ROOT + path.sep)) return null;
  return target;
}

/**
 * بهینه‌سازی تصویر اصلی با کیفیت بالا (بدون افت محسوس کیفیت بصری).
 */
export async function compressOriginalImageBuffer(buf: Buffer, extWithDot: string): Promise<Buffer> {
  const ext = extWithDot.toLowerCase();
  if (!THUMB_COMPRESS_EXT.has(ext)) return buf;
  let pipeline = sharp(buf)
    .rotate()
    .resize({ width: ORIGINAL_MAX_DIM, height: ORIGINAL_MAX_DIM, fit: "inside", withoutEnlargement: true });
  if (ext === ".png") {
    pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
  } else if (ext === ".webp") {
    pipeline = pipeline.webp({ quality: 90, smartSubsample: true });
  } else {
    pipeline = pipeline.jpeg({ quality: 90, mozjpeg: true });
  }
  return pipeline.toBuffer();
}

/**
 * تولید بافر بندانگشتی خیلی کوچک (حداکثر ۲۲۰px) برای کتابخانهٔ رسانهٔ پنل.
 */
export async function buildThumbBuffer(buf: Buffer, extWithDot: string): Promise<Buffer> {
  const ext = extWithDot.toLowerCase();
  let pipeline = sharp(buf)
    .rotate()
    .resize({ width: THUMB_MAX_DIM, height: THUMB_MAX_DIM, fit: "inside", withoutEnlargement: true });
  if (ext === ".png") {
    pipeline = pipeline.png({ compressionLevel: 9, palette: true, quality: 72 });
  } else if (ext === ".webp") {
    pipeline = pipeline.webp({ quality: 64, effort: 5 });
  } else {
    pipeline = pipeline.jpeg({ quality: 65, mozjpeg: true });
  }
  return pipeline.toBuffer();
}

/**
 * تولید بافر بندانگشتی کارت‌های سایت (حداکثر ۵۸۰px، WebP).
 *
 * کیفیت ۸۰ + smartSubsample + effort ۶: در مطالعهٔ SSIM روی ۸ تصویر واقعی
 * کتابخانه، این نقطه میانگین ~۳۷٪ حجم کمتر نسبت به کیفیت ۹۰ داشت با SSIM ≥ 0.94
 * در مقایسه با مرجع بی‌افت (افت نامحسوس در ابعاد نمایش ۳۸۰–۵۶۰px کارت‌ها).
 * کش در پوشهٔ `.thumbs-cards-v2` نگه‌داری می‌شود (نسخه در نام پوشه).
 */
export async function buildCardThumbBuffer(buf: Buffer): Promise<Buffer> {
  return sharp(buf)
    .rotate()
    .resize({ width: CARD_THUMB_MAX_DIM, height: CARD_THUMB_MAX_DIM, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, smartSubsample: true, effort: 6 })
    .toBuffer();
}

/**
 * برگرداندن بندانگشتی پنل ادمین از پوشهٔ جداگانه (.thumbs-v2).
 */
export async function getOrCreateThumb(
  originalPath: string,
  rel: string,
  forceRebuild = false
): Promise<{ buf: Buffer; size: number; contentType: string; mtimeMs: number }> {
  const ext = path.extname(originalPath).toLowerCase();
  const contentType = MEDIA_MIME[ext] ?? "application/octet-stream";

  const origStat = await stat(originalPath);
  if (!THUMB_COMPRESS_EXT.has(ext)) {
    const origBuf = await readFile(originalPath);
    return { buf: origBuf, size: origBuf.length, contentType, mtimeMs: origStat.mtimeMs };
  }

  const tPath = thumbDiskPath(rel);
  if (!tPath) {
    const origBuf = await readFile(originalPath);
    return { buf: origBuf, size: origBuf.length, contentType, mtimeMs: origStat.mtimeMs };
  }

  if (!forceRebuild) {
    try {
      const thumbStat = await stat(tPath);
      if (thumbStat.isFile() && thumbStat.size > 0 && thumbStat.mtimeMs >= origStat.mtimeMs) {
        const cached = await readFile(tPath);
        return { buf: cached, size: thumbStat.size, contentType, mtimeMs: thumbStat.mtimeMs };
      }
    } catch {
      /* cache miss — build below */
    }
  }

  const origBuf = await readFile(originalPath);
  let out: Buffer;
  try {
    out = await buildThumbBuffer(origBuf, ext);
  } catch {
    return { buf: origBuf, size: origBuf.length, contentType, mtimeMs: origStat.mtimeMs };
  }
  let mtimeMs = origStat.mtimeMs;
  try {
    await mkdir(path.dirname(tPath), { recursive: true });
    await writeFile(tPath, out);
    const writtenStat = await stat(tPath);
    mtimeMs = writtenStat.mtimeMs;
  } catch {
    /* read-only or ephemeral filesystem — still return compressed buffer */
  }
  return { buf: out, size: out.length, contentType, mtimeMs };
}

/**
 * برگرداندن بندانگشتی باکیفیت کارت‌های عمومی سایت (WebP در پوشهٔ `.thumbs-cards-v2`).
 */
export async function getOrCreateCardThumb(
  originalPath: string,
  rel: string,
  forceRebuild = false
): Promise<{ buf: Buffer; size: number; contentType: string; mtimeMs: number }> {
  const ext = path.extname(originalPath).toLowerCase();
  const origContentType = MEDIA_MIME[ext] ?? "application/octet-stream";

  const origStat = await stat(originalPath);
  if (!THUMB_COMPRESS_EXT.has(ext)) {
    const origBuf = await readFile(originalPath);
    return { buf: origBuf, size: origBuf.length, contentType: origContentType, mtimeMs: origStat.mtimeMs };
  }

  const cPath = cardThumbDiskPath(rel);
  if (!cPath) {
    const origBuf = await readFile(originalPath);
    return { buf: origBuf, size: origBuf.length, contentType: origContentType, mtimeMs: origStat.mtimeMs };
  }

  if (!forceRebuild) {
    try {
      const thumbStat = await stat(cPath);
      if (thumbStat.isFile() && thumbStat.size > 0 && thumbStat.mtimeMs >= origStat.mtimeMs) {
        const cached = await readFile(cPath);
        return { buf: cached, size: thumbStat.size, contentType: "image/webp", mtimeMs: thumbStat.mtimeMs };
      }
    } catch {
      /* cache miss — build below */
    }
  }

  const origBuf = await readFile(originalPath);
  let out: Buffer;
  try {
    out = await buildCardThumbBuffer(origBuf);
  } catch {
    return { buf: origBuf, size: origBuf.length, contentType: origContentType, mtimeMs: origStat.mtimeMs };
  }
  let mtimeMs = origStat.mtimeMs;
  try {
    await mkdir(path.dirname(cPath), { recursive: true });
    await writeFile(cPath, out);
    const writtenStat = await stat(cPath);
    mtimeMs = writtenStat.mtimeMs;
  } catch {
    /* read-only or ephemeral filesystem — still return compressed buffer */
  }
  return { buf: out, size: out.length, contentType: "image/webp", mtimeMs };
}

async function countFilesRecursive(dir: string): Promise<number> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  let count = 0;
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) count += await countFilesRecursive(full);
    else if (ent.isFile()) count += 1;
  }
  return count;
}

/** پاک‌سازی کامل پوشه‌های کش بندانگشتی — همهٔ نسخه‌ها (.thumbs* و .thumbs-cards*). */
export async function clearAllThumbCaches(): Promise<{ cleared: number }> {
  let entries;
  try {
    entries = await readdir(UPLOADS_ROOT, { withFileTypes: true });
  } catch {
    return { cleared: 0 };
  }
  const cacheDirs = entries.filter((e) => e.isDirectory() && e.name.startsWith(".thumbs")).map((e) => path.join(UPLOADS_ROOT, e.name));
  const counts = await Promise.all(cacheDirs.map((d) => countFilesRecursive(d)));
  await Promise.all(cacheDirs.map((d) => rm(d, { recursive: true, force: true })));
  return { cleared: counts.reduce((a, b) => a + b, 0) };
}

/** حذف فایل‌های کش‌شدهٔ بندانگشتی هنگام حذف، تغییر نام یا جایگزینی تصویر اصلی. */
export async function invalidateThumbByUrl(url: string): Promise<void> {
  const rel = relFromUploadUrl(url);
  if (!rel) return;
  const targets = [thumbDiskPath(rel), cardThumbDiskPath(rel)].filter(Boolean) as string[];
  await Promise.all(
    targets.map(async (p) => {
      try {
        await unlink(p);
      } catch {
        /* ignore ENOENT */
      }
    })
  );
}
