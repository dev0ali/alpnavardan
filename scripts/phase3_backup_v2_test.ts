/**
 * تست فاز ۳ — پشتیبانی و بازیابی هم‌گام با فیچرهای جدید + رفتار v2 کلید BACKUP_KEY.
 *
 * بخش‌ها:
 *  ۱) پوشش کلیدهای Setting جدید در بکاپ: notifyConfig، emailTemplate،
 *     smtp.*، sms.*، دسته‌بندی‌ها، home*، media*، user_doc_templates،
 *     weatherOwmKey باید داخل بکاپ بیایند؛ کلیدهای runtime/قدیمی نه.
 *  ۲) فرمت v2 کلید: encode/verify/recover/format + سازگاری v1.
 *  ۳) بکاپ خودکار v2 با «رمز» قفل می‌شود (نه هش)؛ پس از حذف BACKUP_KEY
 *     (serverKey="") با رمزِ درست باز می‌شود و رمز غلط خطای رمز می‌دهد.
 *  ۴) سازگاری v1: بکاپ قدیمی با هش قفل شده؛ فقط با هشِ سرور فعلی + رمزِ
 *     صحیح باز می‌شود؛ بدون BACKUP_KEY خطای رمز.
 *  ۵) ریستور گردشی: مقدار notifyConfig تغییر می‌کند و از بکاپ برمی‌گردد؛
 *     زمان‌بندی بکاپ خودکار (backup.schedule) با مقدار فعلی سرور حفظ می‌شود.
 *
 * اجرا: bun scripts/phase3_backup_v2_test.ts
 */
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { buildBackup } from "../src/lib/backup/build";
import { BACKUP_SECTION_KEYS, BACKUP_SECTIONS } from "../src/lib/backup/sections";
import { restoreBackup } from "../src/lib/backup/restore";
import { openBackup, resolveBackupSecret } from "../src/lib/backup/read";
import { decryptBackup } from "../src/lib/backup/crypto";
import { runAutoBackup } from "../src/lib/backup/schedule";
import {
  BACKUP_KEY_MIN_LEN,
  backupKeyFormat,
  encodeBackupKey,
  hashBackupKey,
  recoverBackupPassword,
  verifyBackupKey,
} from "../src/lib/backup/key";
import { isBackupableSettingKey, isRestorableSettingKey } from "../src/lib/backup/setting-keys";

const PASSWORD = "phase3-SuperPass-1404";
const WRONG = "phase3-WrongPass-0000";
const TMP_DB = "/tmp/alp-phase3.db";
const TMP_PUBLIC = "/tmp/alp-phase3-public";
const TMP_DATA = "/tmp/alp-phase3-data";
const TMP_BACKUPS = "/tmp/alp-phase3-backups";

let failures = 0;
const ok = (cond: boolean, label: string, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

async function setSetting(client: PrismaClient, key: string, value: string) {
  await client.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

/* ═══ ۱) رجیستری کلیدها ═══ */
console.log("\n═══ ۱) رجیستری کلیدهای Setting قابل بکاپ ═══");
for (const k of [
  "notifyConfig",
  "emailTemplate",
  "smtp.host",
  "smtp.pass",
  "sms.provider",
  "sms.apiKey",
  "articleCategories",
  "tripCategories",
  "homeHero",
  "homeSections",
  "homeStats",
  "homeGallery",
  "mediaCategories",
  "mediaFolders",
  "user_doc_templates",
  "weatherOwmKey",
  "clubName",
  "weatherTranslateProvider",
]) {
  ok(isBackupableSettingKey(k), `کلید «${k}» در whitelist ساخت بکاپ است`);
  ok(isRestorableSettingKey(k), `کلید «${k}» در whitelist ریستور است`);
}
for (const k of ["mf_morning_backup", "memberIpPurge.lastRunAt", "commentsSeenAt", "shortDescription", "fullDescription", "totally-unknown"]) {
  ok(!isBackupableSettingKey(k), `کلید runtime/قدیمی «${k}» در بکاپ نمی‌آید`);
  ok(!isRestorableSettingKey(k), `کلید runtime/قدیمی «${k}» در ریستور برنمی‌گردد`);
}
ok(!isRestorableSettingKey("backup.schedule"), "کلید زمان‌بندی بکاپ در ریستور برنمی‌گردد (وضعیت فعلی حفظ می‌شود)");
ok(isBackupableSettingKey("backup.schedule"), "کلید زمان‌بندی بکاپ در ساخت بکاپ می‌آید");

/* ═══ ۲) فرمت v2 کلید ═══ */
console.log("\n═══ ۲) فرمت v2 کلید BACKUP_KEY ═══");
const v2 = encodeBackupKey(PASSWORD);
ok(v2.startsWith("scryptenc:"), "فرمت v2 با پیشوند scryptenc شروع می‌شود");
ok(backupKeyFormat(v2) === "v2", "backupKeyFormat — v2");
ok(verifyBackupKey(PASSWORD, v2), "رمز درست در برابر v2 تأیید می‌شود");
ok(!verifyBackupKey(WRONG, v2), "رمز غلط در برابر v2 رد می‌شود");
ok(recoverBackupPassword(v2) === PASSWORD, "رمز از v2 بازیابی می‌شود (برای زمان‌بند)");
ok(PASSWORD.length >= BACKUP_KEY_MIN_LEN, `طول رمز آزمایشی ≥ ${BACKUP_KEY_MIN_LEN}`);

const v1 = hashBackupKey(PASSWORD);
ok(backupKeyFormat(v1) === "v1", "فرمت قدیمی v1 شناسایی می‌شود");
ok(verifyBackupKey(PASSWORD, v1), "رمز درست در برابر v1 (سازگاری قدیمی) تأیید می‌شود");
ok(!verifyBackupKey(WRONG, v1), "رمز غلط در برابر v1 رد می‌شود");
ok(recoverBackupPassword(v1) === null, "از v1 رمزی بازیابی نمی‌شود (null)");
ok(backupKeyFormat("garbage") === "", "مقدار خراب = فرمت خالی");
ok(verifyBackupKey(PASSWORD, "garbage") === false, "مقدار خراب در verify رد می‌شود");

/* محیط فایل آزمایشی */
for (const d of [TMP_PUBLIC, TMP_DATA, TMP_BACKUPS]) rmSync(d, { recursive: true, force: true });
mkdirSync(`${TMP_PUBLIC}/uploads/media`, { recursive: true });
mkdirSync(`${TMP_DATA}/uploads/docs`, { recursive: true });
writeFileSync(`${TMP_PUBLIC}/uploads/media/phase3.png`, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01]));
writeFileSync(`${TMP_DATA}/uploads/docs/phase3.pdf`, Buffer.from([0x25, 0x50, 0x44, 0x46, 0x01]));

/* ═══ ۳) بکاپ خودکار v2 — قفل با «رمز» و باز شدن پس از حذف BACKUP_KEY ═══ */
console.log("\n═══ ۳) بکاپ خودکار v2 (قفل با رمز) ═══");
copyFileSync("/home/z/my-project/db/custom.db", TMP_DB);
const client = new PrismaClient({ datasources: { db: { url: `file:${TMP_DB}` } } });

/* seed کلیدهای جدید روی کپی */
await setSetting(client, "notifyConfig", JSON.stringify({ welcome: { channels: { sms: true }, templates: { sms: "سلام {نام_کوچک}" } } }));
await setSetting(client, "emailTemplate", "<html>قالب آزمایشی</html>");
await setSetting(client, "smtp.host", "mail.example.com");
await setSetting(client, "smtp.pass", "enc:fake-secret-value");
await setSetting(client, "sms.provider", "kavenegar");
await setSetting(client, "memberIpPurge.lastRunAt", new Date().toISOString());
await setSetting(client, "backup.schedule", JSON.stringify({ enabled: false, everyDays: 1, time: "03:00", retention: 3, lastRunAt: null, lastStatus: "", lastFile: null }));

const v2Full = encodeBackupKey(PASSWORD);
const auto2 = await runAutoBackup({
  client,
  publicDir: TMP_PUBLIC,
  dataDir: TMP_DATA,
  backupDir: TMP_BACKUPS,
  serverKeyHash: v2Full,
  serverPassword: recoverBackupPassword(v2Full),
  retention: 5,
});
ok(auto2.startsWith("alpnavardan-auto-backup-"), `بکاپ خودکار v2 ساخته شد — ${auto2}`);

const { readFile } = await import("node:fs/promises");
const file2 = new Uint8Array(await readFile(`${TMP_BACKUPS}/${auto2}`));

let opened = false;
try {
  openBackup(file2, PASSWORD);
  opened = true;
} catch {
  opened = false;
}
ok(opened, "فایل v2 مستقیم با «رمز» باز می‌شود (نه با هش)");

let hashOpens = false;
try {
  openBackup(file2, v2Full);
  hashOpens = true;
} catch {
  hashOpens = false;
}
ok(!hashOpens, "فایل v2 با رشتهٔ هش باز نمی‌شود (رمز = کلید)");

/* resolveBackupSecret — با کلید سرور */
ok(resolveBackupSecret(file2, PASSWORD, v2Full) === PASSWORD, "resolve با BACKUP_KEY موجود: رمز درست → رمز");
let threwWrong = "";
try {
  resolveBackupSecret(file2, WRONG, v2Full);
} catch (e) {
  threwWrong = (e as Error).message;
}
ok(threwWrong.includes("رمز بکاپ خودکار اشتباه"), `رمز غلط با کلید موجود → خطای رمز («${threwWrong.slice(0, 40)}…»)`);

/* resolveBackupSecret — پس از حذف BACKUP_KEY (serverKey="") */
ok(resolveBackupSecret(file2, PASSWORD, "") === PASSWORD, "پس از حذف BACKUP_KEY: رمز درست فایل v2 را باز می‌کند");
let threwNoKey = "";
try {
  resolveBackupSecret(file2, WRONG, "");
} catch (e) {
  threwNoKey = (e as Error).message;
}
ok(threwNoKey.includes("رمز بکاپ خودکار اشتباه"), `پس از حذف BACKUP_KEY: رمز غلط → خطای رمز («${threwNoKey.slice(0, 40)}…»)`);

/* ═══ ۴) سازگاری v1 — بکاپ قدیمی با هش قفل‌شده ═══ */
console.log("\n═══ ۴) سازگاری بکاپ‌های قدیمی (v1) ═══");
const v1Full = hashBackupKey(PASSWORD);
const auto1 = await runAutoBackup({
  client,
  publicDir: TMP_PUBLIC,
  dataDir: TMP_DATA,
  backupDir: TMP_BACKUPS,
  serverKeyHash: v1Full,
  serverPassword: null, // کلید قدیمی رمز را ندارد
  retention: 5,
});
const file1 = new Uint8Array(await readFile(`${TMP_BACKUPS}/${auto1}`));
ok(resolveBackupSecret(file1, PASSWORD, v1Full) === v1Full, "بکاپ v1 با BACKUP_KEYِ v1 + رمز درست → باز با هش");
let threw1 = "";
try {
  resolveBackupSecret(file1, WRONG, v1Full);
} catch (e) {
  threw1 = (e as Error).message;
}
ok(threw1.includes("رمز بکاپ خودکار اشتباه"), "بکاپ v1 + رمز غلط → خطای رمز");
let threw1b = "";
try {
  resolveBackupSecret(file1, PASSWORD, "");
} catch (e) {
  threw1b = (e as Error).message;
}
ok(threw1b.includes("رمز بکاپ خودکار اشتباه"), "بکاپ v1 بدون BACKUP_KEY → خطای رمز (رمز تنها کافی نیست)");
/* بکاپ v1 با کلید v2 هم نباید اشتباهی باز شود */
let threw1c = "";
try {
  resolveBackupSecret(file1, PASSWORD, v2Full);
} catch (e) {
  threw1c = (e as Error).message;
}
ok(threw1c.includes("رمز بکاپ خودکار اشتباه"), "بکاپ v1 در برابر کلید v2 ناموفق → خطای رمز");

/* ═══ ۵) پوشش و ریستور گردشی روی کپی ═══ */
console.log("\n═══ ۵) پوشش کلیدها در بکاپ + ریستور گردشی ═══");
const build = await buildBackup({
  client,
  publicDir: TMP_PUBLIC,
  dataDir: TMP_DATA,
  sectionKeys: [...BACKUP_SECTION_KEYS],
  secret: PASSWORD,
  keySource: 0,
  createdBy: "تست فاز ۳",
});
const opened2 = openBackup(build.file, PASSWORD);
const settingRows = opened2.tables.setting as { key: string; value: string }[];
const keys = new Set(settingRows.map((r) => r.key));
for (const k of [
  "notifyConfig",
  "emailTemplate",
  "smtp.host",
  "smtp.pass",
  "sms.provider",
  "articleCategories",
  "tripCategories",
  "homeHero",
  "homeSections",
  "homeStats",
  "homeGallery",
  "mediaCategories",
  "mediaFolders",
  "user_doc_templates",
  "weatherOwmKey",
  "backup.schedule",
]) {
  ok(keys.has(k), `ردیف «${k}» داخل بکاپ است`);
}
for (const k of ["mf_morning_backup", "memberIpPurge.lastRunAt", "commentsSeenAt", "shortDescription", "fullDescription"]) {
  ok(!keys.has(k), `ردیف runtime/قدیمی «${k}» داخل بکاپ نیست`);
}
const notifyVal = JSON.stringify({ welcome: { channels: { sms: true }, templates: { sms: "سلام {نام_کوچک}" } } });
ok(settingRows.find((r) => r.key === "notifyConfig")?.value === notifyVal, "مقدار notifyConfig سالم در بکاپ است");

/* تغییر داده + ریستور */
await setSetting(client, "notifyConfig", JSON.stringify({ welcome: { channels: { sms: false } } }));
await setSetting(client, "backup.schedule", JSON.stringify({ enabled: true, everyDays: 9, time: "05:00", retention: 2, lastRunAt: new Date().toISOString(), lastStatus: "x", lastFile: null }));
const result = await restoreBackup({
  client,
  publicDir: TMP_PUBLIC,
  dataDir: TMP_DATA,
  file: build.file,
  secret: PASSWORD,
  sectionKeys: [],
  safety: { file: build.file, secret: PASSWORD },
});
ok(result.sections.length === BACKUP_SECTIONS.length, `ریستور کامل — ${result.sections.length} بخش`);
const after = await client.setting.findUnique({ where: { key: "notifyConfig" } });
ok(after?.value === notifyVal, "notifyConfig پس از ریستور به مقدار بکاپ برگشت");
const schedAfter = await client.setting.findUnique({ where: { key: "backup.schedule" } });
const schedParsed = JSON.parse(schedAfter?.value ?? "{}") as { enabled?: boolean; everyDays?: number; sections?: string[] };
ok(schedParsed.enabled === true && schedParsed.everyDays === 9, "زمان‌بندی بکاپ خودکار با مقدار «فعلی سرور» حفظ شد (از بکاپ برنمی‌گردد)");

/* بکاپ ایمنیِ مسیر بدون کلید — رمزِ کاربر */
const noKeySafety = await buildBackup({
  client,
  publicDir: TMP_PUBLIC,
  dataDir: TMP_DATA,
  sectionKeys: [...BACKUP_SECTION_KEYS],
  secret: PASSWORD,
  keySource: 1,
  createdBy: "بکاپ ایمنی بدون BACKUP_KEY (تست)",
});
let safetyOpens = false;
try {
  decryptBackup(noKeySafety.file, PASSWORD);
  safetyOpens = true;
} catch {
  safetyOpens = false;
}
ok(safetyOpens, "بکاپ ایمنیِ مسیر بدون کلید با رمزِ واردشدهٔ کاربر باز می‌شود");

await client.$disconnect();

console.log(`\n${failures === 0 ? "✅ همهٔ آزمون‌های فاز ۳ گذشت" : `❌ ${failures} آزمون شکست خورد`}`);
process.exit(failures === 0 ? 0 : 1);
