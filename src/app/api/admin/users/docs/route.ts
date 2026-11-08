import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { guardAdmin, apiErr } from "@/lib/admin-helpers";
import { docsDir } from "@/lib/data-dir";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/users/docs — آپلود مدرک کاربر (PDF یا تصویر).
 * فایل در فضای خصوصی (کنار دیتابیس، خارج از public) ذخیره می‌شود و فقط از
 * مسیر احراز هویت‌شدهٔ /api/auth/docs/[name] برای مالکش یا نقش پنل سرو می‌گردد؛
 * خود فهرست مدارک در Member.docsJson نگهداری می‌شود.
 */

const MAX_SIZE = 8 * 1024 * 1024; // ۸ مگابایت
const ALLOWED_EXT = new Set(["pdf", "jpg", "jpeg", "png", "webp"]);
// فضای خصوصی — خارج از public؛ سرو فقط از مسیر احراز هویت‌شدهٔ /api/auth/docs/[name]
const DOCS_ROOT = docsDir();

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return apiErr("فایلی ارسال نشده است.");
  if (file.size > MAX_SIZE) return apiErr("حجم فایل بیش از حد مجاز است (۸ مگابایت).");

  const rawName = file.name || "مدرک";
  const dot = rawName.lastIndexOf(".");
  const ext = (dot > 0 ? rawName.slice(dot + 1) : "").toLowerCase();
  if (!ALLOWED_EXT.has(ext)) return apiErr("فقط فایل PDF یا تصویر JPG، PNG، WEBP مجاز است.");

  const declared = file.type || MIME_BY_EXT[ext] || "";
  const expected = MIME_BY_EXT[ext];
  // type/sniff سبک: اعلان متناقض را رد کن (PDF magic %PDF-)
  if (ext === "pdf") {
    const head = Buffer.from(await file.slice(0, 5).arrayBuffer());
    if (head.toString("latin1") !== "%PDF-") return apiErr("فایل PDF معتبر نیست.");
  } else if (declared && expected && !declared.startsWith("image/")) {
    return apiErr("نوع فایل مجاز نیست.");
  }

  const stemBase = rawName
    .slice(0, dot > 0 ? dot : rawName.length)
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[/\\?%*:|"<>'`$;&{}]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60)
    .trim() || "مدرک";
  const stamp = Date.now().toString(36);
  const fileName = `${stemBase}-${stamp}.${ext}`;

  try {
    await mkdir(DOCS_ROOT, { recursive: true });
    const buf = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(DOCS_ROOT, fileName), buf);
  } catch (e) {
    console.error("[users-docs]", e);
    return apiErr("ذخیرهٔ فایل انجام نشد.", 500);
  }

  return NextResponse.json({
    ok: true,
    url: `/api/auth/docs/${encodeURIComponent(fileName)}`,
    ext,
    name: stemBase,
  });
}
