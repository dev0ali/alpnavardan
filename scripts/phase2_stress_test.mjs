#!/usr/bin/env node
// تست فشار و هم‌زمانی فاز ۲ — سناریوهای بخش ششم پرامپت:
//  S1) ظرفیت ۳ / ۵ درخواست هم‌زمان → دقیقاً ۳ موفق + ۲×409
//  S2) ظرفیت ۲۰ / ۵۰ درخواست هم‌زمان → حداکثر ۲۰ موفق
//  S3) یک کاربر / یک Idempotency-Key / ۵ درخواست هم‌زمان → فقط یک ثبت‌نام
//  S4) ثبت‌نام هم‌زمان با لغو → booked == مجموع ثبت‌نام‌های فعال
//  S5) ثبت‌نام هم‌زمان با تغییر ظرفیت مدیر → بدون overbook/منفی
//  +) ثبت‌نام تکراری بدون کلید → 409؛ لغوی دوباره → یک‌بار آزادسازی؛
//     لغو → ثبت‌نام مجدد مجاز؛ کاهش ظرفیت زیر booked → رد
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();
const MARK = `p2s-${Date.now().toString(36)}`; // نشان دادهٔ آزمایشی برای پاک‌سازی

const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const tokenFor = (m) => {
  const pv = createHmac("sha256", SECRET).update(`pw:${m.passwordHash}`).digest("base64url").slice(0, 22);
  const body = b64u(JSON.stringify({ uid: m.id, role: m.role, exp: Date.now() + 15 * 60_000, pv }));
  return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
};

let fails = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fails++;
};

/* ── ساخت اعضای آزمایشی (حذف در پایان) ── */
async function makeMembers(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(
      await db.member.create({
        data: {
          fullName: `تست فشار ${i}`,
          firstName: "تست",
          lastName: `فشار ${i}`,
          nationalId: `${MARK}-${i}`,
          birthLabel: "",
          phone: `0912000${String(10000 + i).slice(-5)}`,
          email: `${MARK}-${i}@test.local`,
          plan: "",
          city: "",
          experience: "",
          trackingCode: `${MARK}-${i}`,
          passwordHash: "stress-test-hash",
          role: "member",
          isActive: true,
        },
      })
    );
  }
  return out;
}

async function makeProgram(cap, booked = 0) {
  const slug = `${MARK}-p${Math.random().toString(36).slice(2, 6)}`;
  await db.program.create({
    data: {
      slug,
      title: "برنامه آزمایش فشار فاز ۲",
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
      regDeadlineLabel: "",
      capacity: cap,
      booked,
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
  return slug;
}

const book = (m, slug, extra = {}) =>
  fetch(`${BASE}/api/booking`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `cg_session=${tokenFor(m)}`,
      ...(extra.key ? { "Idempotency-Key": extra.key } : {}),
    },
    body: JSON.stringify({
      programSlug: slug,
      firstName: "تست",
      lastName: `فشار ${m.id.slice(0, 4)}`,
      phone: "09120000000",
      email: "test@example.com",
      note: MARK,
      ...extra.body,
    }),
  }).then(async (r) => ({ status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) }));

const cancel = (m, code) =>
  fetch(`${BASE}/api/booking/cancel`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `cg_session=${tokenFor(m)}` },
    body: JSON.stringify({ trackingCode: code }),
  }).then(async (r) => ({ status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) }));

const admin = await db.member.findFirst({ where: { role: "admin", isActive: true } });
const H = { "content-type": "application/json", cookie: `cg_session=${tokenFor(admin)}` };

/* ═══ S1) ظرفیت ۳ / ۵ هم‌زمان ═══ */
console.log(`\n── S1) ظرفیت ۳ / ۵ درخواست هم‌زمان ──`);
{
  const members = await makeMembers(5);
  const slug = await makeProgram(3);
  const t0 = Date.now();
  const rs = await Promise.all(members.map((m) => book(m, slug)));
  const dt = Date.now() - t0;
  const okCount = rs.filter((r) => r.ok).length;
  const conflict = rs.filter((r) => r.status === 409);
  const prog = await db.program.findUnique({ where: { slug } });
  check(`S1.1 دقیقاً ۳ موفق (در ${dt}ms)`, okCount === 3, `ok=${okCount}`);
  check("S1.2 بقیه 409 ظرفیت", conflict.length === 2 && conflict.every((r) => /ظرفیت/.test(r.body?.error ?? "")));
  check("S1.3 booked == 3", prog.booked === 3, `booked=${prog.booked}`);
  check("S1.4 وضعیت خودکار «تکمیل ظرفیت»", prog.status === "تکمیل ظرفیت", prog.status);
  check("S1.5 هر ۳ رکورد با opId و activeKey", (await db.booking.count({ where: { programSlug: slug, opId: { not: null }, activeKey: { not: null } } })) === 3);
  check("S1.6 سه عملیات confirmed", (await db.bookingOp.count({ where: { programSlug: slug, status: "confirmed" } })) === 3);
}

/* ═══ S2) ظرفیت ۲۰ / ۵۰ هم‌زمان ═══ */
console.log(`\n── S2) ظرفیت ۲۰ / ۵۰ درخواست هم‌زمان ──`);
{
  const members = await makeMembers(50);
  const slug = await makeProgram(20);
  const t0 = Date.now();
  const rs = await Promise.all(members.map((m) => book(m, slug)));
  const dt = Date.now() - t0;
  const okCount = rs.filter((r) => r.ok).length;
  const prog = await db.program.findUnique({ where: { slug } });
  const bookingsCount = await db.booking.count({ where: { programSlug: slug, status: { not: "لغوشده" } } });
  check(`S2.1 حداکثر ۲۰ موفق (در ${dt}ms)`, okCount === 20, `ok=${okCount}`);
  check("S2.2 هیچ overbook", prog.booked <= 20, `booked=${prog.booked}`);
  check("S2.3 booked == تعداد ثبت‌نام فعال", prog.booked === bookingsCount, `booked=${prog.booked} vs ${bookingsCount}`);
  check("S2.4 بقیه همه 409", rs.filter((r) => !r.ok).every((r) => r.status === 409), `409=${rs.filter((r) => r.status === 409).length}`);
}

/* ═══ S3) Idempotency — یک کلید / ۵ هم‌زمان ═══ */
console.log(`\n── S3) یک کاربر / یک کلید / ۵ درخواست هم‌زمان ──`);
{
  const [m] = await makeMembers(1);
  const slug = await makeProgram(10);
  const key = `idem-${MARK}`;
  const rs = await Promise.all(Array.from({ length: 5 }, () => book(m, slug, { key })));
  const oks = rs.filter((r) => r.ok);
  const bookingsCount = await db.booking.count({ where: { programSlug: slug, memberId: m.id } });
  const prog = await db.program.findUnique({ where: { slug } });
  check("S3.1 فقط یک ثبت‌نام", bookingsCount === 1, `bookings=${bookingsCount}`);
  check("S3.2 دست‌کم یک موفق", oks.length >= 1, `ok=${oks.length}`);
  check("S3.3 همهٔ موفق‌ها یک کد پیگیری", new Set(oks.map((r) => r.body.trackingCode)).size <= 1);
  check("S3.4 بقیه inflight-409 یا replay", rs.filter((r) => !r.ok).every((r) => r.status === 409), `non-ok=${rs.filter((r) => !r.ok).map((r) => r.status).join(",")}`);
  check("S3.5 booked فقط ۱", prog.booked === 1, `booked=${prog.booked}`);
  check("S3.6 فقط یک عملیات با این کلید", (await db.bookingOp.count({ where: { idempotencyKey: key } })) === 1);

  // تکرار «متوالی» با همان کلید → replay همان نتیجه
  const again = await book(m, slug, { key });
  check("S3.7 تکرار متوالی با همان کلید → replay همان کد", again.ok && again.body.idempotentReplay === true && again.body.trackingCode === oks[0].body.trackingCode);

  // کلید همان اما «بار متفاوت» → 422
  const diff = await book(m, slug, { key, body: { companions: [{ firstName: "همراه", lastName: "تستی" }] } });
  check("S3.8 کلید تکراری با بار متفاوت → 422", diff.status === 422, `status=${diff.status}`);

  // لغو → ثبت‌نام مجدد با همان کلید مجاز
  const cnl = await cancel(m, oks[0].body.trackingCode);
  check("S3.9 لغو موفق", cnl.ok, JSON.stringify(cnl.body).slice(0, 80));
  const rebook = await book(m, slug, { key });
  check("S3.10 پس از لغو، همان کلید → ثبت‌نام مجدد موفق", rebook.ok && !rebook.body.idempotentReplay, `status=${rebook.status}`);
  const finalCount = await db.booking.count({ where: { programSlug: slug, memberId: m.id, status: { not: "لغوشده" } } });
  check("S3.11 در نهایت یک ثبت‌نام فعال", finalCount === 1, `active=${finalCount}`);
}

/* ═══ S4) ثبت‌نام هم‌زمان با لغو ═══ */
console.log(`\n── S4) ثبت‌نام هم‌زمان با لغو ──`);
{
  const members = await makeMembers(10);
  const slug = await makeProgram(6);
  // ۶ نفر می‌گیرند
  const first = await Promise.all(members.slice(0, 6).map((m) => book(m, slug)));
  check("S4.1 شش ثبت‌نام اولیه", first.every((r) => r.ok), `ok=${first.filter((r) => r.ok).length}`);
  // حالا ۳ لغو «هم‌زمان» با ۴ ثبت‌نام جدید (ظرفیت آزادشده فقط ۳ است)
  const cancels = first.filter((r) => r.ok).slice(0, 3).map((r) => {
    const m = members[first.findIndex((x) => x === r)];
    return cancel(m, r.body.trackingCode);
  });
  const bookings = members.slice(6).map((m) => book(m, slug));
  const rs = await Promise.all([...cancels, ...bookings]);
  const prog = await db.program.findUnique({ where: { slug } });
  const activeSum = await db.booking.aggregate({
    where: { programSlug: slug, status: { not: "لغوشده" } },
    _sum: { guests: true },
  });
  check("S4.2 لغوها موفق", rs.slice(0, 3).every((r) => r.ok));
  check("S4.3 booked == مجموع فعال", prog.booked === (activeSum._sum.guests ?? 0), `booked=${prog.booked} vs ${activeSum._sum.guests}`);
  check("S4.4 بدون overbook", prog.booked <= 6, `booked=${prog.booked}`);
  check("S4.5 بدون booked منفی", prog.booked >= 0);
  // وضعیت برنامه: با پرشدن مجدد باید «تکمیل ظرفیت» باشد وگرنه «در حال ثبت‌نام»
  const consistent = (prog.booked >= 6 && prog.status === "تکمیل ظرفیت") || (prog.booked < 6 && prog.status === "در حال ثبت‌نام");
  check("S4.6 وضعیت برنامه با ظرفیت سازگار", consistent, `${prog.status} (booked=${prog.booked})`);
}

/* ═══ S5) ثبت‌نام هم‌زمان با تغییر ظرفیت مدیر ═══ */
console.log(`\n── S5) ثبت‌نام هم‌زمان با تغییر ظرفیت ──`);
{
  const members = await makeMembers(10);
  const slug = await makeProgram(4);
  const prog0 = await db.program.findUnique({ where: { slug } });
  const adminPut = (capacity) =>
    fetch(`${BASE}/api/admin/programs`, {
      method: "PUT",
      headers: H,
      body: JSON.stringify({ id: prog0.id, slug, capacity, title: "برنامه آزمایش فشار فاز ۲", peakName: "آزمایش", category: "یک‌روزه", province: "تهران", difficulty: "ساده", status: "در حال ثبت‌نام", durationDays: 1, nights: 0, maxAlt: 2000, priceMember: 0, priceGuest: 0, startISO: prog0.startISO, endISO: prog0.endISO, published: true }),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

  // هم‌زمان: ۱۰ ثبت‌نام + افزایش ظرفیت به ۸ + تلاش برای کاهش به ۲ (باید رد شود چون booked>2)
  const rs = await Promise.all([
    ...members.map((m) => book(m, slug)),
    adminPut(8),
    adminPut(2),
  ]);
  const prog = await db.program.findUnique({ where: { slug } });
  const bookingsCount = await db.booking.count({ where: { programSlug: slug, status: { not: "لغوشده" } } });
  const okBookings = rs.slice(0, 10).filter((r) => r.ok).length;
  const incRes = rs[10];
  const decRes = rs[11];
  check("S5.1 افزایش ظرفیت موفق", incRes.status === 200, `status=${incRes.status}`);
  check("S5.2 کاهش زیر booked رد شد", decRes.status === 400 && /کمتر از ثبت‌نام/.test(decRes.body?.error ?? ""), `status=${decRes.status} ${decRes.body?.error ?? ""}`.slice(0, 90));
  check("S5.3 بدون overbook نسبت به ظرفیت مؤثر", prog.booked <= 8, `booked=${prog.booked}, capacity=${prog.capacity}`);
  check("S5.4 booked == ثبت‌نام فعال", prog.booked === bookingsCount, `booked=${prog.booked} vs ${bookingsCount}`);
  check("S5.5 ظرفیت منفی نیست", prog.capacity >= 0 && prog.booked >= 0);
  check("S5.6 موفق‌ها با رکورد یکی‌اند", okBookings === bookingsCount, `ok=${okBookings}`);
}

/* ═══ تکمیلی: تکراری، لغوی دوباره، ثبت‌نام مجدد ═══ */
console.log(`\n── تکمیلی) تکراری/لغوی دوباره/مجدد ──`);
{
  const members = await makeMembers(2);
  const slug = await makeProgram(5);
  const r1 = await book(members[0], slug);
  check("T1 ثبت‌نام اول موفق", r1.ok);
  const r2 = await book(members[0], slug); // بدون کلید — تکراری
  check("T2 ثبت‌نام تکراری بدون کلید → 409 + کد موجود", r2.status === 409 && !!r2.body?.existingTrackingCode, r2.body?.error?.slice(0, 60) ?? "");
  const r2b = await book(members[0], slug, { key: `dup-${MARK}` }); // با کلید تازه — باز تکراری
  check("T2b ثبت‌نام تکراری با کلید تازه → 409", r2b.status === 409);

  // لغوی هم‌زمان دوبار → فقط یک‌بار آزادسازی
  const code = r1.body.trackingCode;
  const [c1, c2] = await Promise.all([cancel(members[0], code), cancel(members[0], code)]);
  const prog = await db.program.findUnique({ where: { slug } });
  const oneFlip = (c1.ok && c2.ok && (c1.body.alreadyCancelled === true || c2.body.alreadyCancelled === true)) && !(c1.body.alreadyCancelled && c2.body.alreadyCancelled);
  check("T3 لغوی هم‌زمان → یکی اصلی، یکی alreadyCancelled", oneFlip, JSON.stringify([c1.body?.alreadyCancelled, c2.body?.alreadyCancelled]));
  check("T4 ظرفیت فقط یک‌بار آزاد شد", prog.booked === 0, `booked=${prog.booked}`);

  // لغوی متوالی (غیر هم‌زمان) → دومی alreadyCancelled
  const r3 = await book(members[1], slug, { body: { companions: [{ firstName: "همراه", lastName: "اول" }, { firstName: "همراه", lastName: "دوم" }] } });
  check("T5 ثبت‌نام ۳ نفره موفق", r3.ok && r3.body?.trackingCode);
  const prog3a = await db.program.findUnique({ where: { slug } });
  check("T6 booked=۳ شد", prog3a.booked === 3, `booked=${prog3a.booked}`);
  await cancel(members[1], r3.body.trackingCode);
  const cagain = await cancel(members[1], r3.body.trackingCode);
  const prog3b = await db.program.findUnique({ where: { slug } });
  check("T7 لغوی متوالی دومی alreadyCancelled", cagain.body?.alreadyCancelled === true);
  check("T8 همراهان هم به تعداد واقعی آزاد شدند (۳ نفر)", prog3b.booked === 0, `booked=${prog3b.booked}`);
  check("T9 بازگشایی وضعیت پس از خالی شدن", prog3b.status === "در حال ثبت‌نام", prog3b.status);

  // ثبت‌نام مجدد پس از لغو
  const r4 = await book(members[1], slug);
  check("T10 ثبت‌نام مجدد پس از لغو مجاز", r4.ok, `status=${r4.status}`);
}

/* ═══ پاک‌سازی دادهٔ آزمایشی ═══ */
console.log(`\n── پاک‌سازی ──`);
{
  const testBookings = await db.booking.findMany({ where: { note: MARK }, select: { id: true, programSlug: true } });
  const slugs = [...new Set(testBookings.map((b) => b.programSlug))];
  await db.booking.deleteMany({ where: { note: MARK } });
  await db.bookingOp.deleteMany({ where: { programSlug: { in: slugs } } });
  await db.program.deleteMany({ where: { slug: { in: slugs } } });
  await db.notification.deleteMany({ where: { link: { contains: MARK } } }).catch(() => {});
  await db.member.deleteMany({ where: { trackingCode: { startsWith: "p2s-" } } }); // پیشوند عمومی — اجراهای شکست‌خوردهٔ قبلی هم پاک شوند
  const leftoverOps = await db.bookingOp.count({ where: { programSlug: { in: slugs } } });
  const leftoverMembers = await db.member.count({ where: { trackingCode: { startsWith: MARK } } });
  check("پاک‌سازی کامل", leftoverOps === 0 && leftoverMembers === 0 && slugs.length > 0, `ops=${leftoverOps}, members=${leftoverMembers}, programs=${slugs.length}`);
}

console.log(`\n${fails === 0 ? "✅ همهٔ تست‌های فشار فاز ۲ پاس شدند" : `❌ ${fails} تست شکست خورد`}`);
await db.$disconnect();
process.exit(fails === 0 ? 0 : 1);
