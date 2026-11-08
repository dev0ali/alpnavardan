#!/usr/bin/env node
// تست end-to-end رفع آسیب‌پذیری‌های امنیتی:
//  A) حریم خصوصی مدارک (فضای خصوصی + روت احراز هویت‌شده + مالکیت)
//  B) هویت امتیازها فقط از نشست سرور
//  C) هم‌زمانی ثبت‌نام (تراکنش اتمیک + قفل خوش‌بینانهٔ ظرفیت)
//  D) تبدیل SVG به PNG (بدون ذخیرهٔ SVG خام)
import { createHmac } from "node:crypto";
import { readFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

/* ─── سازندهٔ توکن نشست برای هر عضو ─── */
const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};
const tokenFor = (m) => {
  const pv = createHmac("sha256", SECRET).update(`pw:${m.passwordHash}`).digest("base64url").slice(0, 22);
  return sign({ uid: m.id, role: m.role, exp: Date.now() + 10 * 60_000, pv });
};
const H = (m) => ({ "content-type": "application/json", cookie: `cg_session=${tokenFor(m)}` });

const admin = await db.member.findFirst({ where: { role: "admin", isActive: true } });
if (!admin) throw new Error("ادمین فعال پیدا نشد");

/* ═══ A) حریم خصوصی مدارک ═══ */
console.log("\n── A) مدارک کاربران ──");

// عضوی که مدرک مهاجرت‌شده دارد
const owner = await db.member.findFirst({
  where: { docsJson: { contains: "/api/auth/docs/" }, isActive: true },
});
const docUrl = (() => {
  if (!owner) return null;
  const docs = JSON.parse(owner.docsJson || "[]");
  const all = [];
  for (const d of docs) for (const f of [d.userFile, d.adminFile]) if (f?.url) all.push(f.url);
  // برای بررسی magic bytes فایل PDF ترجیح دارد؛ وگرنه اولین فایل
  return all.find((u) => u.endsWith(".pdf")) ?? all[0] ?? null;
})();
check("A0: عضو صاحب مدرک و URL جدید پیدا شد", !!owner && !!docUrl, docUrl ?? "—");
const docName = docUrl ? decodeURIComponent(docUrl.split("/").pop()) : "";

// ۱) مسیر عمومی قدیمی باید مرده باشد
const oldPublic = await fetch(`${BASE}/uploads/docs/${encodeURIComponent(docName)}`);
check("A1: فایل از مسیر عمومی قدیمی قابل دریافت نیست (404)", oldPublic.status === 404, `status=${oldPublic.status}`);

// ۲) بدون نشست → 401
const anon = await fetch(`${BASE}${docUrl}`);
check("A2: دریافت مدرک بدون ورود رد می‌شود (401)", anon.status === 401, `status=${anon.status}`);

// ۳) نشست ادمین → 200 + هدرهای خصوصی
const adminGet = await fetch(`${BASE}${docUrl}`, { headers: { cookie: `cg_session=${tokenFor(admin)}` } });
check("A3: نقش پنل (ادمین) مدرک را می‌گیرد (200)", adminGet.status === 200, `status=${adminGet.status}`);
check(
  "A3b: Content-Type و Cache-Control خصوصی",
  (adminGet.headers.get("content-type") ?? "").startsWith(docUrl.endsWith(".pdf") ? "application/pdf" : "image/") &&
    (adminGet.headers.get("cache-control") ?? "").includes("private"),
  `${adminGet.headers.get("content-type")} / ${adminGet.headers.get("cache-control")}`
);
const adminBytes = Buffer.from(await adminGet.arrayBuffer());
check(
  "A3c: محتوای فایل واقعی است (magic bytes)",
  docUrl.endsWith(".pdf")
    ? adminBytes.subarray(0, 5).toString("latin1") === "%PDF-"
    : adminBytes.length > 100
);

// ۴) مالک واقعی → 200
const ownerGet = await fetch(`${BASE}${docUrl}`, { headers: H(owner) });
check("A4: مالکِ مدرک فایل خودش را می‌گیرد (200)", ownerGet.status === 200, `status=${ownerGet.status}`);

// ۵) عضو دیگر → 404 (بدون افشای وجود فایل)
const stranger = await db.member.findFirst({
  where: { id: { not: owner.id }, role: "member", isActive: true },
});
if (stranger) {
  const strangerGet = await fetch(`${BASE}${docUrl}`, { headers: H(stranger) });
  check("A5: عضوِ دیگر به مدرک نامربوط دسترسی ندارد (404)", strangerGet.status === 404, `status=${strangerGet.status}`);
  // فهرست مدارک خودش هم سالم برگردد
  const list = await fetch(`${BASE}/api/auth/docs`, { headers: H(stranger) });
  check("A5b: فهرست مدارک خود عضو سالم است", list.ok);
}

// ۶) پیمایش مسیر → 400
const evil = await fetch(`${BASE}/api/auth/docs/..%2F..%2Fcustom.db`, {
  headers: { cookie: `cg_session=${tokenFor(admin)}` },
});
check("A6: تلاش path traversal رد می‌شود (400)", evil.status === 400, `status=${evil.status}`);
const evil2 = await fetch(`${BASE}/api/auth/docs/${encodeURIComponent("a/b/c.pdf")}`, {
  headers: { cookie: `cg_session=${tokenFor(admin)}` },
});
check("A6b: نام فایل دارای اسلش رد می‌شود", evil2.status === 400 || evil2.status === 404, `status=${evil2.status}`);

/* ═══ B) هویت امتیازها ═══ */
console.log("\n── B) امتیازها ──");
const prog = await db.program.findFirst({ select: { slug: true } });

// ۱) بدون نشست → 401
const r1 = await fetch(`${BASE}/api/ratings`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ kind: "program", slug: prog.slug, user: "هر کسی", value: 5 }),
});
check("B1: ثبت امتیاز بدون ورود رد می‌شود (401)", r1.status === 401, `status=${r1.status}`);

// ۲) با نشست + user جعلی → باید زیر شناسهٔ واقعی ذخیره شود
const victim = await db.member.findFirst({ where: { role: "member", isActive: true } });
const beforeCount = await db.rating.count({ where: { kind: "program", slug: prog.slug } });
const r2 = await fetch(`${BASE}/api/ratings`, {
  method: "POST",
  headers: H(victim),
  body: JSON.stringify({ kind: "program", slug: prog.slug, user: "نام جعلی قربانی", value: 4 }),
});
const r2body = await r2.json().catch(() => ({}));
check("B2: ثبت امتیاز با نشست موفق است", r2.ok && r2body.ok, `status=${r2.status}`);
const stored = await db.rating.findFirst({ where: { kind: "program", slug: prog.slug, userName: victim.id } });
check("B3: امتیاز زیر شناسهٔ واقعی عضو ذخیره شد (نه نام ارسالی مرورگر)", !!stored && stored.value === 4, stored?.userName?.slice(0, 10) ?? "—");
check("B4: رکورد جعلی با «نام جعلی» ساخته نشد", !(await db.rating.findFirst({ where: { kind: "program", slug: prog.slug, userName: "نام جعلی قربانی" } })));

// ۳) به‌روزرسانی به‌جای رکورد جدید
await fetch(`${BASE}/api/ratings`, {
  method: "POST",
  headers: H(victim),
  body: JSON.stringify({ kind: "program", slug: prog.slug, value: 2 }),
});
const afterCount = await db.rating.count({ where: { kind: "program", slug: prog.slug } });
check("B5: امتیاز دوم همان رکورد را به‌روز کرد (بدون مضاعف)", afterCount === beforeCount + 1, `${beforeCount}→${afterCount}`);

// ۴) GET با نشست myRating درست برمی‌گرداند
const g = await fetch(`${BASE}/api/ratings?kind=program&slug=${encodeURIComponent(prog.slug)}`, { headers: H(victim) });
const gbody = await g.json();
check("B6: myRating از نشست خوانده می‌شود", g.ok && gbody.myRating === 2, `myRating=${gbody.myRating}`);

// پاک‌سازی
await db.rating.deleteMany({ where: { kind: "program", slug: prog.slug, userName: victim.id } });
const agg = await db.rating.aggregate({ where: { kind: "program", slug: prog.slug }, _avg: { value: true }, _count: { _all: true } });
await db.program.update({
  where: { slug: prog.slug },
  data: { rating: agg._avg.value ? Math.round(agg._avg.value * 10) / 10 : 0, reviewsCount: agg._count._all },
});

/* ═══ C) هم‌زمانی ثبت‌نام ═══ */
console.log("\n── C) ثبت‌نام هم‌زمان ──");
const CAP = 3;
const tslug = `sec-test-${Date.now().toString(36)}`;
await db.program.create({
  data: {
    slug: tslug,
    title: "برنامه آزمایش هم‌زمانی",
    peakName: "آزمایش",
    category: "یک‌روزه",
    province: "تهران",
    difficulty: "ساده",
    status: "در حال ثبت‌نام",
    durationDays: 1,
    nights: 0,
    maxAlt: 2000,
    priceMember: 0,
    priceGuest: 0,
    startDateLabel: "آزمایش",
    endDateLabel: "آزمایش",
    startISO: new Date(Date.now() + 30 * 864e5).toISOString(),
    endISO: new Date(Date.now() + 30 * 864e5).toISOString(),
    regDeadlineLabel: "آزمایش",
    capacity: CAP,
    booked: 0,
    rating: 0,
    reviewsCount: 0,
    image: "",
    summary: "تست",
    description: "تست",
    itinerary: "[]",
    meals: "[]",
    gear: "[]",
    faq: "[]",
    includes: "[]",
    excludes: "[]",
    guide: "",
    published: true,
  },
});

const members = await db.member.findMany({ where: { isActive: true }, take: 8, orderBy: { id: "asc" } });
const runners = members.filter((m) => m.id !== admin.id).slice(0, 6);
check("C0: شرکت‌کنندگان تست کافی‌اند", runners.length >= CAP + 2, `${runners.length} نفر`);

const book = (m) =>
  fetch(`${BASE}/api/booking`, {
    method: "POST",
    headers: H(m),
    body: JSON.stringify({
      programSlug: tslug,
      firstName: "تست",
      lastName: `همزمانی ${m.id.slice(0, 4)}`,
      phone: "09120000000",
      email: "test@example.com",
      note: "sec-test",
    }),
  }).then(async (r) => ({ status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) }));

const t0 = Date.now();
const results = await Promise.all(runners.map(book));
const dt = Date.now() - t0;
const okCount = results.filter((r) => r.ok).length;
const failCount = results.filter((r) => !r.ok).length;

const finalProgram = await db.program.findUnique({ where: { slug: tslug } });
check(`C1: دقیقاً ${CAP} ثبت‌نام موفق (از ${runners.length} درخواست هم‌زمان در ${dt}ms)`, okCount === CAP, `ok=${okCount}, fail=${failCount}`);
check("C2: بقیه با خطای ظرفیت رد شدند (409)", failCount === runners.length - CAP && results.filter((r) => !r.ok).every((r) => r.status === 409));
check(`C3: booked دقیقاً برابر ظرفیت (${CAP})`, finalProgram.booked === CAP, `booked=${finalProgram.booked}`);
check("C4: وضعیت خودکار «تکمیل ظرفیت» شد", finalProgram.status === "تکمیل ظرفیت", finalProgram.status);
const bookings = await db.booking.findMany({ where: { programSlug: tslug } });
check("C5: تعداد رکوردهای ثبت‌نام با موفق‌ها یکی است", bookings.length === CAP, `${bookings.length}`);

// پاک‌سازی
await db.booking.deleteMany({ where: { programSlug: tslug } });
await db.notification.deleteMany({ where: { link: `/programs/${tslug}` } }).catch(() => {});
await db.program.delete({ where: { slug: tslug } });

/* ═══ D) تبدیل SVG ═══ */
console.log("\n── D) آپلود SVG ──");
const evilSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><script>alert('xss')</script><rect width="120" height="60" fill="#2f6b3a"/><text x="10" y="35" fill="#fff">TEST</text></svg>`;
const form = new FormData();
form.append("file", new File([evilSvg], "evil-test.svg", { type: "image/svg+xml" }));
form.append("title", "sec-test-svg");
const up = await fetch(`${BASE}/api/admin/media`, {
  method: "POST",
  headers: { cookie: `cg_session=${tokenFor(admin)}` },
  body: form,
});
const upBody = await up.json().catch(() => ({}));
check("D1: آپلود SVG پذیرفته شد (با تبدیل)", up.ok && upBody.ok, `status=${up.status}`);
const item = upBody.items?.[0];
check("D2: فایل ذخیره‌شده PNG است (نه SVG)", !!item && item.url.endsWith(".png"), item?.url ?? "—");
if (item) {
  const onDisk = readFileSync(path.join("public", item.url));
  check("D3: محتوای دیسک PNG واقعی است (magic bytes)", onDisk.subarray(0, 4).toString("latin1") === "\x89PNG");
  // پاک‌سازی
  const del = await fetch(`${BASE}/api/admin/media?id=${item.id}`, {
    method: "DELETE",
    headers: { cookie: `cg_session=${tokenFor(admin)}` },
  });
  check("D4: پاک‌سازی رکورد آزمایشی", del.ok && !existsSync(path.join("public", item.url)));
}

console.log(`\n${failures === 0 ? "✅ همهٔ تست‌ها پاس شدند" : `❌ ${failures} تست شکست خورد`}`);
await db.$disconnect();
process.exit(failures === 0 ? 0 : 1);
