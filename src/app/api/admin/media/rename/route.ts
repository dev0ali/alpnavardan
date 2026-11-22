import { NextRequest, NextResponse } from "next/server";
import { access, rename as fsRename } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { finglishFileBase } from "@/lib/filename";
import { logAudit } from "@/lib/audit";
import { getOrCreateThumb, invalidateThumbByUrl, relFromUploadUrl } from "@/lib/media-thumbs";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/media/rename — {id, name} → تغییر نام «واقعی» فایل رسانه.
 *
 * - فایل روی دیسک در همان پوشه rename می‌شود و url رکورد کتابچه به‌روز می‌شود؛
 *   پسوند فایل حفظ می‌شود (فرمت عوض نمی‌شود).
 * - همهٔ ستون‌های متنی دیتابیس که آدرس قدیمی را دارند با SQLite REPLACE
 *   به‌روز می‌شوند (همان فهرست migrate-cdn) — لینک‌های داخل مقالات،
 *   برنامه‌ها، قله‌ها، تنظیمات و… نمی‌شکنند.
 * - نام یکتا: اگر فایل/رکورد هم‌نام در همان پوشه باشد، پسوند -2، -3… اضافه
 *   می‌شود (مثل آپلود).
 * - فقط فایل‌های محلی /uploads/media/… قابل تغییر نام‌اند (آدرس خارجی رد).
 */

const MEDIA_ROOT = path.join(process.cwd(), "public");

/** ستون‌های متنی که ممکن است آدرس تصویر در آن‌ها باشد — هماهنگ با migrate-cdn */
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
  ["Setting", "value"],
  ["Member", "avatar"],
  ["Member", "docsJson"],
];

/** پاک‌سازی نام جدید فایل — فینگلیش (پچ ۲۰۲۶-۱۱-۰۸): حروف فارسی به لاتین
 *  برگردانده می‌شوند و هر نویسهٔ غیر انگلیسی حذف؛ نام ذخیره‌شده همیشه فقط
 *  لاتین/رقم/خط تیره است (هماهنگ با آپلود). */
function sanitizeStem(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  return finglishFileBase(base, "", 80);
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/** گریز نویسه‌های wildcard در الگوی LIKE (زیرخط در نام فایل‌ها رایج است). */
const likeEscape = (s: string) => s.replace(/([%_\\])/g, "\\$1");

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as { id?: string; name?: string } | null;
  const id = String(body?.id ?? "").trim();
  const nameIn = String(body?.name ?? "").trim();
  if (!id) return apiErr("شناسه تصویر الزامی است.");
  if (!nameIn) return apiErr("نام جدید فایل را وارد کنید.");

  try {
    const row = await db.galleryImage.findUnique({ where: { id } });
    if (!row) return apiErr("تصویر مورد نظر یافت نشد.", 404);

    const oldUrl = row.url;
    if (!oldUrl.startsWith("/uploads/media/")) {
      return apiErr("این تصویر یک فایل محلی کتابچهٔ رسانه نیست؛ تغییر نام ممکن نیست.", 400);
    }

    // مسیر امن روی دیسک
    const oldPath = path.resolve(MEDIA_ROOT, "." + oldUrl);
    if (!oldPath.startsWith(path.resolve(MEDIA_ROOT, "uploads"))) {
      return apiErr("مسیر فایل معتبر نیست.", 400);
    }

    const segments = oldUrl.split("/"); // ['', 'uploads', 'media', '<dir>', '<file>']
    const curName = segments.pop() ?? "";
    const dirUrl = segments.join("/"); // /uploads/media/<dir>
    const dot = curName.lastIndexOf(".");
    const ext = dot > 0 ? curName.slice(dot + 1).toLowerCase() : "";
    const curStem = dot > 0 ? curName.slice(0, dot) : curName;

    const stem = sanitizeStem(nameIn);
    if (!stem) return apiErr("نام جدید فایل معتبر نیست (حداقل یک نویسهٔ مجاز لازم است).");
    if (stem.length > 80) return apiErr("نام فایل حداکثر ۸۰ نویسه می‌تواند باشد.");
    if (stem === curStem) {
      // همان نام — کاری لازم نیست
      return NextResponse.json({ ok: true, url: oldUrl, item: { ...row }, updatedRefs: 0 });
    }

    // نگذاریم دو ردیف کتابچه به یک فایل وصل باشند (وگرنه ارجاع‌ها مبهم می‌شوند)
    const rowsOnFile = await db.galleryImage.count({ where: { url: oldUrl } });
    if (rowsOnFile > 1) {
      return apiErr("این فایل به بیش از یک ردیف کتابچه وصل است؛ ابتدا ردیف تکراری را حذف کنید.", 409);
    }

    // نام یکتا — هم دیسک، هم رکوردهای موجود (پسوند -2، -3…)
    const dirPath = path.dirname(oldPath);
    let target = ext ? `${stem}.${ext}` : stem;
    let n = 2;
    while (
      (await fileExists(path.join(dirPath, target))) ||
      (await db.galleryImage.findFirst({ where: { url: `${dirUrl}/${target}` }, select: { id: true } })) !== null
    ) {
      target = `${stem}-${n}.${ext}`;
      n += 1;
      if (n > 999) return apiErr("نام‌های هم‌شکل زیادند؛ نام دیگری انتخاب کنید.", 409);
    }
    const newUrl = `${dirUrl}/${target}`;

    // تغییر نام فایل روی دیسک + پاک‌سازی کش بندانگشتی قبلی و ساخت جدید
    const newDiskPath = path.join(dirPath, target);
    await fsRename(oldPath, newDiskPath);
    await invalidateThumbByUrl(oldUrl);
    const newRel = relFromUploadUrl(newUrl);
    if (newRel) await getOrCreateThumb(newDiskPath, newRel, true).catch(() => undefined);

    // به‌روزرسانی رکورد کتابچه
    const updated = await db.galleryImage.update({ where: { id }, data: { url: newUrl } });

    // به‌روزرسانی همهٔ ارجاع‌های متنی دیتابیس (idempotent — REPLACE دقیق است)
    let updatedRefs = 0;
    const pattern = `%${likeEscape(oldUrl)}%`;
    for (const [table, column] of DB_TARGETS) {
      try {
        updatedRefs += await db.$executeRawUnsafe(
          `UPDATE "${table}" SET "${column}" = REPLACE("${column}", ?, ?) WHERE "${column}" LIKE ? ESCAPE '\\'`,
          oldUrl,
          newUrl,
          pattern
        );
      } catch {
        /* ستون/جدول موجود نیست — بی‌خیال */
      }
    }

    await logAudit(
      "مدیر",
      "update",
      "تصویر رسانه",
      id,
      `تغییر نام فایل: ${oldUrl} → ${newUrl}${updatedRefs > 0 ? ` (${updatedRefs} ارجاع به‌روز شد)` : ""}`
    );

    return NextResponse.json({ ok: true, url: newUrl, item: { ...updated }, updatedRefs });
  } catch (e) {
    console.error("[admin-media:rename]", e);
    return apiErr("خطا در تغییر نام فایل تصویر.", 500);
  }
}
