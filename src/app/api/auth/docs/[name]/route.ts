import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { docsDir } from "@/lib/data-dir";
import { normalizeDocs } from "@/lib/user-docs";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/docs/[name] — دریافت فایل مدرک از فضای خصوصی.
 *
 * مدارک کاربران (کارت ملی، گواهی سلامت و…) هرگز استاتیک/عمومی سرو نمی‌شوند:
 *  - کاربر عادی فقط فایل‌هایی را می‌گیرد که در docsJson «خودِ او» ثبت شده‌اند
 *    (userFile آپلودی خودش یا adminFile که گروه برایش فرستاده)؛
 *  - فقط مدیر سایت به همهٔ مدارک برای بررسی و تایید دسترسی دارد (ویرایشگر
 *    به داده‌های کاربران دسترسی ندارد — پچ ۲۰۲۶-۱۱-۰۸)؛
 *  - بقیه حتی از وجود فایل هم با اطلاع نمی‌شوند (404 به‌جای 403).
 */

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** نویسه‌های مجاز نام فایل مدرک — حروف/ارقام فارسی و لاتین، نقطه، خط تیره و زیرخط. */
const SAFE_NAME = /^[A-Za-z0-9\u00C0-\u024F\u0600-\u06FF._-]+$/;

/** نام فایل از انتهای URL ذخیره‌شده در docsJson (یک decode). */
function docFileName(url: string): string {
  const tail = url.split("/").pop() ?? "";
  try {
    return decodeURIComponent(tail);
  } catch {
    return tail;
  }
}

/** آیا فایلی با این نام در مدارک همین عضو ثبت شده است؟ */
async function ownsDoc(memberId: string, name: string): Promise<boolean> {
  const member = await db.member.findUnique({ where: { id: memberId }, select: { docsJson: true } });
  if (!member) return false;
  let docs;
  try {
    docs = normalizeDocs(JSON.parse(member.docsJson || "[]"));
  } catch {
    return false;
  }
  if (!docs) return false;
  return docs.some((d) => [d.userFile, d.adminFile].some((f) => f && docFileName(f.url) === name));
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ name: string }> }) {
  const session = await getSessionUser(req);
  if (!session) return apiJson("ابتدا وارد حساب خود شوید.", 401);

  const raw = (await ctx.params).name ?? "";
  let name = raw;
  if (name.includes("%")) {
    try {
      name = decodeURIComponent(name);
    } catch {
      /* نام خام می‌ماند و در اعتبارسنجی بعدی رد می‌شود */
    }
  }
  if (!name || !SAFE_NAME.test(name) || name.includes("..")) {
    return apiJson("نام فایل نامعتبر است.", 400);
  }

  // مجوز دسترسی: مدیر → همه؛ بقیه → فقط مدارک ثبت‌شده برای خودش
  if (session.role !== "admin" && !(await ownsDoc(session.id, name))) {
    return apiJson("مدرک یافت نشد.", 404);
  }

  const root = path.resolve(docsDir());
  const target = path.resolve(root, name);
  if (!target.startsWith(root + path.sep)) {
    return apiJson("نام فایل نامعتبر است.", 400);
  }
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) return apiJson("نوع فایل پشتیبانی نمی‌شود.", 400);

  let bytes: Buffer;
  try {
    bytes = await readFile(target);
  } catch {
    return apiJson("مدرک یافت نشد.", 404);
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
      // خصوصی و بدون ذخیره در کش مشترک/پروکسی — برخلاف کش عمومی قبلی در public/
      "Cache-Control": "private, no-store",
    },
  });
}

function apiJson(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status });
}
