import { NextRequest, NextResponse } from "next/server";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import {
  compressOriginalImageBuffer,
  getOrCreateCardThumb,
  getOrCreateThumb,
  relFromUploadUrl,
  UPLOADS_ROOT,
} from "@/lib/media-thumbs";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * بهینه‌سازی گروهی عکس‌های موجود در رسانه‌ها و کش بندانگشتی (sharp — سمت سرور):
 * - JPEG/WEBP: کیفیت ۹۰ بدون افت محسوس کیفیت بصری
 * - PNG: compressionLevel ۹ (بدون افت کیفیت و با حفظ آلفا)
 * - عکس‌های بزرگ‌تر از ۲۵۶۰px به داخل همان کادر کوچک می‌شوند (نسبت حفظ است)
 * - بندانگشتی‌های پنل (.thumbs-v2) و کارت‌های سایت (.thumbs-cards-v2، WebP کیفیت ۸۰) بازساخته می‌شوند
 */

const MEDIA_DIR = path.join(UPLOADS_ROOT, "media");
const MAX_PER_RUN = 500;
const MIN_SAVING_RATIO = 0.03;
const COMPRESS_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

async function collectDiskMediaUrls(dir: string, acc: string[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      await collectDiskMediaUrls(full, acc);
    } else if (ent.isFile() && COMPRESS_EXT.has(path.extname(ent.name).toLowerCase())) {
      const rel = path.relative(UPLOADS_ROOT, full).replace(/\\/g, "/");
      acc.push(`/uploads/${rel}`);
    }
  }
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const rows = await db.galleryImage.findMany({
      select: { url: true },
      orderBy: { id: "desc" },
      take: MAX_PER_RUN,
    });

    const diskUrls: string[] = [];
    await collectDiskMediaUrls(MEDIA_DIR, diskUrls);

    const uniqueUrls = [...new Set([...rows.map((r) => r.url), ...diskUrls])]
      .filter((u) => u.startsWith("/uploads/media/"))
      .slice(0, MAX_PER_RUN);

    let checked = 0;
    let compressed = 0;
    let thumbsCached = 0;
    let skipped = 0;
    let savedBytes = 0;
    const details: string[] = [];

    for (const url of uniqueUrls) {
      const rel = relFromUploadUrl(url);
      if (!rel) {
        skipped += 1;
        continue;
      }
      const file = path.resolve(UPLOADS_ROOT, rel);
      if (!file.startsWith(UPLOADS_ROOT + path.sep)) {
        skipped += 1;
        continue;
      }
      const ext = path.extname(file).toLowerCase();
      if (!COMPRESS_EXT.has(ext)) {
        skipped += 1;
        continue;
      }

      let buf: Buffer;
      try {
        const st = await stat(file);
        if (!st.isFile()) {
          skipped += 1;
          continue;
        }
        buf = await readFile(file);
      } catch {
        skipped += 1;
        continue;
      }
      checked += 1;

      try {
        const out = await compressOriginalImageBuffer(buf, ext);
        if (out.length < buf.length * (1 - MIN_SAVING_RATIO)) {
          await writeFile(file, out);
          compressed += 1;
          savedBytes += buf.length - out.length;
          details.push(
            `${path.basename(file)}: ${(buf.length / 1024).toFixed(0)}KB → ${(out.length / 1024).toFixed(0)}KB`
          );
        } else {
          skipped += 1;
        }
        // بازتولید کش بندانگشتی پنل (.thumbs-v2) و کارت‌های عمومی (.thumbs-cards-v2 با WebP باکیفیت)
        await Promise.all([getOrCreateThumb(file, rel, true), getOrCreateCardThumb(file, rel, true)]);
        thumbsCached += 1;
      } catch {
        skipped += 1;
      }
    }

    await logAudit(
      "مدیر",
      "update",
      "رسانه‌ها",
      "compress",
      `فشرده‌سازی: ${compressed} فایل اصلی فشرده شد، ${thumbsCached} بندانگشتی کش شد، ${savedBytes} بایت صرفه‌جویی`
    );

    return NextResponse.json({
      ok: true,
      total: uniqueUrls.length,
      checked,
      compressed,
      thumbsCached,
      skipped,
      savedBytes,
      details: details.slice(0, 20),
    });
  } catch (e) {
    console.error("[admin-media:compress]", e);
    return apiErr("خطای سرور در فشرده‌سازی تصاویر.", 500);
  }
}
