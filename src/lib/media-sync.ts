import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { getOrCreateThumb, relFromUploadUrl, UPLOADS_ROOT } from "@/lib/media-thumbs";

/**
 * همگام‌سازی کتابخانهٔ رسانه با پوشهٔ public/uploads/media (خواستهٔ صاحب سایت).
 *
 * کتابخانه (جدول galleryImage) باید آینهٔ دقیق فایل‌های دیسک باشد؛ سه مسیر
 * می‌توانند ناهمخوانی بسازند:
 *  - ریستور بکاپ قدیمی که فایلش بی‌رکورد مانده (مثل mountain-training-team.jpg)
 *  - کپی دستی/FTP فایل به پوشهٔ media
 *  - حذف فایل از دیسک بیرون از پنل (رکورد بی‌فایل می‌ماند)
 *
 * syncMediaLibrary هر دو سو را اصلاح می‌کند:
 *  - فایل روی دیسک بدون رکورد → رکورد جدید ساخته می‌شود (عنوان = نام فایل)
 *  - رکورد با نشانی /uploads/media/… که فایلش روی دیسک نیست → حذف می‌شود
 *  - رکوردهای با نشانی خارجی (http…) دست نمی‌خورند
 *
 * فراخوانی‌ها: دکمهٔ «بروزرسانی تصاویر» در پنل، بعد از هر آپلود/حذف، و بعد
 * از ریستور بخش «رسانه‌ها» — همه best-effort و بدون توقف عملیات اصلی.
 */

const MEDIA_ROOT = path.join(UPLOADS_ROOT, "media");
const MEDIA_URL_PREFIX = "/uploads/media/";
/** همان پسوندهای مجاز آپلود — فایل‌های دیگر (pdf و…) در کتابخانه رسانه جایی ندارند */
const SYNC_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const DEFAULT_FOLDER = "عمومی";
const DEFAULT_CATEGORY = "سایر";

export interface MediaSyncChange {
  url: string;
  title: string;
}

export interface MediaSyncResult {
  ok: boolean;
  /** تعداد فایل‌های تصویری روی دیسک */
  diskCount: number;
  /** تعداد رکوردهای جدول (فقط نشانی‌های محلی media) */
  dbCount: number;
  /** فایل‌هایی که رکورد جدید برایشان ساخته شد */
  added: MediaSyncChange[];
  /** رکوردهایی که فایلشان روی دیسک نبود و حذف شدند */
  removed: MediaSyncChange[];
  /** خطاهای غیرمرگبار (مثل شکست ساخت بندانگشکی) */
  errors: string[];
}

/** فهرست بازگشتی فایل‌های تصویری پوشهٔ media — پوشه‌های کش (.thumbs…) نادیده. */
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
    } else if (ent.isFile() && SYNC_EXT.has(path.extname(ent.name).toLowerCase())) {
      const rel = path.relative(UPLOADS_ROOT, full).replace(/\\/g, "/");
      acc.push(`/uploads/${rel}`);
    }
  }
}

/** برچسب تاریخ شمسی — از نام پوشهٔ ماه (2026-11) و در نبودش از mtime فایل. */
async function dateLabelFor(file: string): Promise<string> {
  const fmt = () => {
    try {
      return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
    } catch {
      return "";
    }
  };
  try {
    const dirName = path.basename(path.dirname(file));
    const m = dirName.match(/^(\d{4})-(\d{2})$/);
    if (m) {
      // روز ۱۵ ماه = نمایش مطمئن ماه در تقویم شمسی
      return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(
        new Date(Number(m[1]), Number(m[2]) - 1, 15)
      );
    }
    const st = await stat(file);
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(st.mtime);
  } catch {
    return fmt();
  }
}

/**
 * اجرای همگام‌سازی — هرگز throw نمی‌کند؛ خطاها در errors جمع می‌شوند و
 * ok=false فقط وقتی است که خود اسکن دیسک/دیتابیس شکست بخورد.
 */
export async function syncMediaLibrary(client: PrismaClient): Promise<MediaSyncResult> {
  const result: MediaSyncResult = {
    ok: true,
    diskCount: 0,
    dbCount: 0,
    added: [],
    removed: [],
    errors: [],
  };

  const diskUrls: string[] = [];
  try {
    await collectDiskMediaUrls(MEDIA_ROOT, diskUrls);
  } catch (e) {
    console.error("[media-sync:scan]", e);
    result.ok = false;
    result.errors.push("خواندن پوشهٔ رسانه‌ها روی دیسک ممکن نشد.");
    return result;
  }
  const diskSet = new Set(diskUrls);
  result.diskCount = diskUrls.length;

  let rows: { id: string; url: string; title: string; folder: string }[];
  try {
    rows = await client.galleryImage.findMany({ select: { id: true, url: true, title: true, folder: true } });
  } catch (e) {
    console.error("[media-sync:db]", e);
    result.ok = false;
    result.errors.push("خواندن کتابخانهٔ رسانه از دیتابیس ممکن نشد.");
    return result;
  }

  // رکوردهای محلیِ کتابخانه (نشانی /uploads/media/…) — نشانی‌های خارجی دست نمی‌خورند
  const localRows = rows.filter((r) => r.url.startsWith(MEDIA_URL_PREFIX));
  result.dbCount = localRows.length;
  const recordedUrls = new Set(rows.map((r) => r.url));

  // پوشهٔ منطقی پیش‌فرض برای فایل تازه: پرتکرارترین پوشهٔ رکوردهای همسایه در
  // همان دایرکتوری دیسک (مثلاً فایل ۲۰۲۶-۱۱ بی‌رکورد کنار همسایه‌های پوشهٔ
  // «۲۰۲۶-۱۱» ثبت می‌شود)؛ بدون همسایه → «عمومی»
  const folderVotesByDir = new Map<string, Map<string, number>>();
  for (const row of localRows) {
    const dir = row.url.slice(0, row.url.lastIndexOf("/") + 1);
    const folder = row.folder || DEFAULT_FOLDER;
    const votes = folderVotesByDir.get(dir) ?? new Map<string, number>();
    votes.set(folder, (votes.get(folder) ?? 0) + 1);
    folderVotesByDir.set(dir, votes);
  }
  const siblingFolderOf = (url: string): string => {
    const votes = folderVotesByDir.get(url.slice(0, url.lastIndexOf("/") + 1));
    if (!votes || votes.size === 0) return DEFAULT_FOLDER;
    return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };

  // ۱) فایل‌های بی‌رکورد → ثبت
  for (const url of diskUrls) {
    if (recordedUrls.has(url)) continue;
    const rel = relFromUploadUrl(url);
    const diskFile = rel ? path.resolve(UPLOADS_ROOT, rel) : null;
    if (!diskFile || !diskFile.startsWith(MEDIA_ROOT + path.sep)) continue;
    try {
      const title = path.basename(url).replace(/\.[^.]+$/, "");
      const dateLabel = await dateLabelFor(diskFile);
      await client.galleryImage.create({
        data: {
          url,
          title,
          dateLabel,
          location: "",
          peak: "",
          photographer: "",
          category: DEFAULT_CATEGORY,
          tall: false,
          alt: "",
          caption: "",
          description: "",
          folder: siblingFolderOf(url),
          tags: "[]",
        },
      });
      result.added.push({ url, title });
    } catch (e) {
      console.error("[media-sync:add]", url, e);
      result.errors.push(`ثبت ${url} ناموفق بود.`);
      continue;
    }
    // بندانگشکی پنل — best-effort (کارت‌های سایت در اولین نمایش ساخته می‌شوند)
    if (rel) await getOrCreateThumb(diskFile, rel, false).catch(() => undefined);
  }

  // ۲) رکوردهای بی‌فایل → حذف
  for (const row of localRows) {
    if (diskSet.has(row.url)) continue;
    try {
      await client.galleryImage.delete({ where: { id: row.id } });
      result.removed.push({ url: row.url, title: row.title });
    } catch (e) {
      console.error("[media-sync:remove]", row.url, e);
      result.errors.push(`حذف رکورد ${row.title || row.url} ناموفق بود.`);
    }
  }

  return result;
}
