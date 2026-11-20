/**
 * تست جامع تب «امنیت» — نشست‌های دستگاه‌ها + کد یکبارمصرف آفلاین (TOTP) +
 * ثبت‌نام با تأیید پیامکی اجباری.
 *
 * بخش A — ریاضیات TOTP (بدون سرور): بردارهای آزمون RFC 6238، رفتار پنجره و
 *          جلوگیری از استفادهٔ دوباره (replay)، فرمت otpauth.
 * بخش B — E2E روی سرور زندهٔ localhost:3000:
 *   B1  ورود با رمز → نشست ردیف‌دار (sid در کوکی) → فهرست دستگاه‌ها
 *   B2  دو دستگاه → ابطال دستگاه دیگر → مرگ فوری توکن ابطال‌شده
 *   B3  ابطال نشست فعلی → ۴۰۰
 *   B4  توکن قدیمی بدون sid → مهاجرت تنبل (بدون خروج اجباری) + قابل ابطال
 *   B5  تغییر رمز → قطع همهٔ دستگاه‌های دیگر + تمدید نشست فعلی
 *   B6  TOTP: قفل «اول تأیید پیامکی» → فعال‌سازی → QR/رمز → تأیید کد غلط/درست
 *   B7  ورود آفلاین با کد اپلیکیشن — حساب رمزدار و بدون رمز + رد کد مصرف‌شده
 *   B8  پیامک ورود = همان کد اپلیکیشن (totp=true) و ورود با آن
 *   B9  ثبت‌نام با موبایل: بدون کد → ۴۰۰؛ کد غلط → ۴۰۱؛ کد درست → phoneVerified
 *   B10 خروج (DELETE /api/auth/me) → ابطال ردیف نشست
 *
 * استخراج کد پیامکی در حالت توسعه: چالش‌ها فقط هش HMAC دارند؛ تست با دانستن
 * AUTH_SECRET (db/.auth-secret) هش را روی ۱ میلیون کد تطبیق می‌دهد (بدون
 * وابستگی به لاگ سرور — در هر حالتی کار می‌کند).
 *
 * اجرا: bun scripts/security_tab_test.ts   (سرور باید روی :3000 روشن باشد)
 * پاک‌سازی: حساب/داده‌های آزمایشی در پایان حذف می‌شوند.
 */
import { PrismaClient } from "@prisma/client";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  base32Decode,
  base32Encode,
  currentTotp,
  generateTotpSecret,
  isValidTotpSecret,
  otpauthUri,
  totpAt,
  verifyTotp,
  TOTP_STEP_SEC,
} from "../src/lib/totp";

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

/* ── ابزارها ── */

const SECRET =
  (process.env.AUTH_SECRET || "").trim() ||
  readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();

const verifyHash = (code: string) =>
  createHmac("sha256", SECRET).update(`alpnavardan-verify:${code}`).digest("hex");
const otpHash = (code: string) =>
  createHmac("sha256", SECRET).update(`alpnavardan-otp:${code}`).digest("hex");

/** یافتن کدی که هشش با آخرین چالش فعال مطابقت دارد — ۱ میلیون حالت. */
async function crackCode(
  kind: "verify" | "otp",
  key: string
): Promise<string | null> {
  const row =
    kind === "verify"
      ? await prisma.verifyChallenge.findFirst({
          where: { kind: kind === "verify" ? "phone" : "email", targetKey: key },
          orderBy: { createdAt: "desc" },
        })
      : await prisma.otpChallenge.findFirst({
          where: { identifierKey: key },
          orderBy: { createdAt: "desc" },
        });
  if (!row) return null;
  const hashFn = kind === "verify" ? verifyHash : otpHash;
  for (let n = 0; n < 1_000_000; n++) {
    const code = String(n).padStart(6, "0");
    if (hashFn(code) === row.codeHash) return code;
  }
  return null;
}

/** امضای توکن نشست — همان فرمت سرور (بدون sid = توکن قدیمی). */
function forgeToken(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function cookieOf(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const c of raw) {
    if (c.startsWith("cg_session=")) return c.split(";")[0];
  }
  return "";
}

const json = async (res: Response) => (await res.json().catch(() => null)) as Record<string, any> | null;

/** انتظار تا گام زمانی تازهٔ TOTP (برای کدِ مصرف‌نشده) + کمی حاشیه. */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitForFreshStep() {
  const remain = 30 - (Math.floor(Date.now() / 1000) % 30);
  await sleep(remain * 1000 + 1500);
}

/** UA موبایل واقعی (با «Mobile») — تا تحلیلگر دستگاه، موبایل/Chrome تشخیص دهد. */
const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

/* ═══ بخش A — ریاضیات TOTP ═══ */
function partA() {
  section("A) بردارهای آزمون RFC 6238 (SHA1/۶رقم/۳۰ثانیه)");
  const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));
  ok(RFC_SECRET === "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "base32 رمز RFC", RFC_SECRET);
  ok(base32Decode(RFC_SECRET).toString("ascii") === "12345678901234567890", "base32 رفت‌وبرگشت");

  const vectors: [number, string][] = [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ];
  for (const [t, expect] of vectors) {
    const got = totpAt(RFC_SECRET, Math.floor(t / TOTP_STEP_SEC));
    ok(got === expect, `TOTP(T=${t}) = ${got}`, `انتظار ${expect}`);
  }

  const s = generateTotpSecret();
  ok(isValidTotpSecret(s) && s.length === 32, "رمز تازه: ۳۲ نویسهٔ base32 معتبر", s.slice(0, 8) + "…");
  ok(currentTotp(s) === totpAt(s, Math.floor(Date.now() / 1000 / TOTP_STEP_SEC)), "کد لحظه‌ای = کد گام فعلی");

  section("A2) پنجرهٔ پذیرش و جلوگیری از مصرف دوباره");
  const now = Date.now();
  const stepNow = Math.floor(now / 1000 / TOTP_STEP_SEC);
  const codeNow = totpAt(s, stepNow);
  ok(verifyTotp(s, codeNow, { now }).ok, "کد همین گام پذیرفته می‌شود");
  const v1 = verifyTotp(s, codeNow, { now, lastStep: stepNow });
  ok(!v1.ok, "کد مصرف‌شده (replay) رد می‌شود");
  const codeOld = totpAt(s, stepNow - 3);
  ok(verifyTotp(s, codeOld, { now }).ok, "کد ۳ گام قبل (سقف پنجره) پذیرفته می‌شود");
  const codeTooOld = totpAt(s, stepNow - 4);
  ok(!verifyTotp(s, codeTooOld, { now }).ok, "کد ۴ گام قبل رد می‌شود");
  const codeNext = totpAt(s, stepNow + 1);
  ok(verifyTotp(s, codeNext, { now }).ok, "کد گام بعد (۱ جلو) پذیرفته می‌شود — اختلاف ساعت");
  const codeFar = totpAt(s, stepNow + 2);
  ok(!verifyTotp(s, codeFar, { now }).ok, "کد ۲ گام جلو رد می‌شود");
  ok(!verifyTotp(s, "12345", { now }).ok && !verifyTotp(s, "abcdef", { now }).ok, "کد غیر ۶ رقمی رد می‌شود");

  const uri = otpauthUri(s, "09120000000", "آلپ نوردان");
  ok(
    uri.startsWith("otpauth://totp/") && uri.includes("secret=" + s) && uri.includes("digits=6") && uri.includes("period=30") && uri.includes("algorithm=SHA1"),
    "نشانی otpauth استاندارد",
    uri.slice(0, 60) + "…"
  );
}

/* ═══ بخش B — E2E روی سرور زنده ═══ */

const PHONE_A = "09121112233";
const PHONE_B = "09124445566";
const PHONE_NEW = "09127778899";
const PASS = "Security-Tab-Test-1404!";
const NAME = "تست تب امنیت";

async function cleanup() {
  const phones = [PHONE_A, PHONE_B, PHONE_NEW];
  const members = await prisma.member.findMany({ where: { phone: { in: phones } } });
  for (const m of members) {
    await prisma.memberSession.deleteMany({ where: { memberId: m.id } });
    await prisma.authLog.deleteMany({ where: { username: m.phone ?? "" } });
    await prisma.notification.deleteMany({ where: { memberId: m.id } }).catch(() => undefined);
  }
  await prisma.member.deleteMany({ where: { phone: { in: phones } } });
  await prisma.verifyChallenge.deleteMany({ where: { targetKey: { in: phones } } });
  await prisma.otpChallenge.deleteMany({ where: { identifierKey: { in: phones } } });
}

async function partB() {
  section("B0) آماده‌سازی — سرور و حساب آزمایشی");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping || !ping.ok) {
    console.log("✗ بدون سرور، بخش B ادامه نمی‌یابد — ابتدا سرور را روشن کنید.");
    return;
  }

  await cleanup();
  const memberA = await prisma.member.create({
    data: {
      fullName: NAME,
      firstName: NAME,
      lastName: "",
      bio: "",
      isActive: true,
      nationalId: "",
      birthLabel: "",
      phone: PHONE_A,
      email: "",
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      role: "member",
      passwordHash: "s1$" + "0".repeat(32) + "$" + "0".repeat(128), // موقت — با ورود واقعی عوض می‌شود
      phoneVerified: false,
      otpSecret: "",
      otpEnabled: false,
      otpLastStep: 0,
    },
  });

  section("B6a) قفل امنیتی TOTP — بدون تأیید پیامکی");
  // رمز واقعی برای ورود (همان قالب scrypt سرور)
  const scryptHash = (pw: string) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { randomBytes, scryptSync } = require("node:crypto") as typeof import("node:crypto");
    const salt = randomBytes(16).toString("hex");
    return `s1$${salt}$${scryptSync(pw, salt, 64).toString("hex")}`;
  };
  const realHash = scryptHash(PASS);
  await prisma.member.update({ where: { id: memberA.id }, data: { passwordHash: realHash } });

  const login1 = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: PHONE_A, password: PASS }),
  });
  const loginData1 = await json(login1);
  const cookie1 = cookieOf(login1);
  ok(login1.ok && !!loginData1?.ok && !!cookie1, "ورود با رمز → نشست", cookie1 ? "کوکی گرفته شد" : "بدون کوکی!");
  const payload1 = JSON.parse(Buffer.from(cookie1.replace("cg_session=", "").split(".")[0], "base64url").toString());
  ok(!!payload1.sid, "توکن تازه sid دارد (ردیف‌دار)");
  const sid1 = payload1.sid as string;

  // قفل: phoneVerified=false → setup باید 403 بدهد
  const lockedSetup = await fetch(`${BASE}/api/auth/totp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ action: "setup" }),
  });
  ok(lockedSetup.status === 403, "فعال‌سازی TOTP بدون موبایل تأییدشده → 403", `status=${lockedSetup.status}`);

  // از این‌جا به بعد تأییدشده فرض می‌کنیم (تست مسیر طبیعی: ثبت‌نام پیامکی — B9)
  await prisma.member.update({ where: { id: memberA.id }, data: { phoneVerified: true } });

  section("B6b) فعال‌سازی TOTP — QR، رمز متنی، تأیید");
  const setupRes = await fetch(`${BASE}/api/auth/totp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ action: "setup" }),
  });
  const setupData = await json(setupRes);
  ok(setupRes.ok && !!setupData?.ok, "setup → رمز و otpauth", setupData?.otpauth?.slice(0, 40) ?? "");
  const secretA = String(setupData?.secret ?? "");
  ok(isValidTotpSecret(secretA), "رمز پایهٔ معتبر برگشت");
  ok(String(setupData?.otpauth ?? "").includes(secretA), "otpauth شامل همان رمز است");

  const status1 = await json(await fetch(`${BASE}/api/auth/totp`, { headers: { cookie: cookie1 } }));
  ok(status1?.pending?.secret === secretA && status1?.enabled === false, "GET وضعیت: pending و هنوز فعال نیست");

  const wrongConfirm = await fetch(`${BASE}/api/auth/totp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ action: "confirm", code: "000000" === currentTotp(secretA) ? "111111" : "000000" }),
  });
  ok(wrongConfirm.status === 401, "تأیید با کد غلط → 401");

  const goodCode = currentTotp(secretA);
  const goodConfirm = await fetch(`${BASE}/api/auth/totp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ action: "confirm", code: goodCode }),
  });
  ok(goodConfirm.ok && (await json(goodConfirm))?.ok, "تأیید با کد درست → فعال شد");

  const status2 = await json(await fetch(`${BASE}/api/auth/totp`, { headers: { cookie: cookie1 } }));
  ok(status2?.enabled === true && !status2?.pending, "GET وضعیت: enabled=true");

  section("B1/B2) نشست‌ها و دستگاه‌ها");
  const login2 = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": MOBILE_UA },
    body: JSON.stringify({ identifier: PHONE_A, password: PASS }),
  });
  const cookie2 = cookieOf(login2);
  const payload2 = JSON.parse(Buffer.from(cookie2.replace("cg_session=", "").split(".")[0], "base64url").toString());
  ok(login2.ok && !!payload2.sid && payload2.sid !== sid1, "ورود دوم → نشست دوم با sid متفاوت");

  const list1 = await json(await fetch(`${BASE}/api/auth/sessions`, { headers: { cookie: cookie1 } }));
  const rows = (list1?.sessions ?? []) as any[];
  ok(list1?.ok && rows.length === 2, "فهرست: ۲ دستگاه دیده می‌شود", `${rows.length}`);
  ok(rows.some((r) => r.current === true && r.id === sid1), "نشست فعلی با current=true مشخص است");
  const androidRow = rows.find((r) => r.id === payload2.sid);
  ok(!!androidRow && String(androidRow.device).includes("موبایل") && String(androidRow.browser) === "Chrome", "دستگاه/مرورگر دومین ورود تحلیل شد", `${androidRow?.device}/${androidRow?.browser}`);

  // ابطال دستگاه دیگر
  const revoke2 = await fetch(`${BASE}/api/auth/sessions`, {
    method: "DELETE",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ id: payload2.sid }),
  });
  ok(revoke2.ok && (await json(revoke2))?.ok, "ابطال نشست غیر فعلی → موفق");
  const me2 = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: cookie2 } });
  ok(me2.status === 401, "توکن ابطال‌شده فوراً مرده است (401)", `status=${me2.status}`);
  const me1 = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: cookie1 } });
  ok(me1.ok, "نشست فعلی هنوز زنده است");

  // ابطال نشست فعلی → 400
  const revokeSelf = await fetch(`${BASE}/api/auth/sessions`, {
    method: "DELETE",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ id: sid1 }),
  });
  ok(revokeSelf.status === 400, "ابطال نشست فعلی → 400 ممنوع", `status=${revokeSelf.status}`);

  section("B4) توکن قدیمی بدون sid — مهاجرت تنبل و ابطال‌پذیری");
  const pv1 = createHmac("sha256", SECRET).update(`pw:${realHash}`).digest("base64url").slice(0, 22);
  const legacyToken = forgeToken({ uid: memberA.id, role: "member", exp: Date.now() + 3600_000, pv: pv1 });
  const legacyCookie = `cg_session=${legacyToken}`;
  const legacyMe = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: legacyCookie, "user-agent": "OldAgent/1.0" } });
  ok(legacyMe.ok, "توکن قدیمی بدون sid هنوز کار می‌کند (بدون خروج اجباری)", `status=${legacyMe.status}`);

  const listLegacy = await json(await fetch(`${BASE}/api/auth/sessions`, { headers: { cookie: cookie1 } }));
  const legacyRow = ((listLegacy?.sessions ?? []) as any[]).find((r) => r.id.startsWith("L"));
  ok(!!legacyRow, "توکن قدیمی به‌صورت تنبل در فهرست دستگاه‌ها ظاهر شد", legacyRow?.id ?? "");

  const revokeLegacy = await fetch(`${BASE}/api/auth/sessions`, {
    method: "DELETE",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ id: legacyRow?.id ?? "L-nope" }),
  });
  ok(revokeLegacy.ok, "ابطال ردیف مهاجرت‌شده → موفق");
  const legacyMe2 = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: legacyCookie } });
  ok(legacyMe2.status === 401, "توکن قدیمیِ ابطال‌شده هم مرده است");

  section("B5) تغییر رمز — قطع دستگاه‌های دیگر، تمدید نشست فعلی");
  const login3 = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: PHONE_A, password: PASS }),
  });
  const cookie3 = cookieOf(login3);
  ok(login3.ok && !!cookie3, "ورود سوم → دستگاه سوم");
  const NEW_PASS = "Security-Tab-New-1404!";
  const pwChange = await fetch(`${BASE}/api/auth/password`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookie1 },
    body: JSON.stringify({ next: NEW_PASS }),
  });
  const pwData = await json(pwChange);
  ok(pwChange.ok && !!pwData?.ok, "تغییر رمز موفق", pwData?.message ?? "");
  const me3 = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: cookie3 } });
  ok(me3.status === 401, "دستگاه سوم با رمز قدیمی قطع شد", `status=${me3.status}`);
  const newCookie1 = cookieOf(pwChange);
  ok(!!newCookie1 && newCookie1 !== cookie1, "کوکی تمدیدشده برای نشست فعلی صادر شد");
  const me1b = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: newCookie1 || cookie1 } });
  ok(me1b.ok, "نشست فعلی با کوکی تازه زنده ماند");
  const listAfter = await json(await fetch(`${BASE}/api/auth/sessions`, { headers: { cookie: newCookie1 || cookie1 } }));
  ok(((listAfter?.sessions ?? []) as any[]).length === 1, "بعد از تغییر رمز فقط ۱ دستگاه مانده");
  // رمز را برای ادامه برگردانیم (B9 با رمز جدید)
  const PASS_NOW = NEW_PASS;

  section("B9) ثبت‌نام با موبایل — تأیید پیامکی اجباری");
  // پیش از درخواست‌های پیامکی بعدی تا سطل ضد بمبر IP خالی باشد
  const regNoCode = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: NAME, identifier: PHONE_NEW, password: PASS_NOW }),
  });
  ok(regNoCode.status === 400, "ثبت‌نام با موبایل بدون کد → 400", `status=${regNoCode.status}`);

  // IP یکتا (XFF) — کول‌داون تدریجی پیامک: هر ارسالِ تست باید از IP جدا باشد
  const regCodeReq = await fetch(`${BASE}/api/auth/register/code`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.99.1.1" },
    body: JSON.stringify({ phone: PHONE_NEW }),
  });
  ok(regCodeReq.ok && (await json(regCodeReq))?.ok, "درخواست کد ثبت‌نام → موفق (dev)", `status=${regCodeReq.status}`);
  const regCode = await crackCode("verify", PHONE_NEW);
  ok(!!regCode, "کد ثبت‌نام از چالش استخراج شد", regCode ?? "");

  const regWrong = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: NAME, identifier: PHONE_NEW, password: PASS_NOW, code: "000000" === regCode ? "111111" : "000000" }),
  });
  ok(regWrong.status === 401, "ثبت‌نام با کد غلط → 401", `status=${regWrong.status}`);

  const regOk = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: NAME, identifier: PHONE_NEW, password: PASS_NOW, code: regCode }),
  });
  const regData = await json(regOk);
  ok(regOk.ok && regData?.ok, "ثبت‌نام با کد درست → موفق");
  ok(regData?.user?.phoneVerified === true, "حساب تازه با phoneVerified=true ساخته شد");
  const regCookie = cookieOf(regOk);
  const regStatus = await json(await fetch(`${BASE}/api/auth/totp`, { headers: { cookie: regCookie } }));
  ok(regStatus?.phoneVerified === true && regStatus?.enabled === false, "کاربر تازه می‌تواند (و فقط می‌تواند) TOTP را فعال کند");

  section("B7) ورود آفلاین با کد اپلیکیشن — حساب رمزدار و بدون رمز");
  // سقف قدیمی («حساب رمزدار فقط با رمز») برداشته شد — حساب A (رمزدار + اپلیکیشن)
  // حالا مثل بقیه با کد وارد می‌شود. IP جدا (XFF) تا سهمیهٔ ضدبمبر مشترک تست‌ها مصرف نشود.
  const reqA = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.99.0.7" },
    body: JSON.stringify({ identifier: PHONE_A }),
  });
  const reqAData = await json(reqA);
  ok(reqA.ok && reqAData?.ok && reqAData?.totp === true, "حساب رمزدار: درخواست کد → مجاز (totp=true)", `status=${reqA.status}`);
  await waitForFreshStep();
  const pwLogin = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.99.0.7" },
    body: JSON.stringify({ identifier: PHONE_A, code: currentTotp(secretA) }),
  });
  const pwLoginData = await json(pwLogin);
  ok(pwLogin.ok && !!cookieOf(pwLogin), "حساب رمزدار: ورود با کد (اپلیکیشن/پیامک) → نشست", `status=${pwLogin.status}`);
  ok(pwLoginData?.user?.hasPassword === true, "پاسخ ورود حساب رمزدار: hasPassword=true");

  // عضو B بدون رمز — مسیر کد تصادفی پیامکی
  const memberB = await prisma.member.create({
    data: {
      fullName: "عضو بی‌رمز تست",
      firstName: "عضو",
      lastName: "بی‌رمز",
      bio: "",
      isActive: true,
      nationalId: "",
      birthLabel: "",
      phone: PHONE_B,
      email: "",
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      role: "member",
      passwordHash: "",
      phoneVerified: true,
      otpSecret: "",
      otpEnabled: false,
      otpLastStep: 0,
    },
  });
  // B با کد پیامکی تصادفی وارد می‌شود (قدم اول: درخواست کد)
  const reqB = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.99.1.2" },
    body: JSON.stringify({ identifier: PHONE_B }),
  });
  const reqBData = await json(reqB);
  ok(reqB.ok && !!reqBData?.ok && reqBData?.delivered === "dev-log", "درخواست کد پیامکی B (dev-log)", `delivered=${reqBData?.delivered}`);
  const codeB = await crackCode("otp", PHONE_B);
  ok(!!codeB && /^\d{6}$/.test(codeB), "کد تصادفی از هش چالش استخراج شد", codeB ?? "ناموفق");
  const loginB = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: PHONE_B, code: codeB }),
  });
  const cookieB = cookieOf(loginB);
  ok(loginB.ok && !!cookieB, "ورود B با کد پیامکی → نشست");

  // فعال‌سازی TOTP برای B
  const setupB = await json(
    await fetch(`${BASE}/api/auth/totp`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: cookieB },
      body: JSON.stringify({ action: "setup" }),
    })
  );
  const secretB = String(setupB?.secret ?? "");
  ok(isValidTotpSecret(secretB), "رمز TOTP برای B ساخته شد");
  const confirmB = await fetch(`${BASE}/api/auth/totp`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieB },
    body: JSON.stringify({ action: "confirm", code: currentTotp(secretB) }),
  });
  ok(confirmB.ok, "تأیید و فعال‌سازی TOTP برای B");

  // خروج B → نشست ابطال شود (B10)
  const logoutB = await fetch(`${BASE}/api/auth/me`, { method: "DELETE", headers: { cookie: cookieB } });
  ok(logoutB.ok, "خروج B");
  const meB = await fetch(`${BASE}/api/auth/me`, { headers: { cookie: cookieB } });
  ok(meB.status === 401, "بعد از خروج، نشست B مرده است (B10)", `status=${meB.status}`);

  // ورود آفلاین: کد تازه از اپلیکیشن — بدون هیچ درخواست پیامک.
  // (کد تأیید فعال‌سازی گامِ خودش را مصرف کرده؛ گام تازه لازم است — همان
  // رفتار استاندارد TOTP: هر کد یک‌بار)
  await waitForFreshStep();
  const offlineCode = currentTotp(secretB);
  const offlineLogin = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: PHONE_B, code: offlineCode }),
  });
  const offlineCookie = cookieOf(offlineLogin);
  ok(offlineLogin.ok && !!offlineCookie, "ورود آفلاین با کد اپلیکیشن (بدون پیامک قبلی)", `status=${offlineLogin.status}`);

  // همان کد دوباره → replay رد
  const replay = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: PHONE_B, code: offlineCode }),
  });
  ok(replay.status === 401, "استفادهٔ دوباره از همان کد رد می‌شود", `status=${replay.status}`);

  section("B8) پیامک ورود = همان کد اپلیکیشن");
  const smsReq = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.99.1.3" },
    body: JSON.stringify({ identifier: PHONE_B }),
  });
  const smsData = await json(smsReq);
  ok(smsReq.ok && smsData?.totp === true, "پاسخ درخواست پیامک: totp=true (همان الگوریتم)", `totp=${smsData?.totp}`);
  ok(smsData?.delivered === "dev-log", "تحویل در حالت توسعه", `delivered=${smsData?.delivered}`);
  // کد پیامک‌شده همان کد لحظه‌ای اپلیکیشن است — با گام تازه وارد می‌شویم
  await waitForFreshStep();
  const appCode = currentTotp(secretB);
  const smsLogin = await fetch(`${BASE}/api/auth/otp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: PHONE_B, code: appCode }),
  });
  ok(smsLogin.ok, "ورود با کدی که پیامک شده (= کد اپلیکیشن)", `status=${smsLogin.status}`);

  section("B-پایان) پاک‌سازی");
  await cleanup();
  const leftover = await prisma.member.count({ where: { phone: { in: [PHONE_A, PHONE_B, PHONE_NEW] } } });
  ok(leftover === 0, "حساب‌های آزمایشی حذف شدند");
}

/* ═══ اجرا ═══ */
partA();
await partB()
  .catch((e) => {
    console.error("✗ خطای اجرای E2E:", e);
    failures++;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

console.log(`\n${failures === 0 ? "✅ همه‌چیز گذشت" : "❌ خطا بود"} — ${checks - failures}/${checks} بررسی موفق`);
process.exit(failures === 0 ? 0 : 1);
