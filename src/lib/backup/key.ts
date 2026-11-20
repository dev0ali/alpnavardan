import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * کلید بکاپ خودکار در متغیر BACKUP_KEY فایل .env نگهداری می‌شود.
 *
 * دو فرمت:
 *  - v1 (قدیمی): «scrypt:N:r:p:saltHex:hashHex» — فقط هش scrypt رمز.
 *    بکاپ‌های خودکارِ این نسل با خودِ رشتهٔ هش رمزگذاری می‌شدند؛ اگر
 *    BACKUP_KEY حذف می‌شد، فایل دیگر با هیچ رمزی باز نمی‌شد.
 *  - v2 (فعلی): «scryptenc:<همان رشتهٔ v1>:<base64url(iv+tag+ct)>» — هش برای
 *    سریع‌ترین صحت‌سنجی رمز + خودِ رمز، رمزگذاری‌شده با کلیدِ مشتق از هش،
 *    برای زمان‌بند بکاپ خودکار. بکاپ‌های خودکار این نسل با «رمز» رمزگذاری
 *    می‌شوند؛ پس حتی اگر BACKUP_KEY از .env حذف شود، با وارد کردن رمزِ درست
 *    در ریستور باز می‌شوند (رمز غلط = خطای رمز عبور).
 *
 * امنیت: هر که به .env دسترسی دارد به هر دو بخش دسترسی دارد — همانند قبل؛
 * فرمت v2 چیزی از محرمانگی نمی‌کاهد و رمزِ خام را از چشمِ «دیدنِ سریعِ» .env
 * پنهان می‌کند.
 */
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 32;
const MAXMEM = 64 * 1024 * 1024;

const V1_PREFIX = "scrypt:";
const V2_PREFIX = "scryptenc:";
/** نمک ثابتِ مشتق‌کلید «رمزگذاری خود رمز» — راز، خودِ رشتهٔ هش است. */
const PASS_WRAP_SALT = "alp-backup-key-v2";
const PASS_WRAP_AAD = Buffer.from("alp-backup-key-v2");

export const BACKUP_KEY_MIN_LEN = 10;

export function hashBackupKey(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt:${N}:${R}:${P}:${salt.toString("hex")}:${hash.toString("hex")}`;
}

/** فرمت کلید ذخیره‌شده — «v1» (فقط هش)، «v2» (هش + رمز بازیابی‌پذیر) یا «» (نامعتبر/تنظیم‌نشده). */
export function backupKeyFormat(stored: string): "v1" | "v2" | "" {
  const v = stored.trim();
  if (v.startsWith(V2_PREFIX)) {
    const { hashLine } = splitV2(v);
    return hashLine ? "v2" : "";
  }
  if (v.startsWith(V1_PREFIX) && verifyHashShape(v)) return "v1";
  return "";
}

/** شکستن خط v2 به «رشتهٔ هش v1» و «blob رمزگذاری‌شدهٔ رمز». */
function splitV2(line: string): { hashLine: string; blob: string } {
  const rest = line.slice(V2_PREFIX.length);
  const idx = rest.lastIndexOf(":");
  if (idx <= 0 || idx === rest.length - 1) return { hashLine: "", blob: "" };
  const hashLine = rest.slice(0, idx);
  const blob = rest.slice(idx + 1);
  return verifyHashShape(hashLine) ? { hashLine, blob } : { hashLine: "", blob: "" };
}

/** شکل رشتهٔ هش v1 معتبر است؟ (scrypt:N:r:p:saltHex:hashHex) */
function verifyHashShape(hashLine: string): boolean {
  const parts = hashLine.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  return /^[0-9]+$/.test(parts[1]) && parts[4].length > 0 && parts[5].length > 0;
}

/** رمزگذاری خودِ رمز — AES-256-GCM با کلید scrypt از رشتهٔ هش. */
function wrapPassword(password: string, hashLine: string): string {
  const key = scryptSync(hashLine, PASS_WRAP_SALT, 32, { N, r: R, p: P, maxmem: MAXMEM });
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(PASS_WRAP_AAD);
  const ct = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64url");
}

/** رمزگشایی خودِ رمز از blob — ناموفق = null. */
function unwrapPassword(blob: string, hashLine: string): string | null {
  try {
    const raw = Buffer.from(blob, "base64url");
    if (raw.length < 12 + 16 + 1) return null;
    const key = scryptSync(hashLine, PASS_WRAP_SALT, 32, { N, r: R, p: P, maxmem: MAXMEM });
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ct = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(PASS_WRAP_AAD);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** ساخت مقدار BACKUP_KEY فرمت v2 — هش + رمزِ بازیابی‌پذیر. */
export function encodeBackupKey(password: string): string {
  const hashLine = hashBackupKey(password);
  return `${V2_PREFIX}${hashLine}:${wrapPassword(password, hashLine)}`;
}

/** صحت رمز در برابر مقدار ذخیره‌شده (هر دو فرمت v1 و v2). */
export function verifyBackupKey(password: string, stored: string): boolean {
  const line = stored.trim();
  let hashPart = line;
  if (line.startsWith(V2_PREFIX)) {
    const { hashLine } = splitV2(line);
    if (!hashLine) return false;
    hashPart = hashLine;
  } else if (!verifyHashShape(line)) {
    return false;
  }
  const parts = hashPart.split(":");
  const [, n, r, p, saltHex, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length === 0) return false;
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: MAXMEM,
  });
  return timingSafeEqual(expected, actual);
}

/**
 * بازیابی «رمز» از مقدار BACKUP_KEY — فقط فرمت v2 (زمان‌بند برای رمزگذاری
 * بکاپ‌های خودکار با رمز). فرمت v1 یا خراب = null (fallback به رمزگذاری با هش).
 */
export function recoverBackupPassword(stored: string): string | null {
  const line = stored.trim();
  if (!line.startsWith(V2_PREFIX)) return null;
  const { hashLine, blob } = splitV2(line);
  if (!hashLine || !blob) return null;
  const password = unwrapPassword(blob, hashLine);
  return password && password.length >= BACKUP_KEY_MIN_LEN ? password : null;
}

export function envFilePath(): string {
  return path.join(process.cwd(), ".env");
}

/** هش فعلی کلید بکاپ خودکار: اول متغیر محیطی، سپس فایل .env (برای پروسه‌ای که قبل از تغییر اجرا شده). */
export function currentBackupKeyHash(envPath = envFilePath()): string {
  const fromEnv = process.env.BACKUP_KEY?.trim();
  if (fromEnv) return fromEnv;
  if (!existsSync(/*turbopackIgnore: true*/ envPath)) return "";
  const line = readFileSync(/*turbopackIgnore: true*/ envPath, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("BACKUP_KEY="));
  return line ? line.slice("BACKUP_KEY=".length).trim() : "";
}

/** نوشتن مقدار جدید در .env (جایگزینی خط موجود یا افزودن خط جدید) و به‌روزرسانی محیط جاری. */
export function writeBackupKeyHash(hash: string, envPath = envFilePath()): void {
  const content = existsSync(/*turbopackIgnore: true*/ envPath) ? readFileSync(/*turbopackIgnore: true*/ envPath, "utf8") : "";
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content === "" ? [] : content.split(/\r?\n/);
  const entry = `BACKUP_KEY=${hash}`;
  const idx = lines.findIndex((l) => l.startsWith("BACKUP_KEY="));
  if (idx >= 0) {
    lines[idx] = entry;
  } else {
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    lines.push(entry);
  }
  const tmp = `${envPath}.tmp`;
  writeFileSync(/*turbopackIgnore: true*/ tmp, lines.join(eol) + eol, "utf8");
  renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ envPath);
  process.env.BACKUP_KEY = hash;
}
