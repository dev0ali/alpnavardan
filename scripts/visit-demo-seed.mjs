#!/usr/bin/env bun
/**
 * دمو-دیتا برای تست بصری داشبورد بازدیدها (نسخهٔ ۳) — ردیف‌های مصنوعی با
 * پیشوند visitorId = "demo-" تا بعد از بررسی پاک شوند.
 * شامل: IP واقعی‌نما، منابع ورود متنوع، ربات‌های نام‌دار (Googlebot/Bingbot/
 * Yandex/GPTBot/curl) و بیش از ۸ صفحه برای تست صفحه‌بندی باکس‌ها.
 *
 * ⛔ قفل ایمنی (از ۲۰۲۶-۱۱-۰۵ — بعد از پاک‌سازی دیتابیس زنده):
 *  اجرای درج فقط وقتی مجاز است که «هر دو» شرط برقرار باشد:
 *   ۱) env صریح ALLOW_DEMO_SEED=1 ست شده باشد
 *   ۲) مسیر دیتابیس هدف، همان دیتابیس زندهٔ اپ نباشد
 *      (پیش‌فرض فایل موقت db/demo-visit-test.db است — یا با DB_PATH ست شود)
 *  در غیر این صورت با پیام خطا خارج می‌شود.
 *  پاک‌سازی (--clean) همیشه مجاز است.
 *  اجرا: ALLOW_DEMO_SEED=1 DB_PATH=db/demo-visit-test.db bun scripts/visit-demo-seed.mjs
 *  پاک‌سازی: bun scripts/visit-demo-seed.mjs --clean
 */
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

const LIVE_DB = "/home/z/my-project/db/custom.db"; // دیتابیس زندهٔ اپ (DATABASE_URL)
const DB_PATH = process.env.DB_PATH?.trim() || "/home/z/my-project/db/demo-visit-test.db";
const isLive = DB_PATH === LIVE_DB;
const seedAllowed = process.env.ALLOW_DEMO_SEED === "1" && !isLive;

if (!seedAllowed && !process.argv.includes("--clean")) {
  console.error(
    "⛔ seed دمو-دیتا روی دیتابیس زنده ممنوع است.\n" +
      "برای تست بصری: ALLOW_DEMO_SEED=1 DB_PATH=db/demo-visit-test.db bun scripts/visit-demo-seed.mjs\n" +
      "(اسکرین‌شات و تست‌ها باید روی کپی موقت انجام شوند، نه دیتابیس زنده)"
  );
  process.exit(1);
}
if (seedAllowed) {
  console.log(`⚠ اجرای seed روی دیتابیس غیرزنده: ${DB_PATH}${existsSync(DB_PATH) ? " (فایل موجود)" : ""}`);
}

const db = new Database(DB_PATH);

if (process.argv.includes("--clean")) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name);
  if (!tables.includes("PageVisit")) {
    console.log(`— ${DB_PATH} جدول PageVisit ندارد؛ چیزی برای پاک‌سازی نیست.`);
    db.close();
    process.exit(0);
  }
  db.run("DELETE FROM PageVisit WHERE visitorId LIKE 'demo-%'");
  if (tables.includes("MemberIpLog")) db.run("DELETE FROM MemberIpLog WHERE userId LIKE 'demo-member-%'");
  const left = db.prepare("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%'").get().c;
  console.log(`✓ ردیف‌های دمو پاک شد (باقی‌مانده: ${left})`);
  db.close();
  process.exit(0);
}

db.run("DELETE FROM PageVisit WHERE visitorId LIKE 'demo-%'");

const now = Date.now();
const DAY = 86_400_000;
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, "x");

/* ─── بازدیدکنندگان انسانی دمو — ۲ عضو + ۶ مهمان ─── */
const visitors = [
  { vid: "demo-a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6", member: null, actor: "مهمان", dev: "mobile", br: "chrome", ref: "google.com", ip: "5.106.41.88" },
  { vid: "demo-b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6a7", member: null, actor: "مهمان", dev: "desktop", br: "firefox", ref: "direct", ip: "151.241.201.19" },
  { vid: "demo-c3d4e5f6a7b8c9d0e1f2a3b4c5d6a7b8", member: null, actor: "مهمان", dev: "mobile", br: "safari", ref: "t.me", ip: "2.191.76.4" },
  { vid: "demo-d4e5f6a7b8c9d0e1f2a3b4c5d6a7b8c9", member: null, actor: "مهمان", dev: "tablet", br: "safari", ref: "instagram.com", ip: "178.157.9.201" },
  { vid: "demo-e5f6a7b8c9d0e1f2a3b4c5d6a7b8c9d0", member: "demo-member-1", actor: "سارا محمدی", dev: "desktop", br: "edge", ref: "direct", ip: "85.198.165.72" },
  { vid: "demo-f6a7b8c9d0e1f2a3b4c5d6a7b8c9d0e1", member: "demo-member-2", actor: "رضا کریمی", dev: "mobile", br: "chrome", ref: "duckduckgo.com", ip: "5.113.130.240" },
  { vid: "demo-07a8b9c0d1e2f3a4b5c6d7e8f9a0b1c", member: null, actor: "مهمان", dev: "desktop", br: "chrome", ref: "bing.com", ip: "37.156.108.35" },
  { vid: "demo-18b9c0d1e2f3a4b5c6d7e8f9a0b1c2d", member: null, actor: "مهمان", dev: "mobile", br: "samsung", ref: "aparat.com", ip: "46.209.14.177" },
];

/* ─── مسیرها — ۱۴ صفحهٔ متمایز تا صفحه‌بندی ۸تایی واقعاً تست شود ─── */
const paths = [
  { p: "", w: 22 },
  { p: "programs", w: 14 },
  { p: "peaks", w: 11 },
  { p: "peaks/%D8%AF%D9%85%D8%A7%D9%88%D9%86%D8%AF", w: 9 },
  { p: "peaks/%D8%AA%D9%88%DA%86%D8%A7%D9%84", w: 7 },
  { p: "calendar", w: 6 },
  { p: "programs/zardkuh-kolonchin", w: 5 },
  { p: "reports", w: 4 },
  { p: "articles", w: 4 },
  { p: "articles/kafsh-kuhnvardi", w: 3 },
  { p: "gallery", w: 3 },
  { p: "about", w: 2 },
  { p: "programs/damavand-south", w: 2 },
  { p: "contact", w: 1 },
];
const pathPool = paths.flatMap(({ p, w }) => Array(w).fill(p));

const pick = (pool) => pool[Math.floor(Math.random() * pool.length)];

const ins = db.prepare(
  `INSERT INTO PageVisit (id, path, visitorId, sessionId, userId, actor, isBot, device, browser, referrer, botName, createdAt)
   VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, '', ?)`
);

let n = 0;
for (const v of visitors) {
  // هر بازدیدکننده در ۳ تا ۱۰ روزِ اخیر فعال بوده
  const activeDays = [0, 1, 2, 3, 5, 7, 9, 12, 15, 18].slice(0, 3 + Math.floor(Math.random() * 8));
  for (const d of activeDays) {
    // هر روزِ فعال: ۱ تا ۲ نشست با ۱ تا ۶ صفحه
    const sessions = 1 + (Math.random() < 0.4 ? 1 : 0);
    for (let s = 0; s < sessions; s++) {
      const sid = `demo-s${rid()}`;
      const pages = 1 + Math.floor(Math.random() * 6);
      const hourOffset = 7 + Math.floor(Math.random() * 14); // ۷ تا ۲۱
      const base = now - d * DAY - hourOffset * 3600_000 - s * 5 * 3600_000;
      for (let p = 0; p < pages; p++) {
        const path = pick(pathPool);
        ins.run(rid(), path, v.vid, sid, v.member ?? "", v.actor, v.dev, v.br, p === 0 && s === 0 ? v.ref : "internal", base + p * (120_000 + Math.floor(Math.random() * 600_000)));
        n++;
      }
    }
  }
}

/* ─── لاگ IP اعضای دمو — MemberIpLog (سیاست نسخهٔ ۴) ─── */
const insIp = db.prepare(
  `INSERT OR REPLACE INTO MemberIpLog (id, userId, ip, device, browser, firstSeenAt, lastSeenAt, hits)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
);
let nip = 0;
for (const v of visitors.filter((x) => x.member)) {
  // سارا: دو IP/دستگاه (هشدار نرم چند-IP فعال شود)؛ رضا: یک IP
  const ips = v.member === "demo-member-1"
    ? [v.ip, "5.106.99.14"]
    : [v.ip];
  for (const ip of ips) {
    insIp.run(`demoip-${v.member}-${ip}`, v.member, ip, v.dev, v.br, now - 12 * DAY, now - Math.floor(Math.random() * DAY), 3 + Math.floor(Math.random() * 20));
    nip++;
  }
}

/* ─── ربات‌های نام‌دار — برای باکس «ترافیک ربات‌ها» ─── */
const bots = [
  { name: "googlebot", ua: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", days: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12], perDay: [3, 5] },
  { name: "bingbot", ua: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)", days: [0, 2, 4, 6, 9, 11], perDay: [2, 4] },
  { name: "yandex", ua: "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)", days: [1, 5, 8, 13], perDay: [1, 3] },
  { name: "ai", ua: "Mozilla/5.0 (compatible; GPTBot/1.0; +https://openai.com/gptbot)", days: [2, 7, 12], perDay: [1, 2] },
  { name: "tool", ua: "curl/8.5.0", days: [0, 1, 3, 6, 14], perDay: [1, 2] },
];
const insBot = db.prepare(
  `INSERT INTO PageVisit (id, path, visitorId, sessionId, userId, actor, isBot, device, browser, referrer, botName, createdAt)
   VALUES (?, ?, ?, ?, '', 'مهمان', 1, 'unknown', 'bot', 'direct', ?, ?)`
);
let nb = 0;
for (const b of bots) {
  const vid = `demo-bot-${b.name}`;
  for (const d of b.days) {
    const sid = `demo-bs${rid()}`;
    const count = b.perDay[0] + Math.floor(Math.random() * (b.perDay[1] - b.perDay[0] + 1));
    const hourOffset = Math.floor(Math.random() * 24);
    const base = now - d * DAY - hourOffset * 3600_000;
    for (let i = 0; i < count; i++) {
      insBot.run(rid(), pick(pathPool), vid, sid, b.name, base + i * 240_000);
      nb++;
    }
  }
}

const total = db.prepare("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%'").get().c;
console.log(`✓ ${n} ردیف انسانی + ${nb} ردیف ربات + ${nip} ردیف IP عضو درج شد (مجموع دمو: ${total}) — پیشوند demo- برای پاک‌سازی`);
console.log("  پاک‌سازی: bun scripts/visit-demo-seed.mjs --clean");
db.close();
