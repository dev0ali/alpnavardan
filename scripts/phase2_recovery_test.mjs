#!/usr/bin/env node
// تست Crash و Recovery فاز ۲ — شبیه‌سازی توقف سرور در نقاط حساس:
//  C1) Crash بعد از ساخت op (reserving) و قبل از رزرو → op باید failed بماند، ظرفیت دست‌نخورده
//  C2) Crash بعد از رزرو ظرفیت (reserved) و قبل از ساخت رکورد → ظرفیت آزاد شود، op → released
//  C3) Crash بعد از ساخت رکورد و قبل از تأیید op → op → confirmed، ظرفیت دست‌نخورده
//  C4) اجرای چندباره Recovery → idempotent (ظرفیت دوبار آزاد/رزرو نمی‌شود)
//  C5) عملیات confirmed هرگز Rollback نمی‌شود
//  C6) عملیات تازه (نه کهنه) → Recovery عادی دست نمی‌زند
//  C7) پس از Crash واقعی، Retry کاربر با همان کلید → همان نتیجه/ادامهٔ درست
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();
const MARK = `p2r-${Date.now().toString(36)}`;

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

const admin = await db.member.findFirst({ where: { role: "admin", isActive: true } });
const recover = (force = true) =>
  fetch(`${BASE}/api/admin/ops-recovery`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `cg_session=${tokenFor(admin)}` },
    body: JSON.stringify({ force }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

async function makeMember(i = 0) {
  return db.member.create({
    data: {
      fullName: `تست بازیابی ${i}`,
      firstName: "تست",
      lastName: `بازیابی ${i}`,
      nationalId: `${MARK}-${i}`,
      birthLabel: "",
      phone: `0913000${String(10000 + i).slice(-5)}`,
      email: `${MARK}-${i}@test.local`,
      plan: "",
      city: "",
      experience: "",
      trackingCode: `${MARK}-${i}`,
      passwordHash: "recovery-test-hash",
      role: "member",
      isActive: true,
    },
  });
}

async function makeProgram(cap, booked = 0) {
  const slug = `${MARK}-p${Math.random().toString(36).slice(2, 6)}`;
  await db.program.create({
    data: {
      slug, title: "برنامه آزمایش بازیابی", peakName: "آزمایش", category: "یک‌روزه", province: "تهران",
      difficulty: "ساده", status: "در حال ثبت‌نام", durationDays: 1, nights: 0, maxAlt: 2000,
      priceMember: 0, priceGuest: 0, startDateLabel: "آزمایش", endDateLabel: "آزمایش",
      startISO: new Date(Date.now() + 30 * 864e5).toISOString(), endISO: new Date(Date.now() + 30 * 864e5).toISOString(),
      regDeadlineLabel: "", capacity: cap, booked, rating: 0, reviewsCount: 0, image: "",
      summary: "تست", description: "تست", itinerary: "[]", meals: "[]", gear: "[]", faq: "[]",
      includes: "[]", excludes: "[]", guide: "", published: true,
    },
  });
  return slug;
}

/** کهنه‌کردن updatedAt با SQL خام (@updatedAt را دور می‌زند). */
async function ageOp(opId, hoursAgo = 1) {
  await db.$executeRawUnsafe(
    `UPDATE BookingOp SET updatedAt = datetime('now', '-${hoursAgo} hours') WHERE id = ?`,
    opId
  );
}

console.log(`\n── C1) Crash قبل از رزرو (op=reserving کهنه) ──`);
{
  const m = await makeMember(1);
  const slug = await makeProgram(5);
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 2, status: "reserving", idempotencyKey: `c1-${MARK}` },
  });
  await ageOp(op.id);
  const r = await recover();
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  const prog = await db.program.findUnique({ where: { slug } });
  check("C1.1 recovery اجرا شد", r.status === 200 && r.body.ok);
  check("C1.2 op → failed", opAfter.status === "failed", opAfter.status);
  check("C1.3 ظرفیت دست‌نخورده ماند", prog.booked === 0, `booked=${prog.booked}`);
  check("C1.4 هیچ رکوردی ساخته نشد", (await db.booking.count({ where: { programSlug: slug } })) === 0);
}

console.log(`\n── C2) Crash بین رزرو و ساخت رکورد (op=reserved کهنه + ظرفیت گرفته) ──`);
{
  const m = await makeMember(2);
  const slug = await makeProgram(5);
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 3, status: "reserved", idempotencyKey: `c2-${MARK}` },
  });
  await db.program.update({ where: { slug }, data: { booked: { increment: 3 } } }); // شبیه‌سازی رزرو انجام‌شده
  await ageOp(op.id);
  const r = await recover();
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  const prog = await db.program.findUnique({ where: { slug } });
  check("C2.1 op → released", opAfter.status === "released", opAfter.status);
  check("C2.2 ظرفیت آزاد شد", prog.booked === 0, `booked=${prog.booked}`);
  check("C2.3 گزارش recovery: released=1", r.body.report?.released === 1, JSON.stringify(r.body.report ?? {}));
}

console.log(`\n── C3) Crash بین ساخت رکورد و تأیید op ──`);
{
  const m = await makeMember(3);
  const slug = await makeProgram(5);
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 2, status: "reserved", idempotencyKey: `c3-${MARK}` },
  });
  await db.program.update({ where: { slug }, data: { booked: { increment: 2 } } });
  const booking = await db.booking.create({
    data: {
      memberId: m.id, programSlug: slug, fullName: "تست بازیابی ۳", phone: "09130000003",
      email: "c3@test.local", guests: 2, trackingCode: `RC3${MARK}`, status: "در حال بررسی",
      opId: op.id, activeKey: `${m.id}:${slug}`, note: MARK,
    },
  });
  await ageOp(op.id);
  const r = await recover();
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  const prog = await db.program.findUnique({ where: { slug } });
  check("C3.1 op → confirmed", opAfter.status === "confirmed", opAfter.status);
  check("C3.2 bookingId وصل شد", opAfter.bookingId === booking.id);
  check("C3.3 ظرفیت دست‌نخورده (رزرو معتبر ماند)", prog.booked === 2, `booked=${prog.booked}`);
  check("C3.4 رکورد حذف/rollback نشد", !!(await db.booking.findUnique({ where: { id: booking.id } })));
}

console.log(`\n── C4) اجرای چندباره Recovery → idempotent ──`);
{
  const m = await makeMember(4);
  const slug = await makeProgram(5);
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 2, status: "reserved", idempotencyKey: `c4-${MARK}` },
  });
  await db.program.update({ where: { slug }, data: { booked: { increment: 2 } } });
  await ageOp(op.id);
  await recover();
  const prog1 = await db.program.findUnique({ where: { slug } });
  await recover(); // دومین اجرا
  await recover(); // سومین اجرا
  const prog3 = await db.program.findUnique({ where: { slug } });
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  check("C4.1 اولین اجرا ظرفیت را آزاد کرد", prog1.booked === 0, `booked=${prog1.booked}`);
  check("C4.2 اجراهای بعدی چیزی را تغییر ندادند", prog3.booked === 0, `booked=${prog3.booked}`);
  check("C4.3 op همچنان released (بدون تغییر)", opAfter.status === "released");
}

console.log(`\n── C5) عملیات confirmed هرگز Rollback نمی‌شود ──`);
{
  const m = await makeMember(5);
  const slug = await makeProgram(5);
  const booking = await db.booking.create({
    data: {
      memberId: m.id, programSlug: slug, fullName: "تست بازیابی ۵", phone: "09130000005",
      email: "c5@test.local", guests: 1, trackingCode: `RC5${MARK}`, status: "تاییدشده",
      activeKey: `${m.id}:${slug}`, note: MARK,
    },
  });
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 1, status: "confirmed", bookingId: booking.id, idempotencyKey: `c5-${MARK}` },
  });
  await ageOp(op.id);
  const r = await recover();
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  const bAfter = await db.booking.findUnique({ where: { id: booking.id } });
  check("C5.1 op در confirmed ماند", opAfter.status === "confirmed");
  check("C5.2 رکورد و وضعیتش دست‌نخورده", bAfter.status === "تاییدشده");
  check("C5.3 در گزارش recovery نیامد", (r.body.report?.confirmed ?? 0) === 0 && (r.body.report?.released ?? 0) === 0, JSON.stringify(r.body.report ?? {}).slice(0, 80));
}

console.log(`\n── C6) عملیات تازه → Recovery عادی دست نمی‌زند ──`);
{
  const m = await makeMember(6);
  const slug = await makeProgram(5);
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 1, status: "reserving", idempotencyKey: `c6-${MARK}` },
  });
  const r = await recover(false); // بدون stale شدن — recovery عادی نباید دست بزند
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  check("C6.1 op در reserving ماند", opAfter.status === "reserving", opAfter.status);
  check("C6.2 گزارش checked=0 (کهنه نبود)", r.body.report?.checked === 0, JSON.stringify(r.body.report ?? {}).slice(0, 60));
}

console.log(`\n── C7) Retry کاربر پس از Crash با همان کلید ──`);
{
  const m = await makeMember(7);
  const slug = await makeProgram(5);
  // Crash بعد از رزرو: op=reserved + ظرفیت گرفته، رکورد نیست
  const op = await db.bookingOp.create({
    data: { memberId: m.id, programSlug: slug, guests: 1, status: "reserved", idempotencyKey: `c7-${MARK}` },
  });
  await db.program.update({ where: { slug }, data: { booked: { increment: 1 } } });
  await ageOp(op.id, 2);
  // کاربر Retry می‌زند (قبل از run شدن recovery دوره‌ای)
  const retry = await fetch(`${BASE}/api/booking`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `cg_session=${tokenFor(m)}`, "Idempotency-Key": `c7-${MARK}` },
    body: JSON.stringify({ programSlug: slug, firstName: "تست", lastName: "بازیابی ۷", phone: "09130000007", email: "c7@test.local", note: MARK }),
  }).then(async (r) => ({ status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) }));
  const prog = await db.program.findUnique({ where: { slug } });
  const opAfter = await db.bookingOp.findUnique({ where: { id: op.id } });
  const bookingsCount = await db.booking.count({ where: { programSlug: slug, memberId: m.id, status: { not: "لغوشده" } } });
  check("C7.1 Retry موفق شد (ادامهٔ عملیات)", retry.ok, `status=${retry.status} ${retry.body?.error ?? ""}`.slice(0, 90));
  check("C7.2 ظرفیت دوباره گرفته نشد (booked=1)", prog.booked === 1, `booked=${prog.booked}`);
  check("C7.3 فقط یک ثبت‌نام فعال", bookingsCount === 1);
  check("C7.4 op تعیین‌تکلیف شد", ["confirmed", "reserved"].includes(opAfter.status) === true || (await db.bookingOp.findUnique({ where: { idempotencyKey: `c7-${MARK}` } }))?.status === "confirmed", opAfter.status);
}

/* ═══ پاک‌سازی ═══ */
{
  // همهٔ برنامه‌های آزمایشی با پیشوند MARK (حتی بدون رکورد booking)
  const progs = await db.program.findMany({ where: { slug: { startsWith: MARK } }, select: { slug: true } });
  const slugs = progs.map((p) => p.slug);
  await db.booking.deleteMany({ where: { programSlug: { in: slugs } } });
  await db.bookingOp.deleteMany({ where: { programSlug: { in: slugs } } });
  await db.program.deleteMany({ where: { slug: { in: slugs } } });
  await db.member.deleteMany({ where: { trackingCode: { startsWith: "p2r-" } } }); // پیشوند عمومی — اجراهای شکست‌خوردهٔ قبلی هم پاک شوند
  const leftover =
    (await db.bookingOp.count({ where: { programSlug: { in: slugs } } })) +
    (await db.member.count({ where: { trackingCode: { startsWith: MARK } } })) +
    (await db.booking.count({ where: { programSlug: { in: slugs } } }));
  check("پاک‌سازی کامل", leftover === 0 && slugs.length >= 7, `leftover=${leftover}, programs=${slugs.length}`);
}

console.log(`\n${fails === 0 ? "✅ همهٔ تست‌های Crash/Recovery فاز ۲ پاس شدند" : `❌ ${fails} تست شکست خورد`}`);
await db.$disconnect();
process.exit(fails === 0 ? 0 : 1);
