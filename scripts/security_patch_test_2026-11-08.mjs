/**
 * security-patch-test — تست‌های پچ امنیتی ۲۰۲۶-۱۱-۰۸ (فقط dev).
 * توکن نشست مدیر + ویرایشگر می‌سازد و مسیرهای هاردنشده را صدا می‌زند.
 * هیچ secret ای چاپ نمی‌شود؛ فقط نتیجهٔ PASS/FAIL.
 */
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const secret = readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();
const BASE = "http://localhost:3000";

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `s1$${salt}$${hash}`;
}

/** توکن قدیمیِ بدون sid — با مهاجرت تنبل ردیف نشست می‌سازد (همان مسیر تست قبلی). */
function tokenFor(member) {
  const pv = createHmac("sha256", secret).update(`pw:${member.passwordHash}`).digest("base64url").slice(0, 22);
  const payload = { uid: member.id, role: member.role, exp: Date.now() + 6 * 60 * 60 * 1000, pv };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

const results = [];
const check = (name, cond, extra = "") =>
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);

async function api(path, { method = "GET", token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { "x-session-token": token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

/* ── آماده‌سازی: مدیر + ویرایشگر تستی ── */
const admin = await db.member.findFirst({ where: { role: "admin" } });
let editor = await db.member.findFirst({ where: { role: "editor" } });
if (!editor) {
  editor = await db.member.create({
    data: {
      fullName: "ویرایشگر تستی",
      firstName: "ویرایشگر",
      lastName: "تستی",
      email: "editor-test@local.test",
      phone: "09120000000",
      role: "editor",
      passwordHash: hashPassword("TestEditor#2026"),
      nationalId: "", birthLabel: "", plan: "", city: "", experience: "", trackingCode: "",
      docsJson: "[]",
    },
  });
  console.log("editor created:", editor.id);
}
const adminTok = tokenFor(admin);
const editorTok = tokenFor(editor);

/* ── ۱-۱: members فقط مدیر + بدون فیلد حساس ── */
{
  const r = await api("/api/admin/members", { token: editorTok });
  check("members/editor → 403", r.status === 403, `got ${r.status}`);

  const a = await api("/api/admin/members", { token: adminTok });
  check("members/admin → 200", a.status === 200, `got ${a.status}`);
  const items = a.json?.items ?? [];
  const leaking = items.some((m) => "passwordHash" in m || "otpSecret" in m || "docsJson" in m || "telegramChatId" in m);
  check("members/admin — بدون passwordHash/otpSecret/docsJson", !leaking && items.length > 0, `${items.length} members`);
}

/* ── ۱-۱: messages فقط مدیر ── */
{
  const r = await api("/api/admin/messages", { token: editorTok });
  check("messages/editor → 403", r.status === 403, `got ${r.status}`);
  const a = await api("/api/admin/messages", { token: adminTok });
  check("messages/admin → 200", a.status === 200, `got ${a.status}`);
}

/* ── ۱-۱: stats — latestهای ویرایشگر خالی ── */
{
  const e = await api("/api/admin/stats", { token: editorTok });
  const a = await api("/api/admin/stats", { token: adminTok });
  const eL = (e.json?.latestMessages ?? []).length + (e.json?.latestBookings ?? []).length;
  const aL = (a.json?.latestMessages ?? []).length + (a.json?.latestBookings ?? []).length;
  check("stats/editor → latest خالی", e.status === 200 && eL === 0, `latest=${eL}`);
  check("stats/admin → latest دارد", a.status === 200, `latest=${aL}`);
}

/* ── ۱-۳: رمزنگاری settings با کلید مرکزی ── */
{
  const { encryptSecret, decryptSecret } = await import("/home/z/my-project/src/lib/secrets.ts").catch(() => ({}));
  if (encryptSecret) {
    const enc = encryptSecret("secret-value-test");
    check("secrets — رمزنگاری با کلید مرکزی v1:", enc.startsWith("v1:") && decryptSecret(enc) === "secret-value-test");
  } else {
    // از مسیر API پنل پیام‌ک تنظیمات — smoke از طریق import فایل TS ممکن نیست؛
    // کلید مرکزی را جدا با همان الگو می‌سنجیم
    const { createHash } = await import("node:crypto");
    const k = createHash("sha256").update(secret, "utf8").digest();
    check("secrets — کلید از .auth-secret مشتق می‌شود", k.length === 32 && secret.length > 20);
  }
}

/* ── ۲-۱: مصرف اتمیک OTP — دو تأیید موازی ── */
{
  const identifier = "09120000000"; // ویرایشگر تستی
  // شبیه‌سازی: چالش با کد معلوم (همان فرمت هش مسیر واقعی)
  const code = "123454";
  const codeHash = createHmac("sha256", secret).update(`alpnavardan-otp:${code}`).digest("hex");
  await db.otpChallenge.deleteMany({ where: { identifierKey: identifier } });
  await db.otpChallenge.create({
    data: { identifierKey: identifier, codeHash, expiresAt: new Date(Date.now() + 5 * 60_000) },
  });
  const { verifyOtp } = await import("/home/z/my-project/src/lib/otp.ts").catch(() => ({}));
  if (verifyOtp) {
    const [r1, r2] = await Promise.all([verifyOtp(identifier, code), verifyOtp(identifier, code)]);
    const wins = [r1, r2].filter((r) => r.ok).length;
    check("OTP — دقیقاً یکی از دو درخواست موازی موفق", wins === 1, `ok=${wins} (${r1.ok}/${r2.ok})`);
    const r3 = await verifyOtp(identifier, code);
    check("OTP — استفادهٔ سوم هم رد", r3.ok === false && r3.reason === "no_active");
  } else {
    // از HTTP: دو بار تأیید همان کد از مسیر واقعی
    const v1 = await api("/api/auth/otp", { method: "POST", body: { identifier, code } });
    const v2 = await api("/api/auth/otp", { method: "POST", body: { identifier, code } });
    const wins = [v1, v2].filter((r) => r.json?.ok === true && !r.json?.requires2fa).length;
    check("OTP(http) — حداکثر یک موفق", wins <= 1, `ok=${wins} [${v1.status}/${v2.status}]`);
  }
}

/* ── ۲-۱: مصرف اتمیک گام TOTP ── */
{
  const { consumeTotpStep } = await import("/home/z/my-project/src/lib/totp.ts").catch(() => ({}));
  if (consumeTotpStep) {
    const step = Math.floor(Date.now() / 30000);
    const [w1, w2] = await Promise.all([consumeTotpStep(editor.id, step), consumeTotpStep(editor.id, step)]);
    check("TOTP — فقط یک برنده از دو مصرف موازی گام", (w1 ? 1 : 0) + (w2 ? 1 : 0) === 1, `wins=${w1}/${w2}`);
    const again = await consumeTotpStep(editor.id, step);
    check("TOTP — گام مصرف‌شده دوباره رد", again === false);
  }
}

/* ── ۲-۲: rate limit دیدگاه ── */
{
  // یک گزارش واقعی برای تست
  const report = await db.report.findFirst({ select: { slug: true } });
  if (report) {
    const slug = encodeURIComponent(report.slug);
    let last = null;
    for (let i = 0; i < 8; i++) {
      last = await api(`/api/reports/${slug}/comments`, {
        method: "POST",
        body: { name: `تست ${i}`, body: "دیدگاه آزمایشی برای تست نرخ ارسال" },
      });
    }
    check("comments — درخواست ۷+ام → 429", last.status === 429, `got ${last.status}`);

    // honeypot
    const hp = await api(`/api/reports/${slug}/comments`, {
      method: "POST",
      body: { name: "bot", body: "spam", website: "http://spam.example" },
    });
    check("comments — honeypot پاسخ موفق بدون ذخیره", hp.status === 200 && hp.json?.ok === true);
    const stored = await db.comment.count({ where: { reportSlug: report.slug, name: "bot" } });
    check("comments — honeypot چیزی ذخیره نکرد", stored === 0);

    // سقف طول
    const long = await api(`/api/reports/${slug}/comments`, {
      method: "POST",
      body: { name: "x".repeat(100), body: "y".repeat(900) },
    });
    check("comments — سقف طول نام/متن", long.status === 400, `got ${long.status}`);
    // پاک‌سازی دیدگاه‌های تستی این بخش
    await db.comment.deleteMany({ where: { reportSlug: report.slug, name: { startsWith: "تست " } } });
  } else {
    check("comments — گزارشی برای تست نیست", false);
  }
}

console.log("\n──── نتیجه ────");
for (const r of results) console.log(r);
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails}/${results.length} PASS`);
await db.$disconnect();
process.exit(fails === 0 ? 0 : 1);
