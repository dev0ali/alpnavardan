import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, auditActor, guardAdmin } from "@/lib/admin-helpers";
import { getSessionUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { invalidateSettingsCache } from "@/lib/settings";
import { setMaintenance } from "@/lib/maintenance";
import { buildBackup, backupStamp } from "@/lib/backup/build";
import { openBackup, resolveBackupSecret } from "@/lib/backup/read";
import { restoreBackup } from "@/lib/backup/restore";
import { syncMediaLibrary } from "@/lib/media-sync";
import { currentBackupKeyHash, recoverBackupPassword } from "@/lib/backup/key";
import { verifyAdminPassword, publicDir } from "@/lib/backup/admin-check";
import { dataDir } from "@/lib/data-dir";
import {
  AUTO_PREFIX,
  BACKUP_NAME_RE,
  PRE_RESTORE_PREFIX,
  autoBackupDir,
  preRestoreDir,
  pruneBackups,
  readSchedule,
  writeBackupFile,
} from "@/lib/backup/schedule";
import { BACKUP_SECTIONS, BACKUP_SECTION_KEYS, resolveSections } from "@/lib/backup/sections";

const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;
const CONFIRM_WORD = "بازیابی";

/**
 * ریستور بکاپ (کامل یا بخشی) از فایل آپلودی یا یکی از بکاپ‌های خودکار.
 * قبل از ریستور یک بکاپ ایمنی از وضعیت فعلی گرفته می‌شود و سایت در حالت تعمیر قرار می‌گیرد.
 */
export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const user = await getSessionUser(req);
  if (!user) return apiErr("دسترسی غیرمجاز", 401);

  const limit = rateLimit(`restore:${user.id}`, 5, 10 * 60_000);
  if (!limit.ok) return apiErr(`تعداد تلاش‌ها زیاد است. ${limit.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.`, 429);

  const form = await req.formData().catch(() => null);
  if (!form) return apiErr("درخواست نامعتبر است.");
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : "";
  };
  const file = form.get("file");
  const autoName = str("autoName");
  const backupPassword = str("backupPassword");
  const adminPassword = str("adminPassword");

  if (str("confirm") !== CONFIRM_WORD) {
    return apiErr(`برای تأیید، عبارت «${CONFIRM_WORD}» را دقیقاً وارد کنید.`);
  }
  if (!(await verifyAdminPassword(user.id, adminPassword))) {
    return apiErr("رمز حساب مدیر اشتباه است.", 403);
  }

  // کلید بکاپ خودکار — نبودش دیگر ریستور را سد نمی‌کند (خواستهٔ کاربر):
  // بکاپ ایمنی قبل از ریستور با «رمزِ واردشدهٔ همین ریستور» قفل می‌شود.
  // نسل v2 با همین رمز باز می‌شود؛ نسل قدیمی v1 (رمزگذاری با هش) بدون
  // BACKUP_KEY قابل بازگشایی نیست و خطای رمز می‌دهد.
  const serverKey = currentBackupKeyHash();
  const serverPassword = serverKey ? recoverBackupPassword(serverKey) : null;

  let bytes: Uint8Array;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) return apiErr("حجم فایل بکاپ بیش از حد مجاز (۳۰۰ مگابایت) است.", 413);
    bytes = new Uint8Array(await file.arrayBuffer());
  } else if (autoName) {
    if (!BACKUP_NAME_RE.test(autoName) || !autoName.startsWith(AUTO_PREFIX)) return apiErr("نام فایل معتبر نیست.", 400);
    bytes = new Uint8Array(await readFile(path.join(autoBackupDir(), autoName)));
  } else {
    return apiErr("فایل بکاپ انتخاب نشده است.");
  }

  let secret: string;
  try {
    secret = resolveBackupSecret(bytes, backupPassword, serverKey);
    openBackup(bytes, secret);
  } catch (e) {
    return apiErr(e instanceof Error ? e.message : "فایل بکاپ معتبر نیست.", 400);
  }
  let sectionKeys: string[] = [];
  const rawSections = str("sections");
  if (rawSections) {
    try {
      const parsed = JSON.parse(rawSections) as unknown;
      sectionKeys = Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
    } catch {
      return apiErr("فهرست بخش‌ها نامعتبر است.");
    }
    sectionKeys = sectionKeys.filter((k) => (BACKUP_SECTION_KEYS as string[]).includes(k));
  }

  const cfg = await readSchedule(db);
  const stamp = backupStamp(new Date());
  // رمزِ بکاپ ایمنی: رمزِ بازیابی‌شده از BACKUP_KEY (v2) ← رشتهٔ هش (v1)
  // ← و در نبود کلید، همان رمزی که کاربر برای این ریستور وارد کرده است.
  const safetySecret = serverPassword ?? serverKey ?? secret;
  const safety = await buildBackup({
    client: db,
    publicDir: publicDir(),
    dataDir: dataDir(),
    sectionKeys: [...BACKUP_SECTIONS.map((s) => s.key)],
    secret: safetySecret,
    keySource: 1,
    createdBy: `بکاپ ایمنی قبل از ریستور (${user.fullName})`,
  });
  const safetyName = `${PRE_RESTORE_PREFIX}${stamp}.alpbak`;
  await writeBackupFile(preRestoreDir(), safetyName, safety.file);
  await pruneBackups(preRestoreDir(), PRE_RESTORE_PREFIX, cfg.retention);

  setMaintenance(true, "ریستور بکاپ");
  try {
    const result = await restoreBackup({
      client: db,
      publicDir: publicDir(),
      dataDir: dataDir(),
      file: bytes,
      secret,
      sectionKeys,
      safety: { file: safety.file, secret: safetySecret },
    });
    invalidateSettingsCache();

    // همگام‌سازی خودکار کتابخانهٔ رسانه بعد از ریستور بخش «رسانه‌ها» — بکاپ عکسِ
    // فوریِ دیسک و دیتابیس است؛ اگر در لحظهٔ بکاپ ناهمخوانی وجود داشته (فایل بی‌رکورد
    // یا رکورد بی‌فایل)، همین‌جا اصلاح می‌شود تا کتابخانه آینهٔ دقیق دیسک بماند.
    let mediaSync: { added: number; removed: number } | null = null;
    if (result.sections.includes("media")) {
      const sync = await syncMediaLibrary(db).catch(() => null);
      if (sync) mediaSync = { added: sync.added.length, removed: sync.removed.length };
    }

    const labels = resolveSections(result.sections).map((s) => s.label).join("، ");
    await logAudit(
      await auditActor(req),
      "restore",
      "پشتیبانی و بازیابی",
      "restore",
      `ریستور: ${labels} — بکاپ ایمنی: ${safetyName}`
    );
    return NextResponse.json({
      ok: true,
      sections: result.sections,
      rows: result.rows,
      files: result.files,
      skipped: result.skipped,
      safetyFile: safetyName,
      ...(mediaSync ? { mediaSync } : {}),
    });
  } catch (e) {
    console.error("[backup-restore]", e);
    return apiErr(e instanceof Error ? e.message : "ریستور با خطا مواجه شد.", 500);
  } finally {
    setMaintenance(false);
  }
}
