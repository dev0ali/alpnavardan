import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * قالب رمزگذاری فایل بکاپ (AES-256-GCM، کلید از scrypt).
 * ساختار: MAGIC(8) | keySource(1) | salt(16) | iv(12) | tag(16) | ciphertext
 *  - keySource=0: رمزی که مدیر وارد می‌کند (بکاپ دستی)
 *  - keySource=1: کلید سرور BACKUP_KEY (بکاپ خودکار و ایمنی قبل از ریستور)
 * سرآیند به‌عنوان AAD احراز می‌شود تا هر دستکاری تشخیص داده شود.
 */
const MAGIC = Buffer.from("ALPBAK02", "ascii");
const SOURCE_OFFSET = MAGIC.length;
const SALT_OFFSET = SOURCE_OFFSET + 1;
const IV_OFFSET = SALT_OFFSET + 16;
const HEADER_LEN = IV_OFFSET + 12;
const TAG_LEN = 16;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const BACKUP_FILE_EXT = ".alpbak";

export type BackupKeySource = 0 | 1;

/** منبع کلید یک فایل بکاپ را بدون رمزگشایی می‌خواند. */
export function backupKeySource(data: Uint8Array): BackupKeySource {
  const head = Buffer.from(data.subarray(0, SOURCE_OFFSET + 1));
  if (head.length < SOURCE_OFFSET + 1 || !head.subarray(0, SOURCE_OFFSET).equals(MAGIC)) {
    throw new Error("فایل بکاپ معتبر نیست.");
  }
  const source = head[SOURCE_OFFSET];
  if (source !== 0 && source !== 1) throw new Error("فایل بکاپ معتبر نیست.");
  return source;
}

export function encryptBackup(plain: Uint8Array, secret: string, source: BackupKeySource = 0): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(secret, salt, 32, SCRYPT);
  const header = Buffer.concat([MAGIC, Buffer.from([source]), salt, iv]);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(header);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([header, cipher.getAuthTag(), body]);
}

export function decryptBackup(data: Uint8Array, secret: string): Buffer {
  backupKeySource(data);
  const buf = Buffer.from(data);
  if (buf.length < HEADER_LEN + TAG_LEN) throw new Error("فایل بکاپ معتبر نیست.");
  const header = buf.subarray(0, HEADER_LEN);
  const salt = buf.subarray(SALT_OFFSET, IV_OFFSET);
  const iv = buf.subarray(IV_OFFSET, HEADER_LEN);
  const tag = buf.subarray(HEADER_LEN, HEADER_LEN + TAG_LEN);
  const body = buf.subarray(HEADER_LEN + TAG_LEN);
  const key = scryptSync(secret, salt, 32, SCRYPT);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(header);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new Error("رمز بکاپ اشتباه است یا فایل آسیب دیده است.");
  }
}
