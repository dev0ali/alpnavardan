import { strFromU8, unzipSync } from "fflate";
import { backupKeySource, decryptBackup } from "./crypto";
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, sha256, type BackupManifest } from "./build";
import { verifyBackupKey } from "./key";

/** آیا این فایل با این secret باز می‌شود؟ (بدون پرتاب خطا — فقط آزمایش) */
function canDecryptBackup(file: Uint8Array, secret: string): boolean {
  try {
    decryptBackup(file, secret);
    return true;
  } catch {
    return false;
  }
}

/**
 * secret فایل را تعیین می‌کند:
 *  - بکاپ دستی (keySource=0): همان رمزی که مدیر وارد کرده است.
 *  - بکاپ خودکار/ایمنی (keySource=1):
 *      • نسل جدید (v2): فایل با «رمز» رمزگذاری شده — رمز واردشده مستقیم
 *        آن را باز می‌کند؛ حتی اگر BACKUP_KEY از .env حذف شده باشد.
 *      • نسل قدیمی (v1): فایل با رشتهٔ هش BACKUP_KEY رمزگذاری شده — رمز
 *        باید با هشِ سرور فعلی سازگار باشد (سازگاری با بکاپ‌های قدیمی).
 *    رمز غلط در هر دو مسیر به «رمز عبور اشتباه» ختم می‌شود.
 */
export function resolveBackupSecret(file: Uint8Array, password: string, serverKey: string): string {
  if (backupKeySource(file) === 0) return password;

  // نسل v2 — رمزِ واردشده خودش کلید رمزگذاری است؛ صحت را GCM احراز می‌کند.
  if (canDecryptBackup(file, password)) return password;

  // نسل قدیمی v1 — رمز باید با هشِ BACKUP_KEY فعلی مطابقت داشته باشد.
  if (serverKey && verifyBackupKey(password, serverKey) && canDecryptBackup(file, serverKey)) {
    return serverKey;
  }

  throw new Error(
    "رمز بکاپ خودکار اشتباه است." +
      (serverKey ? "" : " (کلید BACKUP_KEY روی سرور تنظیم نیست؛ رمزی که بکاپ خودکار با آن ساخته شده را وارد کنید.)")
  );
}

/** باز کردن و اعتبارسنجی بکاپ رمزگذاری‌شده (بدون نوشتن چیزی روی دیسک). */
export function openBackup(file: Uint8Array, secret: string) {
  const entries = unzipSync(decryptBackup(file, secret));
  const raw = entries["manifest.json"];
  if (!raw) throw new Error("manifest در بکاپ یافت نشد.");
  const manifest = JSON.parse(strFromU8(raw)) as BackupManifest;
  if (manifest.format !== BACKUP_FORMAT || manifest.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error("نسخه این بکاپ پشتیبانی نمی‌شود.");
  }

  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const [model, info] of Object.entries(manifest.tables)) {
    const bytes = entries[info.file];
    if (!bytes) throw new Error(`جدول ${model} در بکاپ نیست.`);
    const rows = JSON.parse(strFromU8(bytes)) as Record<string, unknown>[];
    if (rows.length !== info.count) throw new Error(`تعداد رکورد ${model} با manifest مطابقت ندارد.`);
    tables[model] = rows;
  }

  for (const info of manifest.files) {
    const bytes = entries[info.path];
    if (!bytes || sha256(bytes) !== info.sha256) throw new Error(`فایل آسیب‌دیده در بکاپ: ${info.path}`);
  }

  return { manifest, tables, entries };
}
