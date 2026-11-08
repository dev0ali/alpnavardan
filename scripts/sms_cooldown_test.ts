/**
 * تست جامع «کول‌داون تدریجی ارسال پیامک» (سیاست ۲۰۲۶-۱۱-۰۸).
 *
 * U1  منطق خالص: بعد از ارسال ۱/۲/۳/۴+ → انتظار ۱/۳/۵/۳۰ دقیقه؛
 *     ۳۰ دقیقه سکوت → شمارنده از نو (ارسال بعدی دوباره «اول» است)
 * U2  استقلال کلیدها: IP و نشست جدا، شمارش جدا
 * E1  ارسال اول (IP تازه) → مجاز (dev-log) + کوکی نشست ست می‌شود
 * E2  ارسال دوم همان IP + همان کوکی → 429 با زمان باقی‌مانده (۱ دقیقه)
 * E3  همان IP بدون کوکی (نشست تازه) → همچنان 429 — بعد IP هم شمرده می‌شود
 * E4  IP دیگر + همان کوکی → همچنان 429 — بعد نشست هم شمرده می‌شود
 * E5  مسیر ثبت‌نام از IP تازه → مجاز (شمارندهٔ مشترک بین مسیرها، کلید مستقل)
 * E6  همان مسیر همان IP بلافاصله → 429 — شمارنده بین ورود/ثبت‌نام مشترک است
 *
 * اجرا: bun scripts/sms_cooldown_test.ts   (سرور باید روی :3000 روشن باشد)
 * پاک‌سازی: حساب/داده‌های آزمایشی در پایان حذف می‌شوند.
 */
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import {
  __resetSmsCooldownForTests,
  smsCooldownKeys,
  smsCooldownRecord,
  smsCooldownStatus,
  type SmsDevice,
} from "../src/lib/sms-cooldown";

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
const cookieHeaderOf = (res: Response, name: string) =>
  (res.headers.getSetCookie?.() ?? []).find((c) => c.startsWith(`${name}=`)) ?? "";

const PHONE = "09125556621";
const PHONE_REG = "09125556622";
const NAME = "تست کول‌داون پیامک";

/** IPهای هر اجرا تصادفی‌اند — کول‌داون درون‌حافظه‌ای سرور بین اجراها می‌ماند. */
const RUN = Math.floor(Math.random() * 200) + 1;
const IP_A = `10.66.${RUN}.1`;
const IP_B = `10.66.${RUN}.9`;
const IP_REG = `10.66.${RUN + 100}.1`;

const devOf = (key: string | null): SmsDevice => ({ key, newCookie: null });

async function cleanup() {
  const members = await prisma.member.findMany({ where: { phone: { in: [PHONE, PHONE_REG] } } });
  for (const m of members) {
    await prisma.memberSession.deleteMany({ where: { memberId: m.id } });
    await prisma.authLog.deleteMany({ where: { username: { in: [m.phone ?? "", m.email ?? ""] } } });
  }
  // شمارهٔ ثبت‌نامِ بدون‌حساب هم authLog می‌سازد (register-code) — مستقیم پاک شود
  await prisma.authLog.deleteMany({ where: { username: { in: [PHONE, PHONE_REG] } } });
  await prisma.member.deleteMany({ where: { phone: { in: [PHONE, PHONE_REG] } } });
  await prisma.otpChallenge.deleteMany({ where: { identifierKey: { in: [PHONE, PHONE_REG] } } });
  await prisma.verifyChallenge.deleteMany({ where: { targetKey: { in: [PHONE, PHONE_REG] } } });
  await prisma.messageLog.deleteMany({ where: { destination: { in: [PHONE, PHONE_REG] } } });
}

/* ── بخش U — منطق خالص ماژول (بدون سرور) ── */
function unitTests() {
  section("U1) پلکان انتظار ۱/۳/۵/۳۰ دقیقه + بازنشانی با ۳۰ دقیقه سکوت");
  __resetSmsCooldownForTests();
  const T = 1_000_000_000_000;
  const ip = "10.66.9.1";
  const dev = devOf("a".repeat(32));
  const keys = smsCooldownKeys(ip, dev);

  const waitAfter = (at: number, label: string, expectSec: number) => {
    const st = smsCooldownStatus(keys, at);
    ok(st.blocked && st.retryAfterSec === expectSec, `${label} → انتظار ${expectSec} ثانیه`, `got=${st.retryAfterSec}`);
  };

  // ارسال اول → ۱ دقیقه
  smsCooldownRecord(ip, dev, T);
  waitAfter(T + 1_000, "بعد از ارسال ۱", 59);
  ok(!smsCooldownStatus(keys, T + 60_000).blocked, "پایان انتظارِ ارسال ۱ → آزاد");

  // ارسال دوم → ۳ دقیقه
  smsCooldownRecord(ip, dev, T + 60_000);
  waitAfter(T + 60_000 + 1_000, "بعد از ارسال ۲", 179);
  ok(!smsCooldownStatus(keys, T + 240_000).blocked, "پایان انتظارِ ارسال ۲ → آزاد");

  // ارسال سوم → ۵ دقیقه
  smsCooldownRecord(ip, dev, T + 240_000);
  waitAfter(T + 240_000 + 1_000, "بعد از ارسال ۳", 299);
  ok(!smsCooldownStatus(keys, T + 540_000).blocked, "پایان انتظارِ ارسال ۳ → آزاد");

  // ارسال چهارم → ۳۰ دقیقه
  smsCooldownRecord(ip, dev, T + 540_000);
  waitAfter(T + 540_000 + 1_000, "بعد از ارسال ۴", 1799);
  ok(!smsCooldownStatus(keys, T + 540_000 + 1_800_000).blocked, "پایان انتظارِ ارسال ۴ → آزاد");

  // ۳۰ دقیقه سکوت → شمارنده از نو: ارسال بعدی «اول» است (۱ دقیقه نه ۳۰)
  smsCooldownRecord(ip, dev, T + 540_000 + 1_800_000);
  waitAfter(T + 540_000 + 1_800_000 + 1_000, "بعد از سکوت ۳۰ دقیقه + ارسال تازه", 59);

  section("U2) استقلال کلیدها — IP و نشست جدا، شمارش جدا");
  __resetSmsCooldownForTests();
  const ipB = "10.66.9.2";
  const devB = devOf("b".repeat(32));
  const keysDevOnlyA = smsCooldownKeys("10.66.9.3", dev); // همان نشست، IP دیگر
  smsCooldownRecord(ipB, devB, T);
  ok(!smsCooldownStatus(keysDevOnlyA, T + 1_000).blocked, "IP/نشست دیگر محدود نمی‌شود");
  ok(smsCooldownStatus(smsCooldownKeys(ipB, devB), T + 1_000).blocked, "همان IP+نشست محدود است");
}

/* ── بخش E — سرور واقعی (HTTP) ── */
async function httpTests() {
  section("E0) پیش‌شرط‌ها");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping?.ok) return;

  await cleanup();
  await prisma.member.create({
    data: {
      fullName: NAME, firstName: NAME, lastName: "", bio: "", isActive: true,
      nationalId: "", birthLabel: "", phone: PHONE, email: "", plan: "", city: "",
      experience: "", trackingCode: "", role: "member",
      passwordHash: `s1$${randomBytes(16).toString("hex")}$${randomBytes(64).toString("hex")}`,
      phoneVerified: true, emailVerified: false, otpSecret: "", otpEnabled: false, otpLastStep: 0,
    },
  });

  section("E1) ارسال اول از IP تازه → مجاز + کوکی نشست");
  const s1 = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP_A },
    body: JSON.stringify({ identifier: PHONE }),
  });
  const d1 = await json(s1);
  ok(s1.ok && d1?.ok === true && d1?.delivered === "dev-log", "ارسال اول → ok (dev-log)", `status=${s1.status} delivered=${d1?.delivered}`);
  const devCookie = cookieHeaderOf(s1, "alenord_smsdev");
  ok(devCookie.startsWith("alenord_smsdev="), "کوکی نشست (alenord_smsdev) در پاسخ ست شد", devCookie.slice(0, 40));
  const cookie = devCookie.split(";")[0];

  section("E2) ارسال دوم همان IP + همان کوکی → 429");
  const s2 = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP_A, cookie },
    body: JSON.stringify({ identifier: PHONE }),
  });
  const d2 = await json(s2);
  ok(s2.status === 429 && d2?.ok === false && d2?.cooldown === true, "ارسال دوم → 429 (cooldown)", `status=${s2.status}`);
  ok(typeof d2?.retryAfterSec === "number" && d2.retryAfterSec > 40 && d2.retryAfterSec <= 60,
    "زمان باقی‌مانده ≈ ۱ دقیقه", `retryAfterSec=${d2?.retryAfterSec}`);
  ok(typeof d2?.error === "string" && d2.error.includes("محدود"), "پیام خطای فارسی با زمان", String(d2?.error ?? "").slice(0, 50));

  section("E3) همان IP بدون کوکی (نشست تازه) → همچنان 429 (بُعد IP)");
  const s3 = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP_A },
    body: JSON.stringify({ identifier: PHONE }),
  });
  ok(s3.status === 429, "همان IP با نشست تازه → 429", `status=${s3.status}`);

  section("E4) IP دیگر + همان کوکی → همچنان 429 (بُعد نشست)");
  const s4 = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP_B, cookie },
    body: JSON.stringify({ identifier: PHONE }),
  });
  ok(s4.status === 429, "IP تازه با همان کوکی → 429", `status=${s4.status}`);

  section("E5) مسیر ثبت‌نام از IP تازه → مجاز");
  const s5 = await fetch(`${BASE}/api/auth/register/code`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP_REG },
    body: JSON.stringify({ phone: PHONE_REG }),
  });
  const d5 = await json(s5);
  ok(s5.ok && d5?.ok === true, "کد ثبت‌نام از IP تازه → ok", `status=${s5.status}`);

  section("E6) همان مسیر همان IP بلافاصله → 429 (شمارندهٔ مشترک مسیرها)");
  const s6 = await fetch(`${BASE}/api/auth/register/code`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP_REG },
    body: JSON.stringify({ phone: PHONE_REG }),
  });
  ok(s6.status === 429, "درخواست بعدی همان IP → 429", `status=${s6.status}`);

  section("E-پایان) پاک‌سازی");
  await cleanup();
  const leftover = await prisma.member.count({ where: { phone: { in: [PHONE, PHONE_REG] } } });
  ok(leftover === 0, "حساب‌های آزمایشی حذف شدند");
}

async function main() {
  unitTests();
  await httpTests();
  console.log(`\n${failures === 0 ? "✅ همهٔ بررسی‌ها موفق" : `❌ ${failures} بررسی ناموفق`} (${checks} بررسی)\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
