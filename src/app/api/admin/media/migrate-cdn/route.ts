import { NextRequest, NextResponse } from "next/server";
import { readdir, readFile, writeFile, unlink, rmdir, mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * مهاجرت یک‌بارهٔ تصاویر image-search-mcp:
 *   /cdn/image-search-mcp/images-ppt/*  →  /uploads/media/migrated/*
 * فایل‌ها با sharp فشرده می‌شوند (jpeg mozjpeg ۸۲ / png / webp، سقف ۲۵۶۰px)،
 * به پوشهٔ رسانه‌ها منتقل می‌شوند و همهٔ ستون‌های متنی دیتابیس که آدرس قدیمی
 * را دارند به آدرس جدید به‌روزار می‌شوند (SQLite REPLACE — idempotent).
 */

const OLD_PREFIX = "/cdn/image-search-mcp/images-ppt/";
const NEW_PREFIX = "/uploads/media/migrated/";
const SRC_DIR = path.join(process.cwd(), "public", "cdn", "image-search-mcp", "images-ppt");
const DEST_DIR = path.join(process.cwd(), "public", "uploads", "media", "migrated");

const COMPRESS_EXT = new Set(["jpg", "jpeg", "png", "webp"]);

/** ستون‌های متنی که ممکن است آدرس تصویر در آن‌ها باشد */
const DB_TARGETS: [table: string, column: string][] = [
  ["Article", "cover"],
  ["Article", "content"],
  ["Report", "cover"],
  ["Report", "content"],
  ["Report", "images"],
  ["Report", "stats"],
  ["Program", "image"],
  ["Program", "summary"],
  ["Program", "description"],
  ["Program", "itinerary"],
  ["Program", "meals"],
  ["Program", "gear"],
  ["Program", "faq"],
  ["Program", "includes"],
  ["Program", "excludes"],
  ["Peak", "image"],
  ["Peak", "description"],
  ["Peak", "route"],
  ["GalleryImage", "url"],
  ["GalleryImage", "caption"],
  ["GalleryImage", "description"],
  ["TeamMember", "image"],
  ["TeamMember", "bio"],
  ["Setting", "value"],
  ["Member", "avatar"],
  ["Member", "docsJson"],
];

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  let moved = 0;
  let savedBytes = 0;
  const fileReports: string[] = [];

  try {
    // ── ۱) انتقال + فشرده‌سازی فایل‌ها ──
    let names: string[] = [];
    try {
      names = await readdir(SRC_DIR);
    } catch {
      names = []; // پوشهٔ مبدأ نیست — مهاجرت قبلاً انجام شده
    }
    if (names.length > 0) await mkdir(DEST_DIR, { recursive: true });

    for (const name of names) {
      const ext = path.extname(name).replace(".", "").toLowerCase();
      const src = path.join(SRC_DIR, name);
      const dest = path.join(DEST_DIR, name);
      let out: Buffer;
      try {
        const buf = await readFile(src);
        if (COMPRESS_EXT.has(ext)) {
          let pipeline = sharp(buf).rotate();
          if (ext === "png") pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true });
          else if (ext === "webp") pipeline = pipeline.webp({ quality: 82 });
          else pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
          out = await pipeline
            .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
            .toBuffer();
          if (out.length >= buf.length) out = Buffer.from(buf);
        } else {
          out = Buffer.from(await readFile(src).catch(() => Buffer.alloc(0)));
          if (out.length === 0) continue; // فایل ناخوانا — رد شود
        }
      } catch {
        continue; // فایل ناخوانا — رد شود
      }
      await writeFile(dest, out);
      await unlink(src).catch(() => {});
      fileReports.push(name);
      moved += 1;
    }

    // پوشهٔ مبدأ و والدش اگر خالی‌اند حذف شوند
    await rmdir(SRC_DIR).catch(() => {});
    await rmdir(path.dirname(SRC_DIR)).catch(() => {});

    // ── ۱٫۵) ثبت فایل‌های منتقل‌شده در کتابخانهٔ رسانه (پوشهٔ «migrated») ──
    // idempotent: فایلی که رکوردش هست دوباره ساخته نمی‌شود
    const dateLabel = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
    let registered = 0;
    const destFiles = await readdir(DEST_DIR).catch(() => []);
    for (const name of destFiles) {
      const url = `${NEW_PREFIX}${name}`;
      const exists = await db.galleryImage.findFirst({ where: { url }, select: { id: true } });
      if (exists) continue;
      const stem = name.replace(/\.[^.]+$/, "");
      await db.galleryImage.create({
        data: {
          url,
          title: stem,
          dateLabel,
          location: "",
          peak: "",
          photographer: "",
          category: "سایر",
          tall: false,
          alt: stem,
          caption: "",
          description: "",
          folder: "migrated",
          tags: "[]",
        },
      });
      registered += 1;
    }
    // همهٔ ردیف‌هایی که آدرس جدید دارند در پوشهٔ «migrated» جمع می‌شوند
    const movedToFolder = await db.galleryImage.updateMany({
      where: { url: { startsWith: "/uploads/media/migrated/" }, NOT: { folder: "migrated" } },
      data: { folder: "migrated" },
    });
    registered += movedToFolder.count;

    // ── ۲) به‌روزرسانی ارجاع‌های دیتابیس ──
    let dbUpdated = 0;
    for (const [table, column] of DB_TARGETS) {
      try {
        const count = await db.$executeRawUnsafe(
          `UPDATE "${table}" SET "${column}" = REPLACE("${column}", ?, ?) WHERE "${column}" LIKE ?`,
          OLD_PREFIX,
          NEW_PREFIX,
          `%${OLD_PREFIX}%`
        );
        dbUpdated += count;
      } catch {
        /* ستون/جدول موجود نیست — بی‌خیال */
      }
    }

    await logAudit(
      "مدیر",
      "update",
      "رسانه‌ها",
      "migrate-cdn",
      `مهاجرت تصاویر image-search: ${moved} فایل منتقل شد، ${registered} رکورد رسانه ساخته شد، ${dbUpdated} ارجاع دیتابیس به‌روز شد`
    );

    return NextResponse.json({
      ok: true,
      moved,
      registered,
      fileReports: fileReports.slice(0, 50),
      dbUpdated,
      oldPrefix: OLD_PREFIX,
      newPrefix: NEW_PREFIX,
    });
  } catch (e) {
    console.error("[admin-media:migrate-cdn]", e);
    return apiErr("خطای سرور در مهاجرت تصاویر.", 500);
  }
}

/** GET — شمارش ارجاع‌های باقی‌مانده به مسیر قدیمی (برای راستی‌آزمایی) */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  let remaining = 0;
  for (const [table, column] of DB_TARGETS) {
    try {
      const count = await db.$queryRawUnsafe<{ c: number }[]>(
        `SELECT COUNT(*) as c FROM "${table}" WHERE "${column}" LIKE ?`,
        `%${OLD_PREFIX}%`
      );
      remaining += Number(count[0]?.c ?? 0);
    } catch {
      /* بی‌خیال */
    }
  }
  const stillOnDisk = await readdir(SRC_DIR).then((f) => f.length).catch(() => 0);
  return NextResponse.json({ ok: true, remaining, stillOnDisk });
}
