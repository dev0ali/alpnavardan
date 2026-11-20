#!/usr/bin/env node
/**
 * تست دود端 کامل سناریوی سند بندهای ۱، ۵، ۶، ۷:
 *
 *  ۱) ساخت برنامهٔ تست «در حال ثبت‌نام» با ظرفیت ۱
 *  ۲) ثبت‌نام واقعی → booked=1 → فلیپ خودکار به «تکمیل ظرفیت»
 *  ۳) POST waitlist روی «تکمیل ظرفیت» → موفق + تکراری ۴۰۹
 *  ۴) لغو ثبت‌نام (کاربر) → آزادسازی ظرفیت → فلیپ به «در حال ثبت‌نام»
 *     + اعلان «بازشدن ظرفیت» به waitlist (notifiedAt ست می‌شود)
 *  ۵) اعتبارسنجی قیمت پنل (بدون قیمت → ۴۰۰)
 *  ۶) پاکسازی کامل برنامهٔ تست
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const BASE = "http://localhost:3000";

async function j(method, path, body, cookie, raw = false) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

let passed = 0, failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed++; console.log(`  ok: ${name}`); }
  else { failed++; console.log(`  FAIL: ${name} ${extra}`); }
};

(async () => {
  // نشست ادمین/کاربر تست
  execSync("bun run scripts/make-test-session.mjs", { encoding: "utf8", timeout: 30000 });
  const token = readFileSync("/tmp/cg-session.txt", "utf8").trim();
  const cookie = `cg_session=${token}`;

  const baseProgram = {
    slug: "waitlist-e2e-test",
    title: "تست سناریوی لیست انتظار (موقت)",
    peakName: "توچال", province: "تهران", cityRegion: "تهران",
    category: "کوهنوردی", difficulty: "آسان", status: "در حال ثبت‌نام",
    durationDays: 1, nights: 0, maxAlt: 3964,
    price: 500000, isFree: false, capacity: 1,
    startDateLabel: "۱ اسفند", endDateLabel: "۱ اسفند ۱۴۰۵",
    startISO: "2027-02-20T05:00", endISO: "2027-02-20T18:00",
    regDeadlineLabel: "۲۵ بهمن",
    image: "", summary: "برنامهٔ تست سناریوی لیست انتظار — حداقل سی کاراکتر.",
    description: "<p>تست</p>",
    itinerary: [{ day: 1, title: "روز تست", desc: "توضیح تست", alt: 3964 }],
    meals: [], gear: [{ group: "تست", items: ["کوله"] }],
    faq: [{ q: "تست؟", a: "بله" }],
    includes: ["تست"], excludes: ["تست"],
    guide: { name: "تست", role: "سرپرست", initials: "ت" },
    departureTime: "۰۵:۰۰", returnTime: "",
    trackSlug: "", published: true,
  };

  // ── ۰) notify روی «به‌زودی» ──
  const soon = await j("GET", "/api/programs?pageSize=30");
  const soonProg = soon.data.items.find((p) => p.status === "به‌زودی");
  if (soonProg) {
    const n1 = await j("POST", "/api/program-notify", { programSlug: soonProg.slug, kind: "notify" }, cookie);
    check("notify روی «به‌زودی» — ok", n1.status === 200 && n1.data?.ok === true, JSON.stringify(n1.data));
    const g = await j("GET", `/api/program-notify?slug=${soonProg.slug}`, null, cookie);
    check("notify — subscribed=true", g.data?.subscribed === true);
    const nDel = await j("DELETE", "/api/program-notify", { programSlug: soonProg.slug, kind: "notify" }, cookie);
    check("notify لغو — ok", nDel.status === 200 && nDel.data?.ok === true);
  }

  // ── ۱) ساخت برنامهٔ تست ──
  const prog = await j("POST", "/api/admin/programs", baseProgram, cookie);
  check("ساخت برنامهٔ تست (در حال ثبت‌نام، ظرفیت ۱)", prog.status === 200 && prog.data?.ok === true, JSON.stringify(prog.data).slice(0, 250));
  const progId = prog.data?.item?.id;

  // ── ۲) ثبت‌نام واقعی → تکمیل ظرفیت ──
  const booking = await j("POST", "/api/booking", {
    programSlug: "waitlist-e2e-test",
    firstName: "کاربر", lastName: "تست",
    phone: "09121112233", email: "test@example.com",
    companions: [], hasVehicle: false, note: "",
  }, cookie);
  check("ثبت‌نام موفق", booking.status === 200 && booking.data?.ok === true, JSON.stringify(booking.data).slice(0, 200));
  const trackingCode = booking.data?.trackingCode;

  const afterBook = await j("GET", "/api/programs/waitlist-e2e-test");
  check("فلیپ خودکار به «تکمیل ظرفیت»", afterBook.data?.program?.status === "تکمیل ظرفیت", `status=${afterBook.data?.program?.status}`);

  // ── ۳) waitlist ──
  const w1 = await j("POST", "/api/program-notify", {
    programSlug: "waitlist-e2e-test", kind: "waitlist",
    fullName: "کاربر تست لیست", phone: "09121112233", guests: 3, hasVehicle: true, note: "تست اطلاع‌رسانی",
  }, cookie);
  check("waitlist روی «تکمیل ظرفیت» — ok", w1.status === 200 && w1.data?.ok === true, JSON.stringify(w1.data));

  const w2 = await j("POST", "/api/program-notify", {
    programSlug: "waitlist-e2e-test", kind: "waitlist",
    fullName: "کاربر تست لیست", phone: "09121112233", guests: 1,
  }, cookie);
  check("waitlist تکراری — ۴۰۹ با پیام درست", w2.status === 409 && String(w2.data?.error || "").includes("قبلاً"), JSON.stringify(w2.data));

  const gW = await j("GET", "/api/program-notify?slug=waitlist-e2e-test", null, cookie);
  check("GET — waitlisted=true (همزمان با ثبت‌نام فعال)", gW.data?.waitlisted === true && gW.data?.subscribed === false);

  // ── ۴) لغو ثبت‌نام → بازشدن ظرفیت + اعلان ──
  const cancel = await j("POST", "/api/booking/cancel", { trackingCode }, cookie);
  check("لغو ثبت‌نام — ok", cancel.status === 200 && cancel.data?.ok === true, JSON.stringify(cancel.data).slice(0, 200));

  const afterCancel = await j("GET", "/api/programs/waitlist-e2e-test");
  check("فلیپ خودکار به «در حال ثبت‌نام»", afterCancel.data?.program?.status === "در حال ثبت‌نام", `status=${afterCancel.data?.program?.status}`);

  // اعلان ظرفیت باید notifiedAt ست کرده باشد — بررسی با پرایزما از طریق اسکریپت کوچک
  const wlState = execSync(
    `bun -e "import {PrismaClient} from '@prisma/client'; const db=new PrismaClient(); const rows=await db.programNotifyRequest.findMany({where:{programSlug:'waitlist-e2e-test'}}); console.log(JSON.stringify(rows.map(r=>({kind:r.kind,notified:!!r.notifiedAt})))); await db.\\$disconnect();"`,
    { encoding: "utf8", timeout: 30000 }
  ).trim();
  let wlRows = [];
  try { wlRows = JSON.parse(wlState); } catch {}
  check("اعلان بازشدن ظرفیت ارسال شد (notifiedAt ست شد)", wlRows.length === 1 && wlRows[0].kind === "waitlist" && wlRows[0].notified === true, wlState);

  // اعلان کاربر در جدول Notification؟ (اینباکس ادمین/کاربر — فقط اگر کانال اینباکس روشن باشد)
  const notifState = execSync(
    `bun -e "import {PrismaClient} from '@prisma/client'; const db=new PrismaClient(); const rows=await db.notification.findMany({where:{dedupeKey:{contains:'program-capacity'}}}); console.log(JSON.stringify(rows.map(r=>({title:r.title,audience:r.audience})))); await db.\\$disconnect();"`,
    { encoding: "utf8", timeout: 30000 }
  ).trim();
  let notifRows = [];
  try { notifRows = JSON.parse(notifState); } catch {}
  check("اعلان «بازشدن ظرفیت» در جدول Notification", notifRows.length === 1, notifState);

  // لغو waitlist
  const wDel = await j("DELETE", "/api/program-notify", { programSlug: "waitlist-e2e-test", kind: "waitlist" }, cookie);
  check("DELETE waitlist — ok", wDel.status === 200 && wDel.data?.ok === true);

  // ── ۵) اعتبارسنجی قیمت ──
  const bad = await j("POST", "/api/admin/programs", { ...baseProgram, slug: "price-validation-test", status: "تکمیل ظرفیت", price: 0, isFree: false }, cookie);
  check("اعتبارسنجی: تکمیل ظرفیت بدون قیمت → ۴۰۰", bad.status === 400 && String(bad.data?.error || "").includes("قیمت"), JSON.stringify(bad.data).slice(0, 200));
  const bad2 = await j("POST", "/api/admin/programs", { ...baseProgram, slug: "price-validation-test2", status: "در حال ثبت‌نام", price: 0, isFree: false }, cookie);
  check("اعتبارسنجی: در حال ثبت‌نام بدون قیمت → ۴۰۰", bad2.status === 400 && String(bad2.data?.error || "").includes("قیمت"));

  // ── ۶) پاکسازی ──
  if (progId) {
    const del = await j("DELETE", `/api/admin/programs?id=${progId}`, null, cookie);
    check("پاکسازی برنامهٔ تست", del.status === 200);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
