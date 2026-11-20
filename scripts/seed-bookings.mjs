#!/usr/bin/env node
/**
 * seed-bookings — درج داده‌های نمونهٔ ثبت‌نام (بخش «ثبت‌نام‌ها» پنل).
 *
 * طراحی داده:
 *  - مجموع guests رکوردهای «فعال» هر برنامه دقیقاً برابر شمارندهٔ booked همان
 *    برنامه می‌ماند تا نمایش ظرفیت سایت با رکوردهای واقعی هم‌خوان باشد.
 *  - تاریخ‌های ثبت‌نام: پخش‌شده از خرداد ۱۴۰۴ (ژوئن ۲۰۲۵) تا امروز، متناسب با
 *    تاریخ حرکت هر برنامه (ثبت‌نام‌های برنامه‌های گذشته قدیمی‌ترند).
 *  - وضعیت‌ها: تاییدشده (برنامه‌های گذشته/قدیمی‌ترها)، در حال بررسی (جدیدترها)
 *    و لغوشده (چند مورد پراکنده).
 *  - ۵ رکورد به اعضای واقعی سایت وصل می‌شود (memberId + activeKey) تا تب
 *    «ثبت‌نام‌های من» پروفایل‌ها هم داده داشته باشد؛ بقیه بدون عضویت‌اند.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/* ── RNG قطعی (mulberry32) تا خروجی قابل بازتولید باشد ── */
let seed = 20261120;
function rnd() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const PENDING = "در حال بررسی";
const CONFIRMED = "تاییدشده";
const CANCELLED = "لغوشده";

/* ── استخر کد پیگیری — مثل API (بدون نویسه‌های مبهم) ── */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const usedCodes = new Set([""]);
function newCode() {
  for (;;) {
    let c = "";
    for (let i = 0; i < 10; i++) c += ALPHABET[Math.floor(rnd() * ALPHABET.length)];
    if (!usedCodes.has(c)) { usedCodes.add(c); return c; }
  }
}

/* ── استخر نام‌ها ── */
const MALE = ["علی","محمد","رضا","حسین","امیر","مهدی","سعید","بهرام","کاوه","آرش","سیاوش","فرهاد","بابک","یاسر","میلاد","پویا","شهاب","رضوان","مانی","سهیل","بهزاد","آرمان","نوید","حامد","وحید","سامان","پیمان","کامران","ارسلان","هومن","بهنام","محمدرضا","ابراهیم","کیوان","رامین"];
const FEMALE = ["مریم","سارا","نگار","الهه","شیرین","پریسا","زهرا","نازنین","مینا","لیلا","سمانه","غزاله","رخساره","هستی","آیدا","نیلوفر","ترانه","یاسمن","مهسا","درسا","بهاره","ستاره","ملیکا","شقایق","فرزانه"];
const LAST = ["احمدی","محمدی","رضایی","حسینی","کریمی","موسوی","صادقی","جعفری","نوری","شریفی","علوی","مرادی","قاسمی","زمانی","توکلی","کاظمی","هاشمی","اسدی","فرهادی","بهمنی","سلطانی","یوسفی","اکبری","امینی","دهقان","خسروی","بهرامی","افشار","سلیمی","عزیزی","رستمی","نجفی","کاویانی","ثقفی","بیات","پارسا","سهیلی","وارسته","جهانگیری","ملک‌زاده","شعبانی","گرگی","تیکمه‌دشتی","آذری","پیرایش","حیدری"];
const usedNames = new Set();
function freshName() {
  for (let i = 0; i < 500; i++) {
    const first = pick(rnd() < 0.55 ? MALE : FEMALE);
    const last = pick(LAST);
    if (!usedNames.has(first + last)) { usedNames.add(first + last); return { first, last }; }
  }
  throw new Error("name pool exhausted");
}

/* ── ترانویسی ساده برای ایمیل ── */
const FA2EN = { "آ":"a","ا":"a","ب":"b","پ":"p","ت":"t","ث":"s","ج":"j","چ":"ch","ح":"h","خ":"kh","د":"d","ذ":"z","ر":"r","ز":"z","ژ":"zh","س":"s","ش":"sh","ص":"s","ض":"z","ط":"t","ظ":"z","ع":"a","غ":"gh","ف":"f","ق":"gh","ک":"k","گ":"g","ل":"l","م":"m","ن":"n","و":"v","ه":"h","ی":"y","ْ":"","َ":"","ِ":"","ُ":"","ً":"","ٍ":"","ٌ":"","‌":"" };
const translit = (s) => s.split("").map((ch) => FA2EN[ch] ?? "").join("") || "user";
const DOMAINS = ["gmail.com","gmail.com","yahoo.com","hotmail.com","outlook.com","live.com","proton.me","icloud.com"];

/* ── تلفن همراه معتبر ایرانی ── */
const PREFIXES = ["0912","0912","0913","0914","0915","0916","0917","0918","0919","0910","0911","0921","0922","0930","0933","0935","0936","0937","0938","0939","0990","0991","0992","0993","0994","0996"];
const usedPhones = new Set();
function newPhone() {
  for (;;) {
    let p = pick(PREFIXES);
    for (let i = 0; i < 7; i++) p += Math.floor(rnd() * 10);
    if (!usedPhones.has(p)) { usedPhones.add(p); return p; }
  }
}

/* ── یادداشت‌های واقعی ── */
const NOTES = [
  "","","",
  "سلام. لطفاً جای مان کنار هم باشد.",
  "با ماشین شخصی می‌آیم؛ ظرفیت ماشین خالی دارم.",
  "سابقهٔ صعود دماوند از مسیر جنوبی را دارم.",
  "کفش کوهنوردی سایز ۴۲ نیاز دارم؛ امکان اجاره هست؟",
  "اولین بارم است قله بالا می‌روم؛ لطفاً راهنمایی کنید.",
  "از کرج می‌آیم؛ محل حرکت اتوبوس کجاست؟",
  "همراه من تازه‌کار است؛ مسیر برایش مناسب است؟",
  "لطفاً بیمهٔ همراهان هم ثبت شود.",
  "بعد از ثبت‌نام با من تماس بگیرید.",
  "امکان پرداخت در محل وجود دارد؟",
  "برای جلسهٔ معرفی برنامه حضوری می‌آیم.",
  "فشار خون دارم؛ داروهایم را همراه می‌آورم.",
  "لطفاً اطلاعات لیست تجهیزات را برایم بفرستید.",
];

/* ── زمان‌ها ── */
const DAY = 86400000;
const dateIn = (fromISO, toISO) => {
  const f = Date.parse(fromISO), t = Date.parse(toISO);
  const d = new Date(f + rnd() * (t - f));
  d.setHours(ri(8, 23), ri(0, 59), ri(0, 59), 0);
  return d;
};
const NOW = Date.now();

/* ── طرح هر برنامه: [guests,status] برای فعال‌ها + تعداد لغوشده‌ها ──
 * مجموع guests فعال‌ها = شمارندهٔ booked فعلی همان برنامه. */
const PLAN = [
  { slug: "damavand-north",    from: "2025-06-15", to: "2025-08-01", active: [[1,"C"],[1,"C"],[2,"C"],[1,"C"],[3,"C"],[1,"C"],[2,"C"],[1,"C"]], cancelled: [2] },
  { slug: "tochal-valenjak",   from: "2025-08-05", to: "2025-09-15", active: [[1,"C"],[1,"C"],[1,"C"],[2,"C"],[1,"C"],[1,"C"],[2,"C"],[1,"C"],[1,"C"],[1,"C"],[2,"C"],[1,"C"],[2,"C"],[3,"C"]], cancelled: [1] },
  { slug: "alvand-summit",     from: "2026-08-20", to: "2026-09-30", active: [[2,"C"]], cancelled: [1] },
  { slug: "damavand-south",    from: "2026-09-01", to: "2026-10-12", active: [[1,"C"],[2,"C"],[1,"C"],[1,"C"],[2,"C"],[1,"C"],[2,"C"],[1,"C"],[1,"C"]], cancelled: [1] },
  { slug: "alamkuh-hakal",     from: "2026-09-10", to: "2026-10-25", active: [[1,"C"],[2,"C"],[1,"C"],[1,"C"],[1,"C"],[2,"C"]], cancelled: [1] },
  { slug: "sabalan-northeast", from: "2026-10-25", to: "2026-11-18", active: [[2,"C"],[1,"C"],[1,"P"],[1,"P"]], cancelled: [1] },
  { slug: "tochal-night",      from: "2026-10-20", to: "2026-11-19", active: [[1,"C"],[1,"C"],[2,"C"],[1,"C"],[1,"C"],[2,"C"],[1,"C"],[1,"P"],[2,"P"],[1,"P"],[1,"P"],[2,"P"],[1,"P"]], cancelled: [1, 2] },
  { slug: "zagros-spring",     from: "2026-11-01", to: "2026-11-19", active: [[1,"C"],[2,"C"],[1,"C"],[1,"P"],[1,"P"]], cancelled: [1] },
  { slug: "sabalan-alvars",    from: "2026-11-05", to: "2026-11-19", active: [[1,"C"],[1,"C"],[1,"P"]], cancelled: [] },
  { slug: "training-camp-tehran", from: "2026-11-02", to: "2026-11-19", active: [[1,"C"],[1,"C"],[2,"C"],[1,"C"],[1,"P"],[1,"P"],[2,"P"]], cancelled: [1] },
  { slug: "zardkuh-kolonchin", from: "2026-11-10", to: "2026-11-19", active: [[1,"P"]], cancelled: [1] },
];

/* ── اتصال چند رکورد به اعضای واقعی (یکی از هر عضو در هر برنامه) ── */
const MEMBER_ATTACH = [
  { match: (m) => m.email === "arminkooh@alpnavardan.ir", slug: null }, /* مدیر — بدون رکورد */
  { match: (m) => m.firstName.includes("الهام"), slug: "tochal-night", guests: 1, status: "P", daysAgo: 3 },
  { match: (m) => m.firstName.includes("شیوا"), slug: "sabalan-northeast", guests: 1, status: "C", daysAgo: 16 },
  { match: (m) => m.firstName.includes("دانا"), slug: "zagros-spring", guests: 2, status: "C", daysAgo: 14 },
  { match: (m) => m.firstName.trim() === "اروین", slug: "tochal-night", guests: 1, status: "C", daysAgo: 11 },
  { match: (m) => m.firstName.includes("علیرضا"), slug: "damavand-south", guests: 1, status: "C", daysAgo: 55 },
];

async function main() {
  const members = await db.member.findMany({ select: { id: true, firstName: true, lastName: true, email: true, phone: true } });

  /* نگاشت عضو → رکورد خاص (به‌جای تولید تصادفی، همان‌جا درج می‌شود) */
  const attachPlans = [];
  for (const ap of MEMBER_ATTACH) {
    if (!ap.slug) continue;
    const m = members.find(ap.match);
    if (!m) { console.error("member not found for attach:", ap.slug); continue; }
    attachPlans.push({ ...ap, member: m });
  }

  const rows = [];
  for (const prog of PLAN) {
    /* رکورد وصل‌شدهٔ عضو، یکی از اسلات‌های فعال همین برنامه را می‌گیرد */
    const attach = attachPlans.filter((a) => a.slug === prog.slug);
    for (const [guests, st] of prog.active) {
      const at = attach.find((a) => !a.used && a.guests === guests && a.status === st);
      let fullName, memberId = null, phone, email, createdAt;
      if (at) {
        at.used = true;
        memberId = at.member.id;
        fullName = `${at.member.firstName} ${at.member.lastName}`.trim();
        phone = at.member.phone || newPhone();
        email = at.member.email;
        createdAt = new Date(NOW - at.daysAgo * DAY);
      } else {
        const n = freshName();
        fullName = `${n.first} ${n.last}`;
        phone = newPhone();
        email = `${translit(n.first)}.${translit(n.last)}${ri(60, 99)}@${pick(DOMAINS)}`;
        createdAt = dateIn(prog.from, prog.to);
      }
      const companions = [];
      const shared = rnd() < 0.6; /* اکثر همراهان هم‌خانواده‌اند */
      for (let i = 0; i < guests - 1; i++) {
        const c = freshName();
        companions.push({ firstName: c.first, lastName: shared ? fullName.split(" ")[1] : c.last });
      }
      rows.push({
        memberId, programSlug: prog.slug, fullName, phone, email, guests,
        companionsJson: JSON.stringify(companions),
        hasVehicle: rnd() < 0.3,
        note: pick(NOTES),
        trackingCode: newCode(),
        status: st === "C" ? CONFIRMED : PENDING,
        createdAt,
        seenByAdmin: NOW - createdAt.getTime() > 5 * DAY,
        activeKey: memberId ? `${memberId}:${prog.slug}` : null,
      });
    }
    /* لغوشده‌ها — ظرفیتشان قبلاً آزاد شده (شمارنده‌ها همین را می‌گویند) */
    for (const g of prog.cancelled) {
      const n = freshName();
      const created = dateIn(prog.from, prog.to);
      const cancelledAt = new Date(Math.min(NOW - DAY, created.getTime() + ri(1, 5) * DAY));
      const companions = [];
      for (let i = 0; i < g - 1; i++) {
        const c = freshName();
        companions.push({ firstName: c.first, lastName: rnd() < 0.6 ? n.last : c.last });
      }
      rows.push({
        memberId: null, programSlug: prog.slug, fullName: `${n.first} ${n.last}`,
        phone: newPhone(), email: `${translit(n.first)}.${translit(n.last)}${ri(60, 99)}@${pick(DOMAINS)}`,
        guests: g, companionsJson: JSON.stringify(companions), hasVehicle: rnd() < 0.3,
        note: pick(NOTES), trackingCode: newCode(), status: CANCELLED,
        createdAt: created, cancelledAt, seenByAdmin: true, activeKey: null,
      });
    }
  }

  /* امنیت: شمارنده‌های فعلی باید با مجموع guests فعال‌ها یکی باشد */
  const progs = await db.program.findMany({ select: { slug: true, booked: true, title: true } });
  const bySlug = new Map(progs.map((p) => [p.slug, p]));
  for (const p of progs) {
    const active = rows.filter((r) => r.programSlug === p.slug && r.status !== CANCELLED);
    const sum = active.reduce((s, r) => s + r.guests, 0);
    if (sum !== p.booked) {
      throw new Error(`mismatch ${p.slug}: planned active guests ${sum} != booked ${p.booked}`);
    }
  }

  /* درج */
  await db.booking.deleteMany({});
  const res = await db.booking.createMany({ data: rows });
  console.log("inserted bookings:", res.count);

  /* گزارش نهایی */
  const report = await db.booking.groupBy({ by: ["status"], _count: { _all: true } });
  console.log("by status:", report.map((r) => `${r.status}=${r._count._all}`).join(" | "));
  const withMember = await db.booking.count({ where: { memberId: { not: null } } });
  console.log("attached to members:", withMember);
  const unseen = await db.booking.count({ where: { seenByAdmin: false } });
  console.log("unseen (red badge):", unseen);
  const span = await db.booking.findMany({ select: { createdAt: true }, orderBy: { createdAt: "asc" } });
  console.log("date span:", span[0].createdAt.toISOString().slice(0, 10), "→", span[span.length - 1].createdAt.toISOString().slice(0, 10));
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
