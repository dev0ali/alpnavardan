/**
 * تست سناریوی «پیامک شکست‌خورده در ورود با کد» — پشتیبانی کد آفلاین.
 *
 * خواستهٔ صاحب سایت: وقتی سرویس پیامک فعال است ولی API ارسال کار نمی‌کند
 * (مثلاً کلید تنظیم نشده)، کاربرِ دارای اپلیکیشن احراز هویت باید به صفحهٔ
 * واردکردن کد برود و با کد آفلاین (TOTP) وارد شود؛ کاربر بدون اپلیکیشن
 * نباید صفحهٔ کد بگیرد (کد تصادفی‌اش هیچ‌وقت نرسیده است) و ثبت‌نام هم
 * بدون پیامک واقعی ممنوع می‌ماند (تأیید مالکیت شماره اجباری).
 *
 * شبیه‌سازی خرابی: sms.enabled=1 بدون کلید API → sendSms خطای
 * «کلید API یا حساب پنل پیامک تنظیم نشده است» → delivered="failed".
 * کش پیکربندی پیامک سرور ۳۰ ثانیه است؛ قبل از هر فاز TTL صبر می‌شود و
 * در پایان وضعیت قبلی دقیقاً برمی‌گردد.
 *
 * اجرا: bun scripts/sms_fail_fallback_test.ts   (سرور باید روی :3000 روشن باشد)
 */
import { PrismaClient } from "@prisma/client";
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

const PHONE_T = "09123334410"; // دارای اپلیکیشن (TOTP)
const PHONE_N = "09123334411"; // بدون اپلیکیشن
const PHONE_NEW = "09123334412"; // ثبت‌نام تازه
const NAME = "تست پیامک ناموفق";
const CACHE_WAIT_MS = 31_000; // TTL کش پیکربندی پیامک + حاشیه

async function getSetting(key: string) {
  return (await prisma.setting.findUnique({ where: { key } }))?.value ?? null;
}
async function setSetting(key: string, value: string) {
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

async function cleanup() {
  const phones = [PHONE_T, PHONE_N, PHONE_NEW];
  const members = await prisma.member.findMany({ where: { phone: { in: phones } } });
  for (const m of members) {
    await prisma.memberSession.deleteMany({ where: { memberId: m.id } });
    await prisma.authLog.deleteMany({ where: { username: m.phone ?? "" } });
  }
  await prisma.member.deleteMany({ where: { phone: { in: phones } } });
  await prisma.verifyChallenge.deleteMany({ where: { targetKey: { in: phones } } });
  await prisma.otpChallenge.deleteMany({ where: { identifierKey: { in: phones } } });
  // شماره‌های ساختگی آزمایشی‌اند — هر ردیف پیامک برایشان نویز تست است
  await prisma.messageLog.deleteMany({ where: { destination: { in: phones } } });
}

async function main() {
  section("C0) پیش‌شرط‌ها");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping?.ok) return;

  const secretT = generateTotpSecret();
  await cleanup();
  await prisma.member.create({
    data: {
      fullName: NAME, firstName: NAME, lastName: "", bio: "", isActive: true,
      nationalId: "", birthLabel: "", phone: PHONE_T, email: "", plan: "", city: "",
      experience: "", trackingCode: "", role: "member", passwordHash: "",
      phoneVerified: true, otpSecret: secretT, otpEnabled: true, otpLastStep: 0,
    },
  });
  await prisma.member.create({
    data: {
      fullName: NAME, firstName: NAME, lastName: "", bio: "", isActive: true,
      nationalId: "", birthLabel: "", phone: PHONE_N, email: "", plan: "", city: "",
      experience: "", trackingCode: "", role: "member", passwordHash: "",
      phoneVerified: true, otpSecret: "", otpEnabled: false, otpLastStep: 0,
    },
  });

  const origEnabled = await getSetting("sms.enabled");
  console.log(`   وضعیت فعلی sms.enabled: ${origEnabled ?? "(بدون ردیف)"}`);

  section("C1) شبیه‌سازی خرابی — پیامک فعال، بدون API");
  await setSetting("sms.enabled", "1");
  console.log(`   ${CACHE_WAIT_MS / 1000} ثانیه صبر برای انقضای کش پیامک…`);
  await sleep(CACHE_WAIT_MS);

  // A) کاربر اپلیکیشن: درخواست کد → ok + smsFailed (صفحهٔ کد باز می‌ماند)
  const reqA = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.88.1.1" },
    body: JSON.stringify({ identifier: PHONE_T }),
  });
  const dataA = await json(reqA);
  ok(reqA.ok && dataA?.ok === true && dataA?.smsFailed === true && dataA?.totp === true,
    "کاربر اپلیکیشن: درخواست کد با پیامک خراب → ok + smsFailed",
    `status=${reqA.status} delivered=${dataA?.delivered}`);
  ok(dataA?.delivered === "failed", "تحویل: failed (کلید API تنظیم نیست)", `delivered=${dataA?.delivered}`);

  // B) ورود با کد آفلاین — بدون هیچ پیامکی
  const login = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.88.1.2" },
    body: JSON.stringify({ identifier: PHONE_T, code: currentTotp(secretT) }),
  });
  const loginData = await json(login);
  ok(login.ok && !!cookieOf(login), "ورود با کد آفلاین (بدون پیامک) → نشست", `status=${login.status}`);
  ok(loginData?.user?.phone === PHONE_T, "نشست متعلق به همان کاربر است");

  // C) کاربر بدون اپلیکیشن: صفحهٔ کد نمی‌آید (کدش هیچ‌وقت نرسیده)
  const reqC = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.88.1.3" },
    body: JSON.stringify({ identifier: PHONE_N }),
  });
  ok(reqC.status === 503, "کاربر بدون اپلیکیشن: درخواست کد → 503 (خطا، نه صفحهٔ کد)", `status=${reqC.status}`);

  // D) ثبت‌نام: بدون پیامک واقعی ممنوع می‌ماند (خواستهٔ صاحب سایت)
  const reqD = await fetch(`${BASE}/api/auth/register/code`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.88.1.4" },
    body: JSON.stringify({ phone: PHONE_NEW }),
  });
  const dataD = await json(reqD);
  ok(reqD.status === 503 && dataD?.ok !== true, "ثبت‌نام: کد پیامکی ناموفق → 503 (بدون fallback)",
    `status=${reqD.status} error=${String(dataD?.error ?? "").slice(0, 40)}`);
  const regTry = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.88.1.4" },
    body: JSON.stringify({ name: NAME, identifier: PHONE_NEW, password: "Sms-Fail-Test-1404!" }),
  });
  ok(regTry.status === 400, "ثبت‌نام بدون کد → 400 (تأیید پیامکی اجباری)", `status=${regTry.status}`);

  section("C2) بازگردانی وضعیت پیامک");
  if (origEnabled === null) await prisma.setting.deleteMany({ where: { key: "sms.enabled" } });
  else await setSetting("sms.enabled", origEnabled);
  console.log(`   ${CACHE_WAIT_MS / 1000} ثانیه صبر برای انقضای کش پیامک…`);
  await sleep(CACHE_WAIT_MS);

  // E) حالت عادی توسعه: dev-log و بدون smsFailed (رفتار قبلی سالم است)
  const reqE = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.88.1.5" },
    body: JSON.stringify({ identifier: PHONE_T }),
  });
  const dataE = await json(reqE);
  ok(reqE.ok && dataE?.ok === true && dataE?.delivered === "dev-log" && !dataE?.smsFailed,
    "بازگردانی: مسیر عادی dev-log سالم است", `delivered=${dataE?.delivered}`);

  section("C3) پاک‌سازی");
  await cleanup();
  const leftover = await prisma.member.count({ where: { phone: { in: [PHONE_T, PHONE_N, PHONE_NEW] } } });
  ok(leftover === 0, "حساب‌های آزمایشی حذف شدند");
  const enabledNow = await getSetting("sms.enabled");
  ok(enabledNow === origEnabled, "تنظیم sms.enabled به حالت قبل برگشت", `${origEnabled ?? "(null)"} → ${enabledNow ?? "(null)"}`);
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
