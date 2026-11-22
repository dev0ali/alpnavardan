import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink, access } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { guard, apiErr, parseJson } from "@/lib/admin-helpers";
import { logAudit, auditDetail } from "@/lib/audit";
import { mimeToRegenFormat, regenerateImage } from "@/lib/image-regen";
import { finglishFileBase } from "@/lib/filename";
import { getOrCreateThumb, invalidateThumbByUrl, relFromUploadUrl } from "@/lib/media-thumbs";
import { syncMediaLibrary } from "@/lib/media-sync";

export const dynamic = "force-dynamic";

/* ── Constants ── */

const MAX_SIZE = 8 * 1024 * 1024; // ۸ مگابایت
const MAX_FILES_PER_REQUEST = 20;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/svg+xml",
  "image/gif",
]);
const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp", "gif"]);
// SVG به‌عنوان «ورودی» پذیرفته می‌شود اما هرگز خام ذخیره نمی‌شود — برای رفع
// Stored-XSS (اسکریپت داخل SVG) روی سرور به PNG رستر می‌شود (فقط خروجی امن).
// بقیهٔ فرمت‌ها هم از ۲۰۲۶-۱۱-۰۸ «بازتولید اجباری» می‌شوند (image-regen.ts):
// بایت اصلی آپلود هرگز روی دیسک نمی‌نشیند — متادیتا حذف و استگانوگرافی LSB
// با بازکدگذاری تخریب می‌شود؛ همان نام، همان پوشهٔ ماهانه.
const MEDIA_ROOT = path.join(process.cwd(), "public", "uploads", "media");

const ERR_TYPE = "فقط تصاویر JPG، PNG، WEBP، SVG یا GIF مجاز است (SVG به‌صورت خودکار به PNG تبدیل می‌شود).";
const ERR_SIZE = "حجم فایل بیش از حد مجاز است (۸ مگابایت).";

/* ── Helpers ── */

/** Clean a filename for storage: path/control chars stripped, Persian letters
 *  transliterated to Finglish (پچ ۲۰۲۶-۱۱-۰۸) — the stored name is always
 *  lowercase latin/digits/dashes only. Returns stem + a safe lowercased ext. */
function sanitizeName(raw: string): { stem: string; ext: string } {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  const rawExt = dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
  // فینگلیش + حذف هر نویسهٔ غیر انگلیسی؛ جایگزین = image
  const stem = finglishFileBase(base, "image", 80);
  return { stem, ext: ALLOWED_EXT.has(rawExt) ? rawExt : "" };
}

/** Basic magic-byte sniff (jpeg/png/gif/webp + svg text head). */
async function sniffKind(buf: Uint8Array): Promise<string | null> {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (
    buf.length > 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  )
    return "image/png";
  if (
    buf.length > 4 &&
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38
  )
    return "image/gif";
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
    return "image/webp";
  // SVG is text — sniff the head for a real <svg> tag.
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(buf.subarray(0, 2048))
    .toLowerCase();
  if (head.includes("<svg")) return "image/svg+xml";
  return null;
}

/** Today in the Persian calendar, e.g. «۵ آبان ۱۴۰۴». */
function faDateLabel(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
  } catch {
    return "";
  }
}

/** Split a comma string (latin «,» or persian «،») into a clean tag array. */
function parseTags(raw: string): string[] {
  return raw
    .split(/[,،]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Shape a row for output — tags JSON string → array. */
function transformOut(row: Record<string, unknown>) {
  return { ...row, tags: parseJson<string[]>(row.tags, []) };
}

/**
 * حذف فایل آپلودشده از دیسک — best-effort اما «گزارش‌پذیر».
 * خروجی true یعنی بعد از این فراخوانی فایل روی دیسک نیست (حذف شد یا اصلاً وجود نداشت).
 * false یعنی حذف ناموفق بود (دسترسی/قفل و…) — فراخواننده باید به مدیر هشدار بدهد،
 * چون حذف بی‌صدا باعث می‌شود رکورد پاک شود ولی فایل روی دیسک بماند.
 */
async function unlinkUpload(url: string): Promise<boolean> {
  if (!url.startsWith("/uploads/")) return false;
  const root = path.join(process.cwd(), "public");
  const target = path.resolve(root, "." + url);
  if (!target.startsWith(path.resolve(root, "uploads"))) return false; // path-escape guard
  try {
    await unlink(target);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return true; // قبلاً حذف شده — همان «پاک‌شده» است
    console.error("[admin-media:unlink]", url, e);
    return false;
  }
}

/** Unique name on disk — dedupe by appending -2, -3 … (in-request + disk check). */
async function uniqueName(dir: string, stem: string, ext: string, used: Set<string>): Promise<string> {
  let name = `${stem}.${ext}`;
  let n = 2;
  const exists = async (candidate: string) => {
    if (used.has(candidate)) return true;
    try {
      await access(path.join(dir, candidate));
      return true;
    } catch {
      return false;
    }
  };
  const MAX_TRIES = 999;
  for (let i = 0; i < MAX_TRIES && (await exists(name)); i += 1) {
    name = `${stem}-${n}.${ext}`;
    n += 1;
  }
  used.add(name);
  return name;
}

/* ── GET — paginated, searchable library listing ── */

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim();
  const folder = (sp.get("folder") ?? "").trim();
  const pageRaw = Number(sp.get("page") ?? "1");
  const pageSizeRaw = Number(sp.get("pageSize") ?? "24");
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize =
    Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1
      ? Math.min(100, Math.floor(pageSizeRaw))
      : 24;

  const where: Record<string, unknown> = {};
  if (folder && folder !== "همه") where.folder = folder;
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { tags: { contains: q } },
      { peak: { contains: q } },
      { location: { contains: q } },
      { alt: { contains: q } },
    ];
  }

  try {
    const [rows, total, folderRows] = await Promise.all([
      db.galleryImage.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.galleryImage.count({ where }),
      db.galleryImage.findMany({ distinct: ["folder"], select: { folder: true }, orderBy: { folder: "asc" } }),
    ]);
    return NextResponse.json({
      items: rows.map(transformOut),
      total,
      page,
      pageSize,
      folders: folderRows.map((r) => r.folder).filter(Boolean),
    });
  } catch (e) {
    console.error("[admin-media:GET]", e);
    return apiErr("خطا در خواندن کتابخانه رسانه.", 500);
  }
}

/* ── POST — multipart upload (repeatable «file» field + optional metadata) ── */

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiErr("بدنه درخواست باید multipart/form-data باشد.");
  }

  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  if (files.length === 0) return apiErr("فایلی برای آپلود ارسال نشده است.");
  if (files.length > MAX_FILES_PER_REQUEST)
    return apiErr(`حداکثر ${MAX_FILES_PER_REQUEST} فایل در هر بار آپلود مجاز است.`);

  const titleIn = String(form.get("title") ?? "").trim();
  const folderIn = String(form.get("folder") ?? "").trim() || "عمومی";
  const altIn = String(form.get("alt") ?? "").trim();
  const tagsIn = String(form.get("tags") ?? "").trim();
  const photographerIn = String(form.get("photographer") ?? "").trim();

  // Validate everything first — one bad file aborts the batch with a clear Persian error.
  const buffers: { file: File; buf: Buffer; forcedExt: string | null }[] = [];
  for (const file of files) {
    if (!ALLOWED_MIME.has(file.type)) return apiErr(ERR_TYPE, 415);
    if (file.size > MAX_SIZE) return apiErr(ERR_SIZE, 413);
    let buf: Buffer = Buffer.from(await file.arrayBuffer());
    const kind = await sniffKind(new Uint8Array(buf));
    if (!kind) return apiErr(ERR_TYPE, 415);
    let forcedExt: string | null = null;
    if (kind === "image/svg+xml") {
      // SVG می‌تواند حاوی اسکریپت/رویداد فعال باشد و با سرو هم‌مبدأ به Stored-XSS
      // تبدیل شود؛ بنابراین به‌جای ذخیرهٔ متن SVG، نسخهٔ رستر PNG ذخیره می‌شود.
      try {
        buf = await sharp(buf, { density: 144 }).png().toBuffer();
        forcedExt = "png";
      } catch (e) {
        console.error("[admin-media:svg-raster]", e);
        return apiErr("فایل SVG قابل پردازش نیست؛ لطفاً PNG یا WEBP بارگذاری کنید.", 415);
      }
    } else {
      // بازتولید اجباری هر تصویر رستری (ضد محتوای پنهان — ۲۰۲۶-۱۱-۰۸):
      // فایل اصلی decode و با خط لولهٔ فشرده‌سازی دوباره encode می‌شود؛ فقط
      // خروجیِ تازه روی دیسک می‌نشیند — با همان نامی که در نظر گرفته شده است.
      const format = mimeToRegenFormat(kind);
      if (format) {
        try {
          buf = await regenerateImage(buf, format, { animated: kind === "image/gif" || kind === "image/webp" });
        } catch (e) {
          console.error("[admin-media:regenerate]", file.name, e);
          return apiErr(`فایل «${file.name}» قابل پردازش نیست؛ تصویر سالم دیگری بارگذاری کنید.`, 415);
        }
      }
    }
    buffers.push({ file, buf, forcedExt });
  }

  const now = new Date();
  const monthDir = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const dir = path.join(MEDIA_ROOT, monthDir);
  const dateLabel = faDateLabel();
  const tags = parseTags(tagsIn);
  const used = new Set<string>();
  const created: Record<string, unknown>[] = [];
  const errors: string[] = [];

  try {
    await mkdir(dir, { recursive: true });

    for (const { file, buf, forcedExt } of buffers) {
      const { stem, ext: nameExt } = sanitizeName(file.name);
      const ext = forcedExt ?? nameExt;
      if (!ext) {
        errors.push(`«${file.name}»: ${ERR_TYPE}`);
        continue;
      }
      const name = await uniqueName(dir, stem, ext, used);
      const diskFile = path.join(dir, name);
      await writeFile(diskFile, buf);
      const url = `/uploads/media/${monthDir}/${name}`;
      const rel = relFromUploadUrl(url);
      if (rel) await getOrCreateThumb(diskFile, rel, true).catch(() => undefined);
      const row = await db.galleryImage.create({
        data: {
          url,
          title: titleIn || stem,
          dateLabel,
          location: "",
          peak: "",
          photographer: photographerIn,
          category: "سایر",
          tall: false,
          alt: altIn,
          caption: "",
          description: "",
          folder: folderIn,
          tags: JSON.stringify(tags),
        },
      });
      created.push(transformOut(row));
    }

    if (created.length > 0) {
      await logAudit(
        "مدیر",
        "create",
        "تصویر رسانه",
        created.map((c) => String(c.id)).join(","),
        created.map((c) => auditDetail(c)).filter(Boolean).join("، ")
      );
    }

    if (created.length === 0) {
      return apiErr(errors[0] ?? "آپلود ناموفق بود.", 400);
    }

    // همگام‌سازی خودکار کتابخانه با دیسک بعد از آپلود (خواستهٔ صاحب سایت) —
    // فایل‌های بی‌رکوردِ باقی‌مانده (کپی دستی/ریستور قدیمی) ثبت و رکوردهای
    // بی‌فایل پاک می‌شوند. best-effort: خطایش هرگز آپلود موفق را خراب نمی‌کند.
    const sync = await syncMediaLibrary(db).catch(() => null);
    return NextResponse.json({
      ok: true,
      items: created,
      ...(errors.length ? { errors } : {}),
      ...(sync ? { sync: { added: sync.added.length, removed: sync.removed.length } } : {}),
    });
  } catch (e) {
    console.error("[admin-media:POST]", e);
    return apiErr("خطای سرور در ذخیره‌سازی فایل.", 500);
  }
}

/* ── PUT ?id= — metadata edit ── */

const PUT_SPEC: Record<string, "string" | "bool" | "json"> = {
  title: "string",
  alt: "string",
  caption: "string",
  description: "string",
  folder: "string",
  category: "string",
  photographer: "string",
  peak: "string",
  location: "string",
  tall: "bool",
  tags: "json",
};

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه تصویر الزامی است.");

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  try {
    const current = await db.galleryImage.findUnique({ where: { id } });
    if (!current) return apiErr("تصویر مورد نظر یافت نشد.", 404);

    const merged: Record<string, unknown> = { ...current, ...body };
    // Tags: accept a live array or a comma string from the payload; when absent,
    // revive the stored JSON string so nothing gets double-encoded.
    if ("tags" in body) {
      const v = body.tags;
      merged.tags = Array.isArray(v) ? v : parseTags(String(v ?? ""));
    } else {
      merged.tags = parseJson<unknown[]>(current.tags, []);
    }

    const data: Record<string, unknown> = {};
    for (const [key, type] of Object.entries(PUT_SPEC)) {
      if (!(key in merged)) continue;
      const v = merged[key];
      if (type === "bool") data[key] = Boolean(v);
      else if (type === "json")
        data[key] = JSON.stringify(Array.isArray(v) ? v : parseTags(String(v ?? "")));
      else data[key] = String(v ?? "");
    }
    if (typeof data.tags === "string") {
      // keep normalized array around for the audit detail
      merged.tags = parseJson<string[]>(data.tags, []);
    }

    const row = await db.galleryImage.update({ where: { id }, data });
    await logAudit("مدیر", "update", "تصویر رسانه", id, auditDetail(row));
    return NextResponse.json({ ok: true, item: transformOut(row) });
  } catch (e) {
    console.error("[admin-media:PUT]", e);
    return apiErr("خطا در ذخیره‌سازی تغییرات تصویر.", 500);
  }
}

/* ── DELETE ?id= — remove row + best-effort disk unlink ── */

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه تصویر الزامی است.");

  try {
    const row = await db.galleryImage.findUnique({ where: { id } });
    if (!row) return apiErr("تصویر مورد نظر یافت نشد.", 404);

    await db.galleryImage.delete({ where: { id } });
    const fileRemoved = await unlinkUpload(row.url);
    await invalidateThumbByUrl(row.url);
    await logAudit("مدیر", "delete", "تصویر رسانه", id, auditDetail(row));

    // همگام‌سازی خودکار بعد از حذف — فقط وقتی فایل هم واقعاً از دیسک رفت؛
    // اگر حذف فایل شکست خورد، sync فایلِ جامانده را دوباره ثبت می‌کرد و
    // حذف مدیر عملاً بی‌اثر می‌شد.
    let sync: { added: number; removed: number } | undefined;
    if (fileRemoved) {
      const s = await syncMediaLibrary(db).catch(() => null);
      if (s) sync = { added: s.added.length, removed: s.removed.length };
    }
    return NextResponse.json({ ok: true, fileRemoved, ...(sync ? { sync } : {}) });
  } catch (e) {
    console.error("[admin-media:DELETE]", e);
    return apiErr("خطا در حذف تصویر.", 500);
  }
}
