import { NextRequest, NextResponse } from "next/server";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * فشرده‌سازی گروهی عکس‌های موجود در رسانه‌ها (sharp — سمت سرور):
 * - JPEG: mozjpeg با کیفیت ۸۲
 * - PNG: compressionLevel ۹ (آلفا حفظ می‌شود)
 * - WEBP: کیفیت ۸۲
 * - عکس‌های بزرگ‌تر از ۲۵۶۰px به داخل همان کادر کوچک می‌شوند (نسبت حفظ است)
 * - فایل فقط زمانی بازنویسی می‌شود که دست‌کم ۵٪ کوچک‌تر شده باشد
 * - SVG و GIF دست‌نخورده می‌مانند
 */

const MEDIA_ROOT = path.join(process.cwd(), "public");
const MAX_PER_RUN = 500;
const MIN_SAVING_RATIO = 0.05;

function safePath(url: string): string | null {
  if (!url.startsWith("/uploads/media/")) return null;
  const target = path.resolve(MEDIA_ROOT, "." + url);
  if (!target.startsWith(path.resolve(MEDIA_ROOT, "uploads"))) return null; // path-escape guard
  return target;
}

const COMPRESS_EXT = new Set(["jpg", "jpeg", "png", "webp"]);

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const rows = await db.galleryImage.findMany({
      select: { id: true, url: true },
      orderBy: { id: "desc" },
      take: MAX_PER_RUN,
    });

    let checked = 0;
    let compressed = 0;
    let skipped = 0;
    let savedBytes = 0;
    const details: string[] = [];

    for (const row of rows) {
      const file = safePath(row.url);
      if (!file) {
        skipped += 1;
        continue;
      }
      const ext = path.extname(file).replace(".", "").toLowerCase();
      if (!COMPRESS_EXT.has(ext)) {
        skipped += 1;
        continue;
      }

      let buf: Buffer;
      try {
        buf = await readFile(file);
      } catch {
        skipped += 1;
        continue;
      }
      checked += 1;

      try {
        let pipeline = sharp(buf).rotate();
        if (ext === "png") pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
        else if (ext === "webp") pipeline = pipeline.webp({ quality: 82 });
        else pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });

        const out = await pipeline
          .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
          .toBuffer();

        // فقط وقتی به‌طور محسوس کوچک‌تر شده بازنویسی کن
        if (out.length < buf.length * (1 - MIN_SAVING_RATIO)) {
          await writeFile(file, out);
          compressed += 1;
          savedBytes += buf.length - out.length;
          details.push(`${path.basename(file)}: ${(buf.length / 1024).toFixed(0)}KB → ${(out.length / 1024).toFixed(0)}KB`);
        } else {
          skipped += 1;
        }
      } catch {
        skipped += 1; // فایل خراب — دست‌نخورده می‌ماند
      }
    }

    await logAudit(
      "مدیر",
      "update",
      "رسانه‌ها",
      "compress",
      `فشرده‌سازی: ${compressed} فایل فشرده شد، ${savedBytes} بایت صرفه‌جویی`
    );

    return NextResponse.json({
      ok: true,
      total: rows.length,
      checked,
      compressed,
      skipped,
      savedBytes,
      details: details.slice(0, 20),
    });
  } catch (e) {
    console.error("[admin-media:compress]", e);
    return apiErr("خطای سرور در فشرده‌سازی تصاویر.", 500);
  }
}
