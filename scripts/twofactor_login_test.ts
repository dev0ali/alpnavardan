/**
 * تست جامع «ورود دو مرحله‌ای» (2FA).
 *
 * D1  فعال‌سازی بدون رمز عبور → 403؛ بدون اپلیکیشن → 403
 * D2  فعال‌سازی با کد غلط → 401؛ با کد درست → موفق
 * D3  مسیر رمز: رمز درست → requires2fa (بدون کوکی!)؛ کد غلط → 401؛
 *     کد درست → نشست؛ همان کد دوباره (replay) → 401
 * D4  مسیر کد آفلاین (بدون پیامک): کد درست → requires2fa؛ رمز غلط → 401؛
 *     رمز درست → نشست
 * D5  مسیر کد پیامکی: درخواست کد (dev-log، همان کد اپلیکیشن) → کد درست →
 *     requires2fa → رمز → نشست
 * D6  توکن دست‌کاری‌شده → 400؛ تغییر رمز در میانهٔ جریان → توکن می‌میرد
 * D7  غیرفعال‌سازی: کد غلط → 401؛ کد درست → موفق؛ ورود با رمز مستقیم می‌شود
 * D8  آبشار: حذف کد آفلاین (TOTP) وقتی 2FA روشن است → 2FA هم خاموش می‌شود
 * D9  بازیابی رمز با ایمیل: 2FA روشن → رمز عوض می‌شود ولی نشست صادر نمی‌شود
 * D10 بدون 2FA همهٔ مسیرها مثل قبل مستقیم نشست می‌دهند (رگرسیون)
 *
 * اجرا: bun scripts/twofactor_login_test.ts   (سرور باید روی :3000 روشن باشد)
 * پاک‌سازی: حساب/داده‌های آزمایشی در پایان حذف می‌شوند.
 */
import { PrismaClient } from "@prisma/client";
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { currentTotp, generateTotpSecret } from "../src/lib/totp";

const BASE = "http://localhost:3000";
const prisma = new PrismaClient();

let failures = 0;
let checks = 0;
const ok = (cond: unknown, label: string, extra = "") => {
  checks++;
  console.log(`${cond ? "✓" : "✗"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};
const section = (t: string) => console.log(`\n━━━ ${t} ━━━`);
const json = async (res: Response) => (await res.json().catch(() => null)) as Record<string, any> | null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cookieOf = (res: Response) =>
  (res.headers.getSetCookie?.() ?? []).find((c) => c.startsWith("cg_session=")) ?? "";
async function waitForFreshStep() {
  const remain = 30 - (Math.floor(Date.now() / 1000) % 30);
  await sleep(remain * 1000 + 1500);
}

const PHONE = "09125556611";
const PHONE_B = "09125556612";
const EMAIL = "twofactor-test@alpnavardan.ir";
const PASS = "TwoFactor-Test-1404!";
const PASS2 = "TwoFactor-New-1404!";
const NAME = "تست ورود دومرحله‌ای";

const SECRET =
  (process.env.AUTH_SECRET || "").trim() ||
  readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();

const scryptHash = (pw: string) => {
  const salt = randomBytes(16).toString("hex");
  return `s1$${salt}$${scryptSync(pw, salt, 64).toString("hex")}`;
};
const otpHash = (code: string) =>
  createHmac("sha256", SECRET).update(`alpnavardan-otp:${code}`).digest("hex");
const resetHash = (code: string) =>
  createHmac("sha256", SECRET).update(`alpnavardan-reset:${code}`).digest("hex");

/** استخراج کد پیامکی از هش چالش — ۱ میلیون حالت. */
async function crackOtp(key: string): Promise<string | null> {
  const row = await prisma.otpChallenge.findFirst({
    where: { identifierKey: key },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;
  for (let n = 0; n < 1_000_000; n++) {
    const code = String(n).padStart(6, "0");
    if (otpHash(code) === row.codeHash) return code;
  }
  return null;
}

async function cleanup() {
  const phones = [PHONE, PHONE_B];
  const members = await prisma.member.findMany({
    where: { OR: [{ phone: { in: phones } }, { email: EMAIL }] },
  });
  for (const m of members) {
    await prisma.memberSession.deleteMany({ where: { memberId: m.id } });
    await prisma.authLog.deleteMany({ where: { username: { in: [m.phone ?? "", m.email ?? ""] } } });
  }
  await prisma.member.deleteMany({ where: { OR: [{ phone: { in: phones } }, { email: EMAIL }] } });
  await prisma.otpChallenge.deleteMany({ where: { identifierKey: { in: [PHONE, PHONE_B] } } });
  await prisma.passwordResetChallenge.deleteMany({ where: { emailKey: EMAIL } });
  await prisma.messageLog.deleteMany({ where: { destination: { in: phones } } });
}

async function main() {
  section("D0) پیش‌شرط‌ها");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping?.ok) return;

  const secret = generateTotpSecret();
  await cleanup();
  // حساب اصلی: رمزدار + اپلیکیشن فعال + ایمیل (برای D9)
  const member = await prisma.member.create({
    data: {
      fullName: NAME, firstName: NAME, lastName: "", bio: "", isActive: true,
      nationalId: "", birthLabel: "", phone: PHONE, email: EMAIL, plan: "", city: "",
      experience: "", trackingCode: "", role: "member", passwordHash: scryptHash(PASS),
      phoneVerified: true, emailVerified: true, otpSecret: secret, otpEnabled: true, otpLastStep: 0,
      twoFactorEnabled: false,
    },
  });

  const loginPw = async (pw: string) =>
    fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.1" },
      body: JSON.stringify({ identifier: PHONE, password: pw }),
    });
  const verify2fa = async (token: string, body: Record<string, unknown>) =>
    fetch(`${BASE}/api/auth/2fa/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.2" },
      body: JSON.stringify({ token, ...body }),
    });

  section("D1) پیش‌نیازهای فعال‌سازی");
  // نشست لازم است — با ورود رمزی (2FA خاموش) می‌گیریم
  const s0 = await loginPw(PASS);
  const cookie0 = cookieOf(s0);
  ok(s0.ok && !!cookie0, "ورود با رمز (بدون 2FA) → مستقیم نشست", `status=${s0.status}`);

  // کاربر بی‌رمز (B) — از مسیر کد پیامکی تصادفی وارد می‌شود تا نشست بگیرد
  await prisma.member.create({
    data: {
      fullName: NAME, firstName: NAME, lastName: "", bio: "", isActive: true,
      nationalId: "", birthLabel: "", phone: PHONE_B, email: "", plan: "", city: "",
      experience: "", trackingCode: "", role: "member", passwordHash: "",
      phoneVerified: true, otpSecret: "", otpEnabled: false, otpLastStep: 0,
      twoFactorEnabled: false,
    },
  });
  const reqB = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.1.1" },
    body: JSON.stringify({ identifier: PHONE_B }),
  });
  const codeB = await crackOtp(PHONE_B);
  ok(reqB.ok && !!codeB, "کد تصادفی برای B ساخته شد", codeB ?? "");
  const loginB = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.1.1" },
    body: JSON.stringify({ identifier: PHONE_B, code: codeB }),
  });
  const cookieB = cookieOf(loginB);
  ok(loginB.ok && !!cookieB, "ورود B با کد → نشست");
  const e1 = await fetch(`${BASE}/api/auth/2fa`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieB },
    body: JSON.stringify({ action: "enable", code: "123456" }),
  });
  ok(e1.status === 403, "فعال‌سازی بدون رمز عبور → 403", `status=${e1.status}`);
  // بدون اپلیکیشن (روی حساب اصلی — بدون دست‌زدن به رمز، نشست می‌ماند)
  await prisma.member.update({ where: { id: member.id }, data: { otpEnabled: false } });
  const e2 = await fetch(`${BASE}/api/auth/2fa`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie0 },
    body: JSON.stringify({ action: "enable", code: currentTotp(secret) }),
  });
  ok(e2.status === 403, "فعال‌سازی بدون اپلیکیشن → 403", `status=${e2.status}`);
  await prisma.member.update({ where: { id: member.id }, data: { otpEnabled: true } });

  section("D2) فعال‌سازی با کد");
  await waitForFreshStep();
  const wrongCode = currentTotp(secret) === "000000" ? "111111" : "000000";
  const e3 = await fetch(`${BASE}/api/auth/2fa`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie0 },
    body: JSON.stringify({ action: "enable", code: wrongCode }),
  });
  ok(e3.status === 401, "کد غلط → 401", `status=${e3.status}`);
  await waitForFreshStep();
  const e4 = await fetch(`${BASE}/api/auth/2fa`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie0 },
    body: JSON.stringify({ action: "enable", code: currentTotp(secret) }),
  });
  const e4data = await json(e4);
  ok(e4.ok && e4data?.ok === true, "کد درست → فعال شد");
  const st = await json(await fetch(`${BASE}/api/auth/2fa`, { headers: { cookie: cookie0 } }));
  ok(st?.enabled === true && st?.hasPassword === true && st?.hasTotp === true, "GET وضعیت: enabled + پیش‌نیازها");

  section("D3) مسیر رمز عبور — رمز درست، بعد کد اپلیکیشن");
  const p1 = await loginPw(PASS);
  const p1data = await json(p1);
  ok(p1.ok && p1data?.requires2fa === true && p1data?.needs === "totp" && typeof p1data?.token === "string",
    "رمز درست → requires2fa (needs=totp) + توکن", `status=${p1.status}`);
  ok(!cookieOf(p1), "نشست هنوز صادر نشده (بدون کوکی)");
  const token1 = String(p1data?.token ?? "");
  // کد غلط
  const v1 = await verify2fa(token1, { code: "000000" === currentTotp(secret) ? "111111" : "000000" });
  ok(v1.status === 401 && !cookieOf(v1), "کد اپلیکیشن غلط → 401 بدون نشست", `status=${v1.status}`);
  // کد درست
  await waitForFreshStep();
  const goodCode = currentTotp(secret);
  const v2 = await verify2fa(token1, { code: goodCode });
  ok(v2.ok && !!cookieOf(v2), "کد اپلیکیشن درست → نشست", `status=${v2.status}`);
  // replay همان کد
  const v3 = await verify2fa(token1, { code: goodCode });
  ok(v3.status === 401, "همان کد دوباره → 401 (replay)", `status=${v3.status}`);

  section("D4) مسیر کد آفلاین — کد درست، بعد رمز");
  await waitForFreshStep();
  const o1 = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.3" },
    body: JSON.stringify({ identifier: PHONE, code: currentTotp(secret) }),
  });
  const o1data = await json(o1);
  ok(o1.ok && o1data?.requires2fa === true && o1data?.needs === "password" && typeof o1data?.token === "string",
    "کد آفلاین درست → requires2fa (needs=password)", `status=${o1.status}`);
  ok(!cookieOf(o1), "نشست هنوز صادر نشده");
  const token2 = String(o1data?.token ?? "");
  const v4 = await verify2fa(token2, { password: "Wrong-Pass-1!" });
  ok(v4.status === 401 && !cookieOf(v4), "رمز غلط → 401 بدون نشست", `status=${v4.status}`);
  const v5 = await verify2fa(token2, { password: PASS });
  ok(v5.ok && !!cookieOf(v5), "رمز درست → نشست", `status=${v5.status}`);

  section("D5) مسیر کد پیامکی — کدِ درخواست‌شده، بعد رمز");
  // کاربر اپلیکیشن‌دار: پیامک همان کد لحظه‌ای اپلیکیشن را می‌برد (dev-log)
  const req = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.4" },
    body: JSON.stringify({ identifier: PHONE }),
  });
  const reqData = await json(req);
  ok(req.ok && reqData?.ok === true && reqData?.totp === true, "درخواست کد پیامکی → totp=true (dev-log)", `delivered=${reqData?.delivered}`);
  await waitForFreshStep();
  const o2 = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.4" },
    body: JSON.stringify({ identifier: PHONE, code: currentTotp(secret) }),
  });
  const o2data = await json(o2);
  ok(o2.ok && o2data?.requires2fa === true && o2data?.needs === "password", "کد پیامکی درست → requires2fa", `status=${o2.status}`);
  const v6 = await verify2fa(String(o2data?.token ?? ""), { password: PASS });
  ok(v6.ok && !!cookieOf(v6), "رمز درست → نشست", `status=${v6.status}`);

  section("D6) توکن نیمه‌وارد — دستکاری و تغییر رمز");
  const p2 = await loginPw(PASS);
  const p2data = await json(p2);
  const badToken = String(p2data?.token ?? "").slice(0, -3) + "aaa";
  const v7 = await verify2fa(badToken, { code: "123456" });
  ok(v7.status === 400, "توکن دست‌کاری‌شده → 400", `status=${v7.status}`);
  // تغییر رمز در میانهٔ جریان → توکن می‌میرد (اثرانگشت رمز)
  const origHashRow = await prisma.member.findUnique({ where: { id: member.id }, select: { passwordHash: true } });
  const origHash = origHashRow?.passwordHash ?? "";
  await prisma.member.update({ where: { id: member.id }, data: { passwordHash: scryptHash(PASS2) } });
  await waitForFreshStep();
  const v8 = await verify2fa(String(p2data?.token ?? ""), { code: currentTotp(secret) });
  ok(v8.status === 400, "تغییر رمز در میانهٔ جریان → توکن بی‌اعتبار", `status=${v8.status}`);
  // همان هش قبلی دقیقاً برگردد تا نشستِ cookie0 (pv) زنده بماند
  await prisma.member.update({ where: { id: member.id }, data: { passwordHash: origHash } });

  section("D7) غیرفعال‌سازی");
  await waitForFreshStep();
  const d1 = await fetch(`${BASE}/api/auth/2fa`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie0 },
    body: JSON.stringify({ action: "disable", code: "000000" === currentTotp(secret) ? "111111" : "000000" }),
  });
  ok(d1.status === 401, "غیرفعال‌سازی با کد غلط → 401", `status=${d1.status}`);
  await waitForFreshStep();
  const d2 = await fetch(`${BASE}/api/auth/2fa`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie0 },
    body: JSON.stringify({ action: "disable", code: currentTotp(secret) }),
  });
  ok(d2.ok, "غیرفعال‌سازی با کد درست → موفق", `status=${d2.status}`);
  const p3 = await loginPw(PASS);
  ok(p3.ok && !!cookieOf(p3), "بعد از خاموشی، ورود با رمز مستقیم نشست می‌دهد", `status=${p3.status}`);

  section("D8) آبشار — حذف اپلیکیشن با 2FA روشن");
  await prisma.member.update({ where: { id: member.id }, data: { twoFactorEnabled: true } });
  await waitForFreshStep();
  const t1 = await fetch(`${BASE}/api/auth/totp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie0 },
    body: JSON.stringify({ action: "disable", code: currentTotp(secret) }),
  });
  const t1data = await json(t1);
  ok(t1.ok, "حذف کد آفلاین با کد درست → موفق");
  const after = await prisma.member.findUnique({ where: { id: member.id }, select: { twoFactorEnabled: true, otpEnabled: true } });
  ok(after?.twoFactorEnabled === false && after?.otpEnabled === false, "آبشار: 2FA هم خاموش شد");
  // بازگردانی اپلیکیشن برای D9
  await prisma.member.update({
    where: { id: member.id },
    data: { otpSecret: secret, otpEnabled: true, otpEnrolledAt: new Date(), otpLastStep: 0, twoFactorEnabled: true },
  });

  section("D9) بازیابی رمز با ایمیل — بدون bypass");
  // چالش بازیابی مستقیم در DB می‌سازیم (همان فرمت سرور)
  const resetCode = String(Math.floor(Math.random() * 100_000_000)).padStart(8, "0");
  await prisma.passwordResetChallenge.create({
    data: {
      emailKey: EMAIL,
      codeHash: resetHash(resetCode),
      expiresAt: new Date(Date.now() + 15 * 60_000),
    },
  });
  const r1 = await fetch(`${BASE}/api/auth/password/reset`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.5" },
    body: JSON.stringify({ email: EMAIL, code: resetCode, newPassword: PASS2 }),
  });
  const r1data = await json(r1);
  ok(r1.ok && r1data?.ok === true && r1data?.loggedIn === false, "بازیابی موفق ولی loggedIn=false", `status=${r1.status}`);
  ok(!cookieOf(r1), "نشست صادر نشد (عامل دوم دور زده نشد)");
  // ورود با رمز جدید + کد اپلیکیشن هنوز دومرحله‌ای است
  const p4 = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.5" },
    body: JSON.stringify({ identifier: PHONE, password: PASS2 }),
  });
  const p4data = await json(p4);
  ok(p4.ok && p4data?.requires2fa === true, "ورود با رمز تازه هنوز دومرحله‌ای است", `status=${p4.status}`);
  await waitForFreshStep();
  const v9 = await verify2fa(String(p4data?.token ?? ""), { code: currentTotp(secret) });
  ok(v9.ok && !!cookieOf(v9), "کد اپلیکیشن → نشست کامل", `status=${v9.status}`);

  section("D10) رگرسیون — حساب بدون 2FA");
  const b1 = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.6" },
    body: JSON.stringify({ identifier: PHONE_B, password: "whatever" }),
  });
  ok(b1.status === 401, "حساب بدون رمز: ورود رمزی → 401 همان قبل", `status=${b1.status}`);
  // 2FA حساب اصلی را خاموش کنیم تا وضعیت تست ضایع نشود
  await prisma.member.update({ where: { id: member.id }, data: { twoFactorEnabled: false } });
  const p5 = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.6" },
    body: JSON.stringify({ identifier: PHONE, password: PASS2 }),
  });
  ok(p5.ok && !!cookieOf(p5) && !(await json(p5))?.requires2fa, "2FA خاموش → ورود رمزی مستقیم", `status=${p5.status}`);

  section("D-پایان) پاک‌سازی");
  await cleanup();
  const leftover = await prisma.member.count({ where: { OR: [{ phone: { in: [PHONE, PHONE_B] } }, { email: EMAIL }] } });
  ok(leftover === 0, "حساب‌های آزمایشی حذف شدند");
}

await main()
  .catch((e) => {
    console.error("✗ خطای اجرای تست:", e);
    failures++;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

console.log(`\n${failures === 0 ? "✅ همه‌چیز گذشت" : "❌ خطا بود"} — ${checks - failures}/${checks} بررسی موفق`);
process.exit(failures === 0 ? 0 : 1);
