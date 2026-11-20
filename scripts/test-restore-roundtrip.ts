/**
 * تست ریستور واقعی روی «کپی» دیتابیس — بدون دست‌زدن به db/custom.db.
 *
 * ۱) بکاپ کامل می‌سازد (همهٔ ۱۳ بخش، کلید سرور).
 * ۲) دیتابیس را به /tmp کپی می‌کند و به کCopy وصل می‌شود.
 * ۳) restoreBackup را روی کپی اجرا می‌کند.
 * ۴) تعداد ردیف‌های جدول‌های کلیدی + ستون userAgent را روی کپی بررسی می‌کند.
 *
 * اجرا: bun scripts/test-restore-roundtrip.ts
 */
import { PrismaClient } from "@prisma/client";
import { copyFileSync } from "node:fs";
import { buildBackup } from "../src/lib/backup/build";
import { BACKUP_SECTION_KEYS } from "../src/lib/backup/sections";
import { restoreBackup } from "../src/lib/backup/restore";

const SECRET = "test-restore-roundtrip-secret";
const TMP_DB = "/tmp/alp-restore-test.db";

let failures = 0;
const ok = (cond: boolean, label: string) => {
  console.log(`${cond ? "✓" : "✗"} ${label}`);
  if (!cond) failures++;
};

/* ۱) بکاپ کامل */
const live = new PrismaClient();
const res = await buildBackup({
  client: live,
  publicDir: "/home/z/my-project/public",
  dataDir: "/home/z/my-project/db",
  sectionKeys: [...BACKUP_SECTION_KEYS],
  secret: SECRET,
  keySource: 1,
  createdBy: "تست ریستور round-trip",
  now: new Date(),
});
await live.$disconnect();
console.log(`بکاپ ساخته شد: ${(res.file.length / 1024 / 1024).toFixed(1)}MB — جدول‌ها=${Object.keys(res.manifest.tables).length}`);

/* ۲) کپی دیتابیس + ریستور روی کپی */
copyFileSync("/home/z/my-project/db/custom.db", TMP_DB);
const test = new PrismaClient({ datasources: { db: { url: `file:${TMP_DB}` } } });
const before = {
  pageVisit: await test.pageVisit.count(),
  auditLog: await test.auditLog.count(),
  weatherLog: await test.weatherLog.count(),
  setting: await test.setting.count(),
};

/* بکاپ ایمنی از وضعیت فعلی کپی — برای rollback در صورت خطای ریستور */
const safety = await buildBackup({
  client: test,
  publicDir: "/home/z/my-project/public",
  dataDir: "/home/z/my-project/db",
  sectionKeys: [...BACKUP_SECTION_KEYS],
  secret: SECRET,
  keySource: 1,
  createdBy: "تست ریستور — بکاپ ایمنی",
  now: new Date(),
});

/* یک ردیف اضافه می‌کنیم تا مطمئن شویم ریستور deleteMany می‌کند و به تعداد دقیق بکاپ برمی‌گردد */
await test.pageVisit.create({ data: { path: "__restore-test__", visitorId: "restoretest0001", sessionId: "restoretest0001", browser: "chrome", device: "desktop" } });

const result = await restoreBackup({
  client: test,
  publicDir: "/tmp/alp-restore-public",
  dataDir: "/tmp/alp-restore-data",
  file: res.file,
  secret: SECRET,
  sectionKeys: [...BACKUP_SECTION_KEYS],
  safety: { file: safety.file, secret: SECRET },
});
console.log(`ریستور اجرا شد — بخش‌ها=${result.sections.length}, جدول‌های بازگشته=${Object.keys(result.rows).length}`);

/* ۳) بررسی‌ها روی کپی */
const after = {
  pageVisit: await test.pageVisit.count(),
  auditLog: await test.auditLog.count(),
  weatherLog: await test.weatherLog.count(),
  setting: await test.setting.count(),
};
const manifestCounts = res.manifest.tables;
ok(after.pageVisit === manifestCounts.pageVisit?.count, `pageVisit به تعداد دقیق بکاپ برگشت (${after.pageVisit}/${manifestCounts.pageVisit?.count})`);
ok(after.auditLog === manifestCounts.auditLog?.count, `auditLog به تعداد دقیق بکاپ برگشت (${after.auditLog}/${manifestCounts.auditLog?.count})`);
ok(after.weatherLog === manifestCounts.weatherLog?.count, `weatherLog به تعداد دقیق بکاپ برگشت (${after.weatherLog}/${manifestCounts.weatherLog?.count})`);
ok(after.setting === manifestCounts.setting?.count, `setting به تعداد دقیق بکاپ برگشت (${after.setting}/${manifestCounts.setting?.count})`);

const testRowGone = (await test.pageVisit.count({ where: { path: "__restore-test__" } })) === 0;
ok(testRowGone, "ردیف اضافه‌شدهٔ موقت با ریستور پاک شد (deleteMany درست کار می‌کند)");

const cols = await test.$queryRawUnsafe<{ name: string }[]>("PRAGMA table_info(PageVisit)");
ok(cols.some((c) => c.name === "visitorId"), "ستون visitorId پس از ریستور روی دیتابیس کپی موجود است");
const restoredVid = await test.pageVisit.findFirst({ where: { visitorId: { not: "" } }, select: { visitorId: true } });
ok(!!restoredVid, `مقادیر visitorId از بکاپ بازگشتند (نمونه: ${restoredVid?.visitorId?.slice(0, 40) ?? "—"})`);

const settingKeys = (await test.setting.findMany({ select: { key: true } })).map((r) => r.key);
ok(!settingKeys.includes("shortDescription") && !settingKeys.includes("fullDescription"), "ریستور کلیدهای حذف‌شدهٔ «توضیحات» را برنمی‌گرداند");
ok(settingKeys.includes("weatherTranslateId"), "مدارک ترجمه‌گر هواشناسی پس از ریستور سر جای خودند");
ok(settingKeys.includes("seoTitleMode"), "قالب «عنوان نمایشی سایت» (seoTitleMode) پس از ریستور برقرار است");

await test.$disconnect();
console.log(failures === 0 ? "\nریستور round-trip کامل موفق ✓" : `\n${failures} بررسی ناموفق ✗`);
process.exit(failures === 0 ? 0 : 1);
