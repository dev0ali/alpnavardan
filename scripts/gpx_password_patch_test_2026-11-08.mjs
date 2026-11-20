/**
 * gpx-password-docs-patch-test — تست سرتاسری پچ ۲۰۲۶-۱۱-۰۸ (بخش دوم، فقط dev):
 *  ۱) آپلود GPX با نام فارسی → نام فینگلیش روی دیسک + fileUrl/originalName
 *  ۲) fileExists در فهرست GET ادمین (بعد از تعمیر، همه true)
 *  ۳) دانلود فایل بازتولیدشدهٔ ۲۰۲۶-۰۶ → ۲۰۰ (قبلاً ۴۰۴ بود)
 *  ۴) تغییر نام فایل در PUT (تب اطلاعات مسیر)
 *  ۵) ویرایش کاربر بدون رمز → بدون خطای رمز؛ رمز کوتاه/ناهمسان → خطا؛ جفت درست → موفق
 *  ۶) تایید مدرک کاربر از طریق PUT docs (مسیر بخش مدارک ارسالی)
 * هیچ secret ای چاپ نمی‌شود؛ فقط PASS/FAIL. دادهٔ تست در پایان پاک می‌شود.
 */
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { readFileSync, existsSync, unlinkSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const secret = readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();
const BASE = "http://localhost:3000";
const ROOT = "/home/z/my-project";

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `s1$${salt}$${hash}`;
}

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

async function api(path, { method = "GET", token, body, form } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { "x-session-token": token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(form ? { body: form } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

const admin = await db.member.findFirst({ where: { role: "admin" } });
const adminTok = tokenFor(admin);

/* ── ۱) آپلود GPX با نام فارسی ── */
let gpxId = null, gpxFileUrl = null, gpxDisk = null;
{
  // یک GPX کوچک معتبر با ۳ نقطه
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">` +
    `<trk><name>زرین کوه</name><trkseg>` +
    `<trkpt lat="35.9500" lon="52.1000"><ele>2100</ele></trkpt>` +
    `<trkpt lat="35.9550" lon="52.1050"><ele>2500</ele></trkpt>` +
    `<trkpt lat="35.9600" lon="52.1100"><ele>2900</ele></trkpt>` +
    `</trkseg></trk></gpx>`;
  const fd = new FormData();
  fd.append("file", new File([xml], "زرین کوه ۲.gpx", { type: "application/gpx+xml" }));
  fd.append("name", "تست — زرین کوه");
  fd.append("peakName", "زرین کوه");
  const r = await api("/api/admin/tracks", { method: "POST", token: adminTok, form: fd });
  const item = r.json?.item;
  check("آپلود GPX نام فارسی موفق", r.status === 200 && !!item?.id, `status=${r.status}`);
  check("نام ذخیره‌شده فینگلیش است", item?.originalName === "zrin-kvh-2.gpx", item?.originalName);
  gpxId = item?.id ?? null;
  gpxFileUrl = item?.fileUrl ?? null;
  gpxDisk = gpxFileUrl ? `${ROOT}/public${decodeURIComponent(gpxFileUrl)}` : null;
  check("فایل روی دیسک با نام فینگلیش", !!gpxDisk && existsSync(gpxDisk), gpxDisk);
  check("fileUrl فینگلیش", gpxFileUrl === "/uploads/tracks/2026-11/zrin-kvh-2.gpx", gpxFileUrl);
}

/* ── ۲) fileExists در فهرست ادمین ── */
{
  const r = await api("/api/admin/tracks", { token: adminTok });
  const items = r.json?.items ?? [];
  check("فهرست مسیرها آمده", r.status === 200 && items.length > 0, `count=${items.length}`);
  const allHaveFlag = items.every((t) => typeof t.fileExists === "boolean");
  check("همهٔ ردیف‌ها fileExists دارند", allHaveFlag);
  const testRow = items.find((t) => t.id === gpxId);
  check("ردیف تازه fileExists=true", testRow?.fileExists === true);
  const regenRow = items.find((t) => (t.fileUrl ?? "").includes("2026-10/zarinkooh-jaban"));
  check("مسیر بازتولیدشدهٔ ۲۰۲۶-۱۰ fileExists=true", regenRow?.fileExists === true, regenRow?.fileUrl);
}

/* ── ۳) دانلود فایل بازتولیدشده ── */
{
  const res = await fetch(BASE + "/uploads/tracks/2026-10/zarinkooh-jaban.gpx");
  check("دانلود zarinkooh-jaban (قبلاً ۴۰۴)", res.status === 200, `status=${res.status}`);
  const res2 = await fetch(BASE + (gpxFileUrl ?? "/uploads/tracks/x"));
  check("دانلود فایل تازه", res2.status === 200, `status=${res2.status}`);
}

/* ── ۴) تغییر نام فایل در PUT ── */
{
  const r = await api(`/api/admin/tracks?id=${encodeURIComponent(gpxId)}`, {
    method: "PUT",
    token: adminTok,
    body: { fileName: "zarrin-kuh-test" },
  });
  const item = r.json?.item;
  // پسوند -2، -3… در تداخل نام مجاز است — الگوی اصلی را چک می‌کنیم
  check("تغییر نام فایل موفق", r.status === 200 && /zarrin-kuh-test(-\d+)?\.gpx$/.test(item?.fileUrl ?? ""), item?.fileUrl);
  check("فایل قدیمی حذف و جدید ساخته شد", existsSync(`${ROOT}/public${decodeURIComponent(item?.fileUrl ?? "x")}`) && !existsSync(gpxDisk));
  gpxFileUrl = item?.fileUrl;
  gpxDisk = `${ROOT}/public${decodeURIComponent(gpxFileUrl)}`;
}

/* ── ۵) رمز عبور در ویرایش کاربر ── */
let testUserId = null;
{
  // کاربر تست بساز
  const mk = await db.member.create({
    data: {
      fullName: "تست رمز کاربر",
      firstName: "تست",
      lastName: "رمز",
      email: `pwtest-${Date.now()}@example.com`,
      phone: `0912000${String(Date.now()).slice(-4)}`,
      role: "member",
      passwordHash: hashPassword("initial-pass-123"),
      nationalId: "",
      birthLabel: "",
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      docsJson: JSON.stringify([
        { id: "doc-t1", name: "کارت ملی", kind: "receive", global: true, userFile: { name: "کارت ملی", url: "/api/auth/docs/fake.pdf", ext: "pdf", dateLabel: "۸ نوامبر ۲۰۲۶" }, userStatus: "pending", adminFile: null },
      ]),
    },
  });
  testUserId = mk.id;

  // ۵-۱) ویرایش بدون رمز → بدون خطا
  const r1 = await api("/api/admin/users", {
    method: "PUT",
    token: adminTok,
    body: { id: testUserId, teamRole: "تستی" },
  });
  check("ویرایش بدون رمز → بدون خطا", r1.status === 200 && r1.json?.ok === true, `status=${r1.status} err=${r1.json?.error ?? "-"}`);

  // ۵-۲) رمز کوتاه → خطا
  const r2 = await api("/api/admin/users", {
    method: "PUT",
    token: adminTok,
    body: { id: testUserId, password: "abc", confirmPassword: "abc" },
  });
  check("رمز کوتاه → خطا", r2.status === 400 && /رمز/.test(r2.json?.error ?? ""), r2.json?.error);

  // ۵-۳) جفت ناهمسان → خطا
  const r3 = await api("/api/admin/users", {
    method: "PUT",
    token: adminTok,
    body: { id: testUserId, password: "valid-pass-123", confirmPassword: "other-pass-99" },
  });
  check("تکرار ناهمسان → خطا", r3.status === 400 && /تکرار/.test(r3.json?.error ?? ""), r3.json?.error);

  // ۵-۴) جفت درست → موفق
  const r4 = await api("/api/admin/users", {
    method: "PUT",
    token: adminTok,
    body: { id: testUserId, password: "valid-pass-123", confirmPassword: "valid-pass-123" },
  });
  check("جفت رمز درست → موفق", r4.status === 200 && r4.json?.ok === true, `status=${r4.status}`);

  // ۵-۵) رمز خالی ارسال شود (کلاینت قدیمی) → نادیده گرفته می‌شود
  const r5 = await api("/api/admin/users", {
    method: "PUT",
    token: adminTok,
    body: { id: testUserId, password: "", confirmPassword: "" },
  });
  check("رمز خالی ارسالی → نادیده (بدون خطا)", r5.status === 200 && r5.json?.ok === true, `status=${r5.status} err=${r5.json?.error ?? "-"}`);
}

/* ── ۶) تایید مدرک از مسیر بخش مدارک (PUT docs) ── */
{
  const r = await api("/api/admin/users", {
    method: "PUT",
    token: adminTok,
    body: {
      id: testUserId,
      docs: [
        { id: "doc-t1", name: "کارت ملی", kind: "receive", global: true, userFile: { name: "کارت ملی", url: "/api/auth/docs/fake.pdf", ext: "pdf", dateLabel: "۸ نوامبر ۲۰۲۶" }, userStatus: "approved", adminFile: null },
      ],
    },
  });
  check("تایید مدرک با PUT docs", r.status === 200 && r.json?.ok === true, `status=${r.status}`);
  const after = await db.member.findUnique({ where: { id: testUserId }, select: { docsJson: true } });
  const docs = JSON.parse(after.docsJson);
  check("وضعیت مدرک approved شد", docs[0]?.userStatus === "approved", docs[0]?.userStatus);
}

/* ── پاک‌سازی ── */
{
  if (gpxId) {
    const r = await api(`/api/admin/tracks?id=${encodeURIComponent(gpxId)}`, { method: "DELETE", token: adminTok });
    check("پاک‌سازی مسیر تست", r.status === 200);
    if (gpxDisk && existsSync(gpxDisk)) unlinkSync(gpxDisk);
  }
  if (testUserId) {
    await db.member.delete({ where: { id: testUserId } }).catch(() => null);
  }
}

await db.$disconnect();

console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${fails === 0 ? "✅ همهٔ تست‌ها PASS" : `❌ ${fails} FAIL`} — ${results.length} تست`);
process.exit(fails === 0 ? 0 : 1);
