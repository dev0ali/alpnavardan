/**
 * تست E2E زندهٔ فاز ۳ — کل زنجیرهٔ HTTP پشتیبانی و بازیابی با رفتار v2:
 *
 *  ۱) تنظیم رمز بکاپ خودکار از پنل (PUT /api/admin/backup/key) →
 *     متغیر BACKUP_KEY با فرمت scryptenc در .env ساخته می‌شود.
 *  ۲) GET schedule → keyConfigured=true, keyFormat="v2".
 *  ۳) اجرای بکاپ خودکار (runAutoBackup با رمز بازیابی‌شده از .env).
 *  ۴) ریستور HTTP با رمز غلط → خطای «رمز بکاپ خودکار اشتباه است».
 *  ۵) حذف BACKUP_KEY از .env → ریستور HTTP با رمز درست موفق (خواستهٔ اصلی).
 *  ۶) بدون کلید، رمز غلط → خطای رمز.
 *
 * ایمنی تست: رمز مدیر موقتاً عوض و در پایان دقیقاً بازگردانده می‌شود؛
 * .env در پایان به حالت اولیه برمی‌گردد؛ فایل‌های آزمایشی پاک می‌شوند.
 * اجرا: bun scripts/phase3_e2e_test.ts
 */
import { PrismaClient } from "@prisma/client";
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { copyFileSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const BASE = "http://localhost:3000";
const ENV_PATH = "/home/z/my-project/.env";
const AUTO_DIR = "/home/z/my-project/db/auto-backups";
const PRE_DIR = "/home/z/my-project/db/pre-restore";

const ADMIN_PASS = "Phase3-E2E-Admin-1404";
const BACKUP_PASS = "Phase3-E2E-Back-1404!";
const WRONG_PASS = "Phase3-E2E-Wrong-000!";

let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

const hashPassword = (password) => {
  const salt = randomBytes(16).toString("hex");
  return `s1$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
};

const prisma = new PrismaClient();

/* ═══ آماده‌سازی: رمز موقت مدیر + کوکی نشست ═══ */
const admin = await prisma.member.findFirst({ where: { role: "admin" } });
if (!admin) throw new Error("no admin");
const originalHash = admin.passwordHash;
await prisma.member.update({ where: { id: admin.id }, data: { passwordHash: hashPassword(ADMIN_PASS) } });

const secret =
  (process.env.AUTH_SECRET || "").trim() || readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();
const newHashRow = await prisma.member.findUnique({ where: { id: admin.id } });
const pv = createHmac("sha256", secret).update(`pw:${newHashRow.passwordHash}`).digest("base64url").slice(0, 22);
const body = Buffer.from(JSON.stringify({ uid: admin.id, role: admin.role, exp: Date.now() + 3600_000, pv })).toString("base64url");
const sig = createHmac("sha256", secret).update(body).digest("base64url");
const COOKIE = `cg_session=${body}.${sig}`;

const envBackup = readFileSync(ENV_PATH, "utf8");
const autoBefore = existsSync(AUTO_DIR) ? readdirSync(AUTO_DIR) : [];
const preBefore = existsSync(PRE_DIR) ? readdirSync(PRE_DIR) : [];

const api = async (pathName, init = {}) => {
  const res = await fetch(`${BASE}${pathName}`, { ...init, headers: { ...(init.headers ?? {}), cookie: COOKIE } });
  let json = null;
  try { json = await res.json(); } catch { /* body isn't json */ }
  return { status: res.status, json };
};

try {
  /* ═══ ۱) وضعیت اولیه: بدون کلید ═══ */
  console.log("\n═══ ۱) وضعیت اولیه (بدون BACKUP_KEY) ═══");
  const sched0 = await api("/api/admin/backup/schedule");
  ok(sched0.json?.keyConfigured === false, "GET schedule — keyConfigured=false", `keyFormat=${sched0.json?.keyFormat}`);
  ok(!envBackup.includes("BACKUP_KEY="), ".env اولیه متغیر BACKUP_KEY ندارد (پیش‌فرض دیپلوی)");

  /* ═══ ۲) تعیین رمز از پنل → ساخت متغیر ═══ */
  console.log("\n═══ ۲) تعیین رمز بکاپ خودکار از پنل ═══");
  const put = await api("/api/admin/backup/key", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ adminPassword: ADMIN_PASS, currentBackupPassword: "", newBackupPassword: BACKUP_PASS, confirmBackupPassword: BACKUP_PASS }),
  });
  ok(put.status === 200 && put.json?.ok === true, "PUT key — تعیین رمز موفق", put.json?.error ?? "");
  const envAfter = readFileSync(ENV_PATH, "utf8");
  const keyLine = envAfter.split(/\r?\n/).find((l) => l.startsWith("BACKUP_KEY=")) ?? "";
  ok(keyLine.startsWith("BACKUP_KEY=scryptenc:"), "متغیر BACKUP_KEY با فرمت v2 (scryptenc) در .env ساخته شد", keyLine.slice(0, 40) + "…");

  const sched1 = await api("/api/admin/backup/schedule");
  ok(sched1.json?.keyConfigured === true, "GET schedule — keyConfigured=true");
  ok(sched1.json?.keyFormat === "v2", "GET schedule — keyFormat=v2");

  /* ═══ ۳) بکاپ خودکار با رمز بازیابی‌شده ═══ */
  console.log("\n═══ ۳) اجرای بکاپ خودکار (با رمز v2) ═══");
  const { runAutoBackup } = await import("../src/lib/backup/schedule");
  const { currentBackupKeyHash, recoverBackupPassword } = await import("../src/lib/backup/key");
  const keyHash = currentBackupKeyHash();
  const recovered = recoverBackupPassword(keyHash);
  ok(recovered === BACKUP_PASS, "رمز از BACKUP_KEY بازیابی شد (برای زمان‌بند)");
  const name = await runAutoBackup({
    client: prisma,
    publicDir: "/home/z/my-project/public",
    dataDir: "/home/z/my-project/db",
    backupDir: AUTO_DIR,
    serverKeyHash: keyHash,
    serverPassword: recovered,
    retention: 5,
  });
  ok(true, `بکاپ خودکار ساخته شد — ${name}`);

  /* ═══ ۴) ریستور با رمز غلط (کلید موجود) ═══ */
  console.log("\n═══ ۴) ریستور HTTP با رمز غلط (کلید موجود) ═══");
  const wrongForm = new FormData();
  wrongForm.set("autoName", name);
  wrongForm.set("backupPassword", WRONG_PASS);
  wrongForm.set("adminPassword", ADMIN_PASS);
  wrongForm.set("sections", JSON.stringify(["polls"]));
  wrongForm.set("confirm", "بازیابی");
  const wrong = await api("/api/admin/backup/restore", { method: "POST", body: wrongForm });
  ok(wrong.status === 400 && String(wrong.json?.error).includes("رمز بکاپ خودکار اشتباه"), "رمز غلط → خطای رمز", wrong.json?.error ?? "");

  /* ═══ ۵) حذف BACKUP_KEY → ریستور با رمز درست ═══ */
  console.log("\n═══ ۵) حذف BACKUP_KEY از .env → ریستور با رمز درست ═══");
  writeFileSync(ENV_PATH, envBackup, "utf8");
  process.env.BACKUP_KEY = "";
  const sched2 = await api("/api/admin/backup/schedule");
  ok(sched2.json?.keyConfigured === false, "پس از حذف: keyConfigured=false");

  const rightForm = new FormData();
  rightForm.set("autoName", name);
  rightForm.set("backupPassword", BACKUP_PASS);
  rightForm.set("adminPassword", ADMIN_PASS);
  rightForm.set("sections", JSON.stringify(["polls"]));
  rightForm.set("confirm", "بازیابی");
  const right = await api("/api/admin/backup/restore", { method: "POST", body: rightForm });
  ok(right.status === 200 && right.json?.ok === true, "پس از حذف BACKUP_KEY: رمز درست → ریستور موفق ✓ (خواستهٔ اصلی)", right.json?.error ?? "");

  /* ═══ ۶) بدون کلید → رمز غلط ═══ */
  console.log("\n═══ ۶) بدون کلید → رمز غلط ═══");
  const wrong2Form = new FormData();
  wrong2Form.set("autoName", name);
  wrong2Form.set("backupPassword", WRONG_PASS);
  wrong2Form.set("adminPassword", ADMIN_PASS);
  wrong2Form.set("sections", JSON.stringify(["polls"]));
  wrong2Form.set("confirm", "بازیابی");
  const wrong2 = await api("/api/admin/backup/restore", { method: "POST", body: wrong2Form });
  ok(wrong2.status === 400 && String(wrong2.json?.error).includes("رمز بکاپ خودکار اشتباه"), "بدون کلید و با رمز غلط → خطای رمز (رمز صحیح الزامی است)", wrong2.json?.error ?? "");
} finally {
  /* ═══ پاک‌سازی کامل ═══ */
  writeFileSync(ENV_PATH, envBackup, "utf8");
  process.env.BACKUP_KEY = "";
  await prisma.member.update({ where: { id: admin.id }, data: { passwordHash: originalHash } });
  if (existsSync(AUTO_DIR)) {
    for (const f of readdirSync(AUTO_DIR)) if (!autoBefore.includes(f)) rmSync(path.join(AUTO_DIR, f), { force: true });
  }
  if (existsSync(PRE_DIR)) {
    for (const f of readdirSync(PRE_DIR)) if (!preBefore.includes(f)) rmSync(path.join(PRE_DIR, f), { force: true });
  }
  await prisma.$disconnect();
  console.log("\n— پاک‌سازی: .env، رمز مدیر، فایل‌های آزمایشی بازگردانده/حذف شدند —");
}

console.log(`\n${failures === 0 ? "✅ E2E فاز ۳ کامل موفق" : `❌ ${failures} بررسی شکست خورد`}`);
process.exit(failures === 0 ? 0 : 1);
