import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { normalizeDocs, type DocFile, type UserDoc } from "@/lib/user-docs";
import { randomDocFileName } from "@/lib/filename";
import { dispatchNotify } from "@/lib/notify-dispatch";
import { apiErr } from "@/lib/admin-helpers";
import { docsDir } from "@/lib/data-dir";
import { extToRegenFormat, regenerateImage } from "@/lib/image-regen";

export const dynamic = "force-dynamic";

const MAX_SIZE = 8 * 1024 * 1024; // ۸ مگابایت
const ALLOWED_EXT = new Set(["pdf", "jpg", "jpeg", "png", "webp"]);
// فضای خصوصی — خارج از public؛ فایل‌ها فقط از مسیر احراز هویت‌شدهٔ
// /api/auth/docs/[name] و برای مالک مدرک (یا نقش پنل) سرو می‌شوند.
const DOCS_ROOT = docsDir();

/**
 * GET /api/auth/docs — مدارک کاربر لاگین‌شده (دریافتی + ارسالی با وضعیت تایید).
 * POST /api/auth/docs — آپلود مدرک توسط خود کاربر برای یک ردیف «دریافتی»؛
 * فایل در انتظار تایید ادمین می‌رود و تا تایید «در انتظار» نمایش داده می‌شود.
 */

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return apiErr("ابتدا وارد حساب خود شوید.", 401);

  const member = await db.member.findUnique({ where: { id: session.id }, select: { docsJson: true } });
  if (!member) return apiErr("حساب یافت نشد.", 404);
  const docs = normalizeDocs(JSON.parse(member.docsJson || "[]"));
  return NextResponse.json({ ok: true, docs });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return apiErr("ابتدا وارد حساب خود شوید.", 401);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const docId = String(form?.get("docId") ?? "");
  if (!(file instanceof File) || !docId) return apiErr("فایل و شناسه مدرک الزامی است.");
  if (file.size > MAX_SIZE) return apiErr("حجم فایل بیش از حد مجاز است (۸ مگابایت).");

  const rawName = file.name || "مدرک";
  const dot = rawName.lastIndexOf(".");
  const ext = (dot > 0 ? rawName.slice(dot + 1) : "").toLowerCase();
  if (!ALLOWED_EXT.has(ext)) return apiErr("فقط فایل PDF یا تصویر JPG، PNG، WEBP مجاز است.");
  let bytes: Buffer = Buffer.from(await file.arrayBuffer());
  if (ext === "pdf") {
    if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return apiErr("فایل PDF معتبر نیست.");
  } else {
    // بازتولید اجباری تصویر مدرک (ضد محتوای پنهان — ۲۰۲۶-۱۱-۰۸): بایت اصلی
    // آپلود هرگز ذخیره نمی‌شود؛ همان خط لولهٔ فشرده‌سازی رسانه‌ها. ضمناً فایل
    // جعلی (تصویر نیست ولی پسوند تصویر دارد) همین‌جا رد می‌شود.
    const format = extToRegenFormat(ext);
    if (!format) return apiErr("فقط فایل PDF یا تصویر JPG، PNG، WEBP مجاز است.");
    try {
      bytes = await regenerateImage(bytes, format);
    } catch (e) {
      console.error("[auth-docs:regenerate]", e);
      return apiErr("فایل تصویر معتبر نیست.");
    }
  }

  const member = await db.member.findUnique({ where: { id: session.id }, select: { docsJson: true } });
  if (!member) return apiErr("حساب یافت نشد.", 404);
  const docs = normalizeDocs(JSON.parse(member.docsJson || "[]"));
  if (!docs) return apiErr("ساختار مدارک نامعتبر است.", 500);
  const entry = docs.find((d) => d.id === docId);
  if (!entry) return apiErr("مدرک درخواستی یافت نشد.", 404);
  if (entry.kind !== "receive") {
    return apiErr("این مدرک توسط گروه ارسال می‌شود و آپلودی از شما ندارد.");
  }

  // ذخیره فایل — نام کاملاً تصادفی (پچ ۲۰۲۶-۱۱-۰۸): نام اصلی کاربر نه در نام
  // فایل می‌نشیند، نه در URL و نه در docsJson؛ از روی نام فایل نمی‌توان هویت
  // یا محتوای مدرک را حدس زد. پیشوند ۸ نویسه‌ای فقط برای دسته‌بندی فایل‌هاست.
  const fileName = randomDocFileName(ext, session.id.slice(0, 8));
  try {
    await mkdir(DOCS_ROOT, { recursive: true });
    await writeFile(path.join(DOCS_ROOT, fileName), bytes);
  } catch (e) {
    console.error("[auth-docs]", e);
    return apiErr("ذخیرهٔ فایل انجام نشد.", 500);
  }

  const dateLabel = (() => {
    try {
      return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
    } catch {
      return "";
    }
  })();
  // برچسب نمایشی = نام خود مدرک (مثل «کارت ملی») — نام اصلی فایل ذخیره نمی‌شود
  const userFile: DocFile = { name: entry.name, url: `/api/auth/docs/${encodeURIComponent(fileName)}`, ext, dateLabel };
  entry.userFile = userFile;
  entry.userStatus = "pending";

  await db.member.update({ where: { id: session.id }, data: { docsJson: JSON.stringify(docs) } });

  // اطلاع به مدیران — مدرک جدید کاربر برای بررسی؛ کانال‌ها و قالب از
  // باکس «نوع ارسال پیام‌ها» — best-effort
  await dispatchNotify({
    typeKey: "doc-uploaded",
    audience: "admins",
    vars: {
      "نام_کاربر": session.fullName,
      "نام_مدرک": entry.name,
    },
    link: "/cgpanel",
    icon: "file-up",
    level: "info",
    actor: session.fullName,
  });

  const shaped: Pick<UserDoc, "id" | "name" | "kind" | "userStatus" | "userFile"> = {
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    userStatus: entry.userStatus,
    userFile: { name: entry.userFile.name, url: entry.userFile.url, ext: entry.userFile.ext, dateLabel: entry.userFile.dateLabel },
  };
  return NextResponse.json({ ok: true, doc: shaped });
}
