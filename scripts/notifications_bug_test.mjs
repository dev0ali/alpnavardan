#!/usr/bin/env bun
// تست end-to-end رفع باگ صندوق اعلان‌ها:
//  A) پاک‌سازی اعلان‌های یتیم برنامه‌های حذف‌شده
//  B) حذف دستی اعلان (تکی و همه) — فقط برای کاربر فعلی
//  C) صفحه‌بندی ۶تایی: اعلان هفتم → صفحهٔ ۲؛ جدیدترین‌ها صفحهٔ ۱
//  D) حفاظت: حذف یک کاربر، اعلان پخش‌شده را برای کاربر دیگر نمی‌برد
//  E) ریشهٔ باگ: حذف برنامه از پنل، اعلان‌هایش را هم پاک می‌کند
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

/* ─── سازندهٔ توکن نشست ─── */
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
const member = await db.member.findFirst({ where: { role: "member", isActive: true } });
if (!member) throw new Error("عضو عادی فعال پیدا نشد");

/* ═══ A) اعلان یتیم نمانده ═══ */
console.log("\n── A) پاک‌سازی اعلان‌های یتیم ──");
const programSlugs = new Set((await db.program.findMany({ select: { slug: true } })).map((p) => p.slug));
const linkedNotifs = await db.notification.findMany({ where: { link: { startsWith: "/programs/" } } });
const orphans = linkedNotifs.filter((n) => !programSlugs.has(n.link.slice("/programs/".length).split(/[?#]/)[0]));
check("A0: هیچ اعلان یتیمی به برنامهٔ حذف‌شده لینک نمی‌دهد", orphans.length === 0, `${orphans.length} یتیم`);

/* ═══ B) حذف دستی — تکی و همه ═══ */
console.log("\n── B) حذف دستی اعلان‌ها ──");
// دو اعلان شخصی آزمایشی برای admin بساز
const t1 = await db.notification.create({ data: { audience: "user", memberId: admin.id, kind: "system", title: "تست حذف ۱", link: "" } });
const t2 = await db.notification.create({ data: { audience: "user", memberId: admin.id, kind: "system", title: "تست حذف ۲", link: "" } });

// بدون احراز هویت → 401
const noAuth = await fetch(`${BASE}/api/notifications`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: [t1.id] }) });
check("B0: حذف بدون ورود رد می‌شود (401)", noAuth.status === 401, `status=${noAuth.status}`);

// بدنهٔ خالی → 400
const badBody = await fetch(`${BASE}/api/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({}) });
check("B1: بدنهٔ بدون ids/all رد می‌شود (400)", badBody.status === 400, `status=${badBody.status}`);

// حذف تکی
const delOne = await fetch(`${BASE}/api/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({ ids: [t1.id] }) });
const delOneJson = await delOne.json();
check("B2: حذف تکی موفق", delOne.status === 200 && delOneJson.ok === true && delOneJson.hidden === 1, `hidden=${delOneJson.hidden}`);

// اعلان حذفشده از فهرست admin غایب است ولی هنوز در دیتابیس هست (برای بقیه نمی‌ماند چون personal بود)
const listAdmin = await (await fetch(`${BASE}/api/notifications?limit=100`, { headers: H(admin) })).json();
check("B3: اعلان حذف‌شده از فهرست غایب است", !listAdmin.items.some((n) => n.id === t1.id));
const dbRow = await db.notification.findUnique({ where: { id: t1.id } });
check("B4: رکورد personal حذف‌شده همچنان در دیتابیس (hidden فقط برای خودش)", !!dbRow);

// حذف همه
const delAll = await fetch(`${BASE}/api/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({ all: true }) });
const delAllJson = await delAll.json();
check("B5: حذف همه موفق", delAll.status === 200 && delAllJson.ok === true && delAllJson.hidden >= 1, `hidden=${delAllJson.hidden}`);
const listAdmin2 = await (await fetch(`${BASE}/api/notifications?limit=100`, { headers: H(admin) })).json();
check("B6: صندوق admin خالی شد", listAdmin2.items.length === 0 && listAdmin2.total === 0, `total=${listAdmin2.total}`);

/* ═══ C) صفحه‌بندی ۶تایی ═══ */
console.log("\n── C) صفحه‌بندی ۶تایی ──");
// ۷ اعلان broadcast بساز (مجموع برای admin: 7) — با فاصلهٔ زمانی واقعی
const created = [];
for (let i = 1; i <= 7; i++) {
  created.push(await db.notification.create({
    data: { audience: "admins", kind: "system", title: `صفحه‌بندی ${i}`, link: "", createdAt: new Date(Date.now() - (7 - i) * 60_000) },
  }));
}
const p1 = await (await fetch(`${BASE}/api/notifications?limit=6&offset=0`, { headers: H(admin) })).json();
check("C0: صفحهٔ ۱ دقیقاً ۶ اعلان دارد", p1.items.length === 6, `items=${p1.items.length}`);
check("C1: total = ۷ است", p1.total === 7, `total=${p1.total}`);
const p2 = await (await fetch(`${BASE}/api/notifications?limit=6&offset=6`, { headers: H(admin) })).json();
check("C2: اعلان ۷ (قدیمی‌ترین) به صفحهٔ ۲ رفت", p2.items.length === 1, `items=${p2.items.length}`);
// جدیدترین‌ها صفحهٔ ۱ — ترتیب نزولی
const newest = created[created.length - 1]; // آخرین ساخته‌شده = جدیدترین
check("C3: جدیدترین اعلان اولِ صفحهٔ ۱ است", p1.items[0]?.id === newest.id, `first=${p1.items[0]?.title}`);
check("C4: صفحهٔ ۲ قدیمی‌ترین را دارد", p2.items[0]?.id === created[0].id, `last=${p2.items[0]?.title}`);

/* ═══ D) حفاظت broadcast برای دیگران ═══ */
console.log("\n── D) حذف یک نفر، broadcast دیگران را نمی‌برد ──");
// member اعلان admins را نمی‌بیند؛ یک اعلان all بساز
const bc = await db.notification.create({ data: { audience: "all", kind: "system", title: "پخش آزمایشی", link: "" } });
// admin آن را حذف می‌کند
await fetch(`${BASE}/api/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({ ids: [bc.id] }) });
const listAdmin3 = await (await fetch(`${BASE}/api/notifications?limit=100`, { headers: H(admin) })).json();
check("D0: admin دیگر broadcast را نمی‌بیند", !listAdmin3.items.some((n) => n.id === bc.id));
const listMember = await (await fetch(`${BASE}/api/notifications?limit=100`, { headers: H(member) })).json();
check("D1: member هنوز broadcast را می‌بیند (حذف فقط شخصی بود)", listMember.items.some((n) => n.id === bc.id));
// member هم حذف کند — رکورد باید بماند (هیچ‌کس دیگر مخاطب مستقیم نیست ولی پاک‌سازی فیزیکی نمی‌کنیم)
await fetch(`${BASE}/api/notifications`, { method: "DELETE", headers: H(member), body: JSON.stringify({ ids: [bc.id] }) });
const stillThere = await db.notification.findUnique({ where: { id: bc.id } });
check("D2: رکورد broadcast پس از حذفِ هر دو نفر همچنان موجود است", !!stillThere);

/* ═══ E) حذف برنامه → اعلان‌هایش پاک می‌شوند ═══ */
console.log("\n── E) ریشهٔ باگ: حذف برنامه ═══");
// برنامهٔ آزمایشی بساز (مستقیم در دیتابیس)
const testSlug = `notif-e2e-${Date.now().toString(36)}`;
await db.program.create({
  data: {
    slug: testSlug, title: "برنامهٔ آزمایش اعلان", peakName: "قلهٔ آزمایشی", category: "a", province: "تهران",
    difficulty: "a", status: "در حال ثبت‌نام", durationDays: 1, nights: 0, maxAlt: 1000,
    priceMember: 0, priceGuest: 0, startDateLabel: "", endDateLabel: "", startISO: "",
    regDeadlineLabel: "", capacity: 5, booked: 0, rating: 0, reviewsCount: 0,
    image: "", summary: "", description: "", itinerary: "[]", meals: "[]", gear: "[]",
    faq: "[]", includes: "[]", excludes: "[]", guide: "{}", published: false,
  },
});
const pn1 = await db.notification.create({ data: { audience: "admins", kind: "program", title: "ثبت‌نام آزمایشی", link: `/programs/${testSlug}` } });
const pn2 = await db.notification.create({ data: { audience: "all", kind: "program", title: "برنامهٔ آزمایشی", link: `/programs/${testSlug}` } });
await db.notificationRead.create({ data: { notificationId: pn1.id, memberId: admin.id } });

// حذف برنامه از پنل ادمین (API واقعی — id به‌صورت query param)
const prog = await db.program.findUnique({ where: { slug: testSlug } });
const del = await fetch(`${BASE}/api/admin/programs?id=${prog.id}`, {
  method: "DELETE",
  headers: H(admin),
});
check("E0: حذف برنامه از پنل موفق", del.status === 200, `status=${del.status}`);
const gone1 = await db.notification.findUnique({ where: { id: pn1.id } });
const gone2 = await db.notification.findUnique({ where: { id: pn2.id } });
check("E1: اعلان لینک‌شده به برنامه حذف شد (admins)", !gone1);
check("E2: اعلان لینک‌شده به برنامه حذف شد (all)", !gone2);
const readGone = await db.notificationRead.findFirst({ where: { notificationId: pn1.id } });
check("E3: سطر خوانده‌شدنِ اعلانِ حذف‌شده هم پاک شد", !readGone);
const progGone = await db.program.findUnique({ where: { slug: testSlug } });
check("E4: خود برنامه هم حذف شده", !progGone);

/* ═══ پاک‌سازی دادهٔ آزمایشی ═══ */
console.log("\n── پاک‌سازی ──");
const testIds = [t1.id, t2.id, bc.id, ...created.map((c) => c.id)];
const beforeCounts = {
  notif: await db.notification.count(),
  reads: await db.notificationRead.count(),
};
await db.notification.deleteMany({ where: { id: { in: testIds } } });
await db.notificationRead.deleteMany({ where: { notificationId: { in: testIds } } });
// سطرهای hidden آزمایشی admin/member را برگردان (برای state تمیز)
await db.notificationRead.deleteMany({ where: { memberId: { in: [admin.id, member.id] } } });
const afterNotif = await db.notification.count();
console.log(`  دادهٔ آزمایشی حذف شد (${testIds.length} اعلان) — قبل: ${beforeCounts.notif}، بعد: ${afterNotif}`);

console.log(`\n${failures === 0 ? "✅ همهٔ تست‌ها پاس شدند" : `❌ ${failures} تست شکست خورد`}`);
await db.$disconnect();
process.exit(failures === 0 ? 0 : 1);
