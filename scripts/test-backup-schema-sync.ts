/**
 * تست همگامی بکاپ/ریستور با اسکیما — خواستهٔ کاربر:
 * «چک کن تغییرات اسکیما در بکاپ/ریستور به‌روز باشه».
 *
 * ۱) بکاپ کامل با همهٔ بخش‌ها می‌سازد.
 * ۲) manifest را بازرسی می‌کند: همهٔ مدل‌های اسکیما (به‌جز ۳ جدول موقت OTP) باید
 *    داخل بکاپ باشند؛ مخصوصاً pageVisit با فیلد تازهٔ userAgent و weatherLog/authLog/messageLog.
 * ۳) فایل بکاپ را باز می‌کند و ردیف‌های Setting را چک می‌کند:
 *    - مدارک ترجمه‌گر هواشناسی (weatherTranslate*) باید باشند.
 *    - کلیدهای حذف‌شدهٔ تب «توضیحات» (shortDescription/fullDescription) نباید باشند.
 * ۴) فیلدهای هواشناسی قله (forecastUrl/forecastCacheHours) در manifest بخش قله‌ها.
 *
 * اجرا: bun scripts/test-backup-schema-sync.ts
 */
import { PrismaClient } from "@prisma/client";
import { unzipSync, strFromU8 } from "fflate";
import { buildBackup } from "../src/lib/backup/build";
import { BACKUP_SECTION_KEYS } from "../src/lib/backup/sections";
import { decryptBackup } from "../src/lib/backup/crypto";

let failures = 0;
const ok = (cond: boolean, label: string) => {
  console.log(`${cond ? "✓" : "✗"} ${label}`);
  if (!cond) failures++;
};

const client = new PrismaClient();
const res = await buildBackup({
  client,
  publicDir: "/home/z/my-project/public",
  dataDir: "/home/z/my-project/db",
  sectionKeys: [...BACKUP_SECTION_KEYS],
  secret: "test-schema-sync-secret",
  keySource: 1,
  createdBy: "تست همگامی اسکیما",
  now: new Date(),
});

const m = res.manifest;
console.log(`بکاپ ساخته شد — scope=${res.scope}, بخش‌ها=${m.sections.length}, جدول‌ها=${Object.keys(m.tables).length}`);

/* ۱) همهٔ مدل‌های اسکیما باید در بکاپ باشند (به‌جز جداول موقت OTP/تأیید/ریست) */
const schemaModels = [
  "member", "booking", "programNotifyRequest", "program", "contentPreset",
  "report", "peak", "track", "article", "galleryImage", "comment",
  "testimonial", "rating", "contactMessage", "newsletterSubscriber",
  "setting", "auditLog", "pageVisit", "messageLog", "authLog", "weatherLog",
];
const missing = schemaModels.filter((t) => !(t in m.tables));
ok(missing.length === 0, `همهٔ ${schemaModels.length} مدل اسکیما داخل بکاپ هستند` + (missing.length ? ` — غایب: ${missing.join(", ")}` : ""));

const tempTables: string[] = ["otpChallenge", "verifyChallenge", "passwordResetChallenge"].filter((t) => t in m.tables);
ok(tempTables.length === 0, "جدول‌های موقت OTP/تأیید/ریست عمداً بکاپ نمی‌شوند");

/* ۲) فیلدهای تحلیل بازدید در PageVisit (نسخهٔ ۵ — دستگاه/مرورگر به‌جای userAgent خام) */
const pvFields = m.tables.pageVisit?.fields ?? {};
ok(
  "device" in pvFields && "browser" in pvFields && "visitorId" in pvFields && "sessionId" in pvFields,
  "فیلدهای تحلیل بازدید (device/browser/visitorId/sessionId) در جدول pageVisit داخل بکاپ است",
);

/* ۳) لاگ‌های پنج‌گانهٔ گزارش فعالیت‌ها */
for (const t of ["auditLog", "pageVisit", "messageLog", "authLog", "weatherLog"]) {
  ok(t in m.tables, `جدول ${t} (گزارش فعالیت‌ها) داخل بکاپ است — ${m.tables[t]?.count ?? 0} ردیف`);
}

/* ۴) فیلدهای هواشناسی قله */
const peakFields = m.tables.peak?.fields ?? {};
ok("forecastUrl" in peakFields && "forecastCacheHours" in peakFields, "فیلدهای هواشناسی قله (forecastUrl/forecastCacheHours) روی بخش «قله‌ها» هستند");

/* ۵) محتوای ردیف‌های Setting — باز کردن فایل رمزشده */
const zipped = unzipSync(decryptBackup(res.file, "test-schema-sync-secret"));
const settingRows = JSON.parse(strFromU8(zipped["db/setting.json"] as Uint8Array)) as { key: string }[];
const keys = new Set(settingRows.map((r) => r.key));
ok(
  ["weatherTranslateId", "weatherTranslateSecret", "weatherTranslateKeys"].every((k) => keys.has(k)),
  "مدارک ترجمه‌گر هواشناسی (تب هواشناسی) داخل بکاپ تنظیمات است",
);
ok(!keys.has("shortDescription") && !keys.has("fullDescription"), "کلیدهای حذف‌شدهٔ تب «توضیحات» داخل بکاپ نمی‌آیند");

/* ۶) ناورنای کامل Setting — رجیستری مرکزی «setting-keys.ts» (تنظیمات هویت +
 * زمان‌بندی بکاپ + notifyConfig/emailTemplate + smtp/sms + دسته‌بندی‌ها +
 * home* + media* + قالب مدارک + OWM) ملاک است:
 * هر ردیف مجازِ موجود در DB باید داخل بکاپ باشد و هیچ ردیف خارج از فهرست مجاز نباید باشد.
 * (اگر backup.schedule در DB نباشد یعنی پیکربندی نشده و طبیعتاً در بکاپ هم نیست.) */
const { isBackupableSettingKey } = await import("../src/lib/backup/setting-keys");
const { SCHEDULE_SETTING_KEY } = await import("../src/lib/backup/keys");
const scheduleRow = settingRows.find((r) => r.key === SCHEDULE_SETTING_KEY);
const dbRows = await client.setting.findMany({ select: { key: true } });
const dbAllowed = dbRows.map((r) => r.key).filter((k) => isBackupableSettingKey(k));
const leaked = [...keys].filter((k) => !isBackupableSettingKey(k));
const dropped = dbAllowed.filter((k) => !keys.has(k));
ok(leaked.length === 0, "هیچ کلید غیرمجازی داخل بکاپ تنظیمات نیست" + (leaked.length ? ` — لو رفته: ${leaked.join(", ")}` : ""));
ok(dropped.length === 0, "همهٔ کلیدهای مجاز موجود در DB داخل بکاپ هستند" + (dropped.length ? ` — جا مانده: ${dropped.join(", ")}` : ""));
ok(dbRows.some((r) => r.key === SCHEDULE_SETTING_KEY) === (scheduleRow !== undefined), "کلید زمان‌بندی بکاپ خودکار: «اگر در DB باشد داخل بکاپ هست» برقرار است");
console.log(`  └ کلیدهای Setting داخل بکاپ: ${[...keys].sort().join(", ")}`);

await client.$disconnect();
console.log(failures === 0 ? "\nهمهٔ بررسی‌ها موفق ✓" : `\n${failures} بررسی ناموفق ✗`);
process.exit(failures === 0 ? 0 : 1);
