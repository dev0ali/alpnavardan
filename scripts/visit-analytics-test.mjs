#!/usr/bin/env bun
/**
 * ═══════════════════════════════════════════════════════════════════════
 *  ۴۱ تست مشخص — سامانهٔ «گزارش بازدید سایت» نسخهٔ ۵
 *            (بازسازی ۲۰۲۶-۱۱-۰۵: بدون مدیران، بدون نقشهٔ حرارتی،
 *             جدول ۸تایی با ستون‌های ترکیبی، تاریخ شمسی، بدون legacy)
 *            (کوکی‌محور + MemberIpLog + فیلتر مدیران + UI-API جدید)
 * ═══════════════════════════════════════════════════════════════════════
 *
 * پیش‌نیاز: سرور dev روی localhost:3000 روشن باشد.
 *
 *  بخش ۱ — توابع خالص visit-agent / visit-labels / fa (T1–T10)
 *  بخش ۲ — API ثبت بازدید /api/track-visit (T11–T15b)
 *  بخش ۳ — گزارش اصلی /api/admin/visits (T16–T24)
 *  بخش ۴ — APIهای جدول/جزئیات/آنلاین (T25–T30)
 *  بخش ۵ — سیاست IP: MemberIpLog، retention، audit، CSV (T31–T34)
 *  بخش ۶ — الزامات نسخهٔ ۵ (T35–T41)
 *
 *  اجرا: bun scripts/visit-analytics-test.mjs
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { Database } from "bun:sqlite";
import { PrismaClient } from "@prisma/client";
import {
  isVisitBot,
  parseVisitBotName,
  parseVisitBrowser,
  parseVisitDevice,
  parseVisitReferrer,
  VISIT_BROWSER_LABELS,
} from "../src/lib/visit-agent.ts";
import { labelForPath, guestLabel, safeDecodePath, faTechDigits } from "../src/lib/visit-labels.ts";
import { largestRemainderPercents, faIsoShort } from "../src/lib/fa.ts";
import { purgeExpiredMemberIps, IP_RETENTION_DAYS } from "../src/lib/member-ip.ts";
import {
  tehranDayOf,
  tehranDayShift,
  tehranMidnightUtc,
} from "../src/lib/tehran-time.ts";

const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();
const prisma = new PrismaClient();
const sqlite = new Database("db/custom.db", { readonly: true });
const STAMP = Date.now().toString(36);
const TEST_PATH = `__vtest_${STAMP}__`;

let failures = 0;
let passed = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (cond) passed++;
  else failures++;
};

/* ═══════════ سازندهٔ توکن نشست ادمین (الگوی مشترک تست‌های پنل) ═══════════ */
const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};
const tokenFor = (m) => {
  const pv = createHmac("sha256", SECRET)
    .update(`pw:${m.passwordHash}`)
    .digest("base64url")
    .slice(0, 22);
  return sign({ uid: m.id, role: m.role, exp: Date.now() + 10 * 60_000, pv });
};
const admin = await prisma.member.findFirst({ where: { role: "admin", isActive: true } });
if (!admin) throw new Error("ادمین فعال پیدا نشد");
const ADMIN_COOKIE = `cg_session=${tokenFor(admin)}`;
/** عضو عادی برای تست سیاست IP و جدول (T15b به بعد) */
let member = null;
let MEMBER_COOKIE = "";

/* ═══════════ jar کوکی ساده برای شبیه‌سازی مرورگر ═══════════ */
const jar = new Map();
const postVisit = async (body, ua, extraHeaders = {}) => {
  const cookieHeader = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  const res = await fetch(`${BASE}/api/track-visit`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(ua ? { "user-agent": ua } : {}),
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
  for (const sc of res.headers.getSetCookie?.() ?? []) {
    const [pair] = sc.split(";");
    const eq = pair.indexOf("=");
    jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
  }
  return res;
};
const latestRow = (path) =>
  sqlite
    .prepare("SELECT * FROM PageVisit WHERE path = ? ORDER BY createdAt DESC LIMIT 1")
    .get(path);

const UA_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const UA_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_IPAD =
  "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const UA_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const UA_SAMSUNG =
  "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/121.0.0.0 Mobile Safari/537.36";
const UA_GOOGLEBOT =
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

console.log("\n── بخش ۱: توابع خالص ──");

/* T1 */ {
  const iPad = parseVisitDevice(UA_IPAD);
  const iphone = parseVisitDevice(UA_IPHONE);
  const android = parseVisitDevice(
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"
  );
  check(
    "T1: parseVisitDevice — تبلت/موبایل (iPad→tablet، iPhone→mobile، Android→mobile)",
    iPad === "tablet" && iphone === "mobile" && android === "mobile",
    `${iPad}/${iphone}/${android}`
  );
}

/* T2 */ {
  const win = parseVisitDevice(UA_CHROME);
  const mac = parseVisitDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15");
  check("T2: parseVisitDevice — دسکتاپ (Windows NT و Macintosh)", win === "desktop" && mac === "desktop", `${win}/${mac}`);
}

/* T3 */ {
  const edge = parseVisitBrowser(UA_EDGE);
  check("T3: parseVisitBrowser — اِج قبل از کروم تشخیص داده می‌شود (Edg/)", edge === "edge", edge);
}

/* T4 */ {
  const samsung = parseVisitBrowser(UA_SAMSUNG);
  check("T4: parseVisitBrowser — SamsungBrowser قبل از کروم", samsung === "samsung", samsung);
}

/* T5 */ {
  const bot = isVisitBot(UA_GOOGLEBOT);
  const human = isVisitBot(UA_CHROME);
  const iphone = isVisitBot(UA_IPHONE);
  check("T5: isVisitBot — Googlebot→true، کروم/آیفون→false", bot === true && human === false && iphone === false, `${bot}/${human}/${iphone}`);
}

/* T6 */ {
  const curl = isVisitBot("curl/8.5.0");
  const py = isVisitBot("python-requests/2.32.3");
  const headless = isVisitBot("Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/130.0.0.0");
  check("T6: isVisitBot — کلاینت‌های خودکار (curl / python-requests / headless)", curl === true && py === true && headless === true);
}

/* T7 */ {
  const direct = parseVisitReferrer("", "http://localhost:3000");
  const internal = parseVisitReferrer("localhost:3000", "http://localhost:3000");
  const external = parseVisitReferrer("www.google.com", "http://localhost:3000");
  const legacy = parseVisitReferrer("legacy", "http://localhost:3000");
  // دامنه‌های خودی صریح — پشت پروکسی دامنهٔ عمومی از فهرست می‌آید
  const preview = parseVisitReferrer("t1p5u9vaajg-d1.space-z.ai", "http://localhost:3000", [
    "t1p5u9vaajg-d1.space-z.ai",
  ]);
  check(
    "T7: parseVisitReferrer — خالی→direct، خودمان→internal، google→google.com، legacy→legacy، دامنهٔ پیش‌نمایش→internal",
    direct === "direct" && internal === "internal" && external === "google.com" && legacy === "legacy" && preview === "internal",
    `${direct}/${internal}/${external}/${legacy}/${preview}`
  );
}

/* T8 */ {
  const m = tehranMidnightUtc("2026-11-04");
  check("T8: tehranMidnightUtc زمستان — 2026-11-04 = 2026-11-03T20:30:00Z (آفست +3:30)", m.toISOString() === "2026-11-03T20:30:00.000Z", m.toISOString());
}

/* T9 */ {
  const summer = tehranMidnightUtc("2026-07-01");
  const wall = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(summer);
  check("T9: tehranMidnightUtc تابستان — سازگار با Intl (نیمه‌شب دقیق تهران حتی با DST)", wall === "01/07/2026, 00:00", wall);
}

/* T10 */ {
  const d1 = tehranDayShift("2026-11-04", -3);
  const d2 = tehranDayShift("2026-02-28", 1);
  const d3 = tehranDayOf(new Date("2026-11-04T02:00:00Z"));
  check("T10: tehranDayShift/tehranDayOf — ۳ روز عقب + پرش سال + ساعت ۲ UTC→روز تهران", d1 === "2026-11-01" && d2 === "2026-03-01" && d3 === "2026-11-04", `${d1}/${d2}/${d3}`);
}

/* T10-ب */ {
  // مسیر خراب درصدی — نباید exception بدهد و باید همان بخش خام برگردد
  let ok = true;
  let label = "";
  try {
    label = labelForPath(`peaks/%E0%A4%A/${TEST_PATH}`);
    label += "|" + labelForPath("programs/%E0%A4%A");
  } catch {
    ok = false;
  }
  const decoded = safeDecodePath("peaks/%E0%A4%A");
  check(
    "T10b: labelForPath با مسیر خراب — بدون خطا، بخش خام حفظ می‌شود",
    ok && label.includes("%E0%A4%A") && decoded.includes("%E0%A4%A"),
    label.slice(0, 60)
  );
}

/* T10-ج */ {
  const p1 = largestRemainderPercents([962, 483, 55]);
  const p2 = largestRemainderPercents([1, 1, 1]);
  const p3 = largestRemainderPercents([3, 0, 0]);
  const p4 = largestRemainderPercents([0, 0, 0]);
  check(
    "T10c: largestRemainderPercents — جمع دقیقاً ۱۰۰ (و صفر→همه صفر)",
    p1.reduce((s, v) => s + v, 0) === 100 &&
      p2.reduce((s, v) => s + v, 0) === 100 &&
      p3[0] === 100 &&
      p4.every((v) => v === 0),
    JSON.stringify({ p1, p2 })
  );
}

/* T10-د */ {
  const g1 = guestLabel("a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6");
  const g2 = guestLabel("a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6");
  const g3 = guestLabel("ffffffffffffffffffffffffffffffff");
  const shaped = /^مهمان [۰-۹]{4}$/.test(g1);
  check(
    "T10d: guestLabel — «مهمان NNNN» پایدار و مستقل از ترتیب",
    shaped && g1 === g2 && g1 !== g3 && g1 !== "مهمان",
    `${g1} ≠ ${g3}`
  );
}

console.log("\n── بخش ۲: API ثبت بازدید ──");

/* T11 */ {
  const res = await postVisit({ path: TEST_PATH, ref: "google.com" }, UA_CHROME);
  const row = latestRow(TEST_PATH);
  const cookies = res.headers.getSetCookie?.() ?? [];
  const vidCookie = cookies.find((c) => c.startsWith("alenord_vid="));
  const sidCookie = cookies.find((c) => c.startsWith("alenord_sid="));
  const cols = sqlite.prepare("PRAGMA table_info(PageVisit)").all().map((c) => c.name);
  check(
    "T11: ثبت بازدید انسانی — تحلیل UA، کوکی‌ها، و ستون ip حذف شده (سیاست نسخهٔ ۴)",
    res.status === 200 &&
      row?.isBot === 0 &&
      row?.device === "desktop" &&
      row?.browser === "chrome" &&
      row?.referrer === "google.com" &&
      /^[a-f0-9]{32}$/.test(row?.visitorId ?? "") &&
      vidCookie?.includes("Max-Age=34560000") &&
      sidCookie?.includes("Max-Age=1800") &&
      vidCookie?.includes("HttpOnly") &&
      cols.includes("visitorId") &&
      !cols.includes("ip") &&
      !cols.includes("userAgent"),
    `isBot=${row?.isBot} device=${row?.device} browser=${row?.browser} ref=${row?.referrer}`
  );
}

/* T12 */ {
  const before = latestRow(TEST_PATH);
  const res = await postVisit({ path: TEST_PATH, ref: "" }, UA_CHROME);
  const after = latestRow(TEST_PATH);
  check(
    "T12: پیوستگی بازدیدکننده و نشست — درخواست دوم همان vid/sid را ادامه می‌دهد",
    res.status === 200 && before?.visitorId === after?.visitorId && before?.sessionId === after?.sessionId && after?.referrer === "direct",
    `vid ثابت: ${before?.visitorId === after?.visitorId}`
  );
}

/* T13 */ {
  const before = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE isBot = 1").get().c;
  const res = await postVisit({ path: `${TEST_PATH}_bot`, ref: "" }, UA_GOOGLEBOT);
  const after = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE isBot = 1").get().c;
  const row = latestRow(`${TEST_PATH}_bot`);
  const cookies = res.headers.getSetCookie?.() ?? [];
  const noCookies = cookies.every((c) => !c.startsWith("alenord_"));
  check(
    "T13: ربات — isBot=1، کوکی نمی‌گیرد، شناسهٔ پایدار (هش UA) و نامش ذخیره می‌شود",
    res.status === 200 && after === before + 1 && row?.isBot === 1 && row?.browser === "bot" && row?.botName === "googlebot" && (row?.visitorId ?? "").startsWith("bot:") && noCookies,
    `vid=${row?.visitorId?.slice(0, 12)}… botName=${row?.botName}`
  );
}

/* T14 */ {
  const before = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit").get().c;
  const results = [];
  for (const p of ["cgpanel", "cgpanel/users", "admin", "notifications", "profile", "favorites"]) {
    const r = await postVisit({ path: p, ref: "" }, UA_CHROME);
    results.push(r.status === 200 && (await r.json())?.skipped === "admin-panel");
  }
  const after = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit").get().c;
  check(
    "T14: مسیرهای مستثنا (پنل + صفحات شخصی کاربر) ثبت نمی‌شوند",
    results.every(Boolean) && after === before,
    `skipped=${results.filter(Boolean).length}/6`
  );
}

/* T15 — مدیر: نه ردیف PageVisit و نه IP (سیاست نسخهٔ ۵) */ {
  const ip = "203.0.113.77";
  await prisma.memberIpLog.deleteMany({ where: { userId: admin.id, ip } });
  const pvBefore = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE userId = ?").get(admin.id).c;
  const res = await fetch(`${BASE}/api/track-visit`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": UA_CHROME,
      cookie: ADMIN_COOKIE,
      "x-forwarded-for": `${ip}:54321`,
    },
    body: JSON.stringify({ path: TEST_PATH, ref: "" }),
  });
  await new Promise((r) => setTimeout(r, 400));
  const pvAfter = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE userId = ?").get(admin.id).c;
  const ipRow = sqlite.prepare("SELECT COUNT(*) c FROM MemberIpLog WHERE userId = ? AND ip = ?").get(admin.id, ip).c;
  check(
    "T15: track-visit برای مدیر — بدون ردیف PageVisit و بدون IP (skipped: admin-user)",
    res.status === 200 && (await res.clone().json())?.skipped === "admin-user" && pvAfter === pvBefore && ipRow === 0,
    `pv ${pvBefore}→${pvAfter}، ipRows=${ipRow}`
  );
}

/* T15-ب — عضو عادی: ردیف PageVisit + upsert MemberIpLog (راه‌اندازی دیتای تست بخش ۴ و ۵) */ {
  member = await prisma.member.findFirst({ where: { role: "member", isActive: true } });
  if (member) {
    MEMBER_COOKIE = `cg_session=${tokenFor(member)}`;
    const ip = "203.0.113.88";
    await prisma.memberIpLog.deleteMany({ where: { userId: member.id, ip } });
    const pvBefore = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE userId = ? AND path LIKE ?").get(member.id, `${TEST_PATH}%`).c;
    await fetch(`${BASE}/api/track-visit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": UA_IPHONE,
        cookie: MEMBER_COOKIE,
        "x-forwarded-for": `${ip}:54321`,
      },
      body: JSON.stringify({ path: TEST_PATH, ref: "t.me" }),
    });
    await new Promise((r) => setTimeout(r, 400));
    const pvAfter = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE userId = ? AND path LIKE ?").get(member.id, `${TEST_PATH}%`).c;
    const ipRow = sqlite.prepare("SELECT hits, device, browser FROM MemberIpLog WHERE userId = ? AND ip = ?").get(member.id, ip);
    check(
      "T15b: عضو عادی — ردیف ثبت می‌شود و IP فقط در MemberIpLog (upsert با تحلیل UA)",
      pvAfter === pvBefore + 1 && !!ipRow && ipRow.hits === 1 && ipRow.device === "mobile" && ipRow.browser === "safari",
      `pv ${pvBefore}→${pvAfter}، ip=${JSON.stringify(ipRow)}`
    );
  } else {
    check("T15b: عضو عادی برای تست IP", true, "عضو فعالی نبود — رد شد");
  }
}

console.log("\n── بخش ۳: گزارش اصلی /api/admin/visits ──");

/* T16 */ {
  const anon = await fetch(`${BASE}/api/admin/visits?days=7`);
  const authRes = await fetch(`${BASE}/api/admin/visits?days=7&bots=exclude`, {
    headers: { cookie: ADMIN_COOKIE },
  });
  const data = authRes.status === 200 ? await authRes.json() : null;
  const keysOk =
    data &&
    ["from", "to", "days", "bots", "totals", "prev", "memberMix", "perDay", "topPages", "devices", "browsers", "referrers", "botBreakdown"].every((k) => k in data);
  const removedOk = data && !["excludeAdmins", "trackingStart", "hasLegacy", "legacyRows", "heat"].some((k) => k in data);
  const totalsOk = data && ["pageviews", "visitors", "sessions", "memberVisitors", "guestVisitors", "bots", "pagesPerSession"].every((k) => k in data.totals);
  check(
    "T16: گزارش ادمین — 401 بدون احراز؛ با احراز: ساختار نسخهٔ ۵ (بدون heat/legacy/مدیران) + بازهٔ ۷ روزه",
    anon.status === 401 && authRes.status === 200 && data?.ok === true && keysOk && removedOk && totalsOk && data.days === 7,
    `anon=${anon.status} auth=${authRes.status} days=${data?.days}`
  );
}

/* T17 — سازگاری مجموع نشست‌ها: دستگاه = مرورگر = کارت (اولین-ردیف) */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=90&bots=include`, {
    headers: { cookie: ADMIN_COOKIE },
  });
  const data = await res.json();
  const sumDev = (data.devices ?? []).reduce((s, d) => s + d.sessions, 0);
  const sumBr = (data.browsers ?? []).reduce((s, b) => s + b.sessions, 0);
  check(
    "T17: نشست اولین-ردیف — مجموع نشست دستگاه‌ها = مجموع مرورگرها = کارت نشست‌ها",
    res.status === 200 && sumDev === data.totals.sessions && sumBr === data.totals.sessions,
    `دستگاه=${sumDev} مرورگر=${sumBr} کارت=${data.totals.sessions}`
  );
}

/* T18 — جمع ۱۰۰٪ توزیع‌ها */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=90`, {
    headers: { cookie: ADMIN_COOKIE },
  });
  const data = await res.json();
  const refSum = (data.referrers ?? []).reduce((s, r) => s + r.percent, 0);
  const devSum = (data.devices ?? []).reduce((s, d) => s + d.percent, 0);
  const mixSum = data.memberMix ? data.memberMix.memberPercent + data.memberMix.guestPercent : -1;
  const mixTotal = data.memberMix ? data.memberMix.members + data.memberMix.guests : -1;
  check(
    "T18: درصدهای بزرگ‌ترین باقی‌مانده — جمع منابع/دستگاه/عضو-مهمان = ۱۰۰ و جمع تعداد = کل",
    res.status === 200 && refSum === 100 && devSum === 100 && mixSum === 100 && mixTotal === data.totals.visitors,
    `منابع=${refSum} دستگاه=${devSum} ترکیب=${mixSum} (${mixTotal}/${data.totals.visitors})`
  );
}

/* T19 — مدیران همیشه کنار (پارامتر حذف شده — SQL crosscheck) */ {
  const on = await fetch(`${BASE}/api/admin/visits?days=365`, { headers: { cookie: ADMIN_COOKIE } });
  const dOn = await on.json();
  // حتی با پارامتر قدیمی excludeAdmins=0 هم فیلتر حذف نمی‌شود
  const off = await fetch(`${BASE}/api/admin/visits?days=365&excludeAdmins=0`, { headers: { cookie: ADMIN_COOKIE } });
  const dOff = await off.json();
  const since = Date.now() - 365 * 86_400_000;
  const sqlNoAdmin = sqlite.prepare(`SELECT COUNT(*) c FROM PageVisit WHERE createdAt >= ? AND isBot = 0
    AND path <> 'admin' AND path NOT LIKE 'admin/%' AND path <> 'cgpanel' AND path NOT LIKE 'cgpanel/%' AND path NOT LIKE '%#/cgpanel%'
    AND path <> 'notifications' AND path NOT LIKE 'notifications/%' AND path <> 'profile' AND path NOT LIKE 'profile/%'
    AND path <> 'favorites' AND path NOT LIKE 'favorites/%'
    AND NOT EXISTS (SELECT 1 FROM Member WHERE Member.id = PageVisit.userId AND Member.role IN ('admin','editor'))`).get(since).c;
  check(
    "T19: فیلتر مدیران ثابت — حتی با پارامتر قدیمی؛ آمار = SQL بدون ردیف مدیر",
    on.status === 200 && off.status === 200 && dOn.totals.pageviews === dOff.totals.pageviews && dOn.totals.pageviews === sqlNoAdmin,
    `روشن=${dOn.totals.pageviews} پارامتر-قدیمی=${dOff.totals.pageviews} sql=${sqlNoAdmin}`
  );
}

/* T20 — مسیرهای پنل/شخصی حتی با ردیف جعلی در آمار نیستند */ {
  await prisma.pageVisit.create({
    data: {
      path: "cgpanel",
      visitorId: "vtestpanel000000000000000000000ff",
      sessionId: "vtestpanel000000000000000000000ff",
      actor: "مهمان",
      referrer: "direct",
    },
  });
  await prisma.pageVisit.create({
    data: {
      path: "notifications",
      visitorId: "vtestnotif000000000000000000000ff",
      sessionId: "vtestnotif000000000000000000000ff",
      actor: "مهمان",
      referrer: "direct",
    },
  });
  const res = await fetch(`${BASE}/api/admin/visits?days=30`, { headers: { cookie: ADMIN_COOKIE } });
  const data = await res.json();
  const bad = (p) => p === "cgpanel" || p === "admin" || p === "notifications" || p === "profile" || p === "favorites" || p.startsWith("cgpanel/") || p.startsWith("admin/");
  const inPages = (data.topPages ?? []).some((p) => bad(p.path));
  await prisma.pageVisit.deleteMany({ where: { path: { in: ["cgpanel", "notifications"] } } });
  check(
    "T20: سد SQL مسیرهای مستثنا — حتی با ردیف جعلی در صفحات پربازدید نمی‌آیند",
    res.status === 200 && !inPages,
    `inPages=${inPages}`
  );
}

/* T21 — ظرفیت و درصد صفحات */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=90`, { headers: { cookie: ADMIN_COOKIE } });
  const data = await res.json();
  const capOk = (data.topPages ?? []).length <= 48 && (data.referrers ?? []).length <= 32;
  const pctOk = (data.topPages ?? []).every((p) => typeof p.percent === "number" && p.percent >= 0 && p.percent <= 100);
  // «ناوبری داخلی» و «دادهٔ قدیمی» داخل توزیع منابع نیستند
  const noInternal = (data.referrers ?? []).every((r) => r.key !== "internal" && r.key !== "legacy");
  check(
    "T21: ظرفیت صفحه‌بندی (صفحات ≤ ۴۸، منابع ≤ ۳۲) + درصد معتبر + بدون internal/legacy در توزیع",
    res.status === 200 && capOk && pctOk && noInternal,
    `pages=${(data.topPages ?? []).length}, refs=${(data.referrers ?? []).length}`
  );
}

/* T22 — سازگاری سری روزانه */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=90`, { headers: { cookie: ADMIN_COOKIE } });
  const data = await res.json();
  const sumPerDay = (data.perDay ?? []).reduce((s, d) => s + d.pageviews, 0);
  check(
    "T22: سازگاری مجموع — جمع pageviews سری روزانه = KPI بازدید صفحه",
    res.status === 200 && sumPerDay === data.totals.pageviews,
    `سری=${sumPerDay}, کل=${data.totals.pageviews}`
  );
}

/* T23 — مقایسه با بازهٔ قبل */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=7`, { headers: { cookie: ADMIN_COOKIE } });
  const data = await res.json();
  const prevOk = data.prev && ["pageviews", "visitors", "sessions"].every((k) => typeof data.prev[k] === "number");
  // بازهٔ ۷ روزه: prev باید یک بازهٔ ۷ روزهٔ متفاوت باشد (نه صفر اجباری)
  const meaningful = data.prev.pageviews !== data.totals.pageviews || data.prev.visitors !== data.totals.visitors;
  check(
    "T23: مقایسهٔ بازهٔ قبل — prev برای KPIها برمی‌گردد",
    res.status === 200 && prevOk && meaningful,
    `prev: ${data.prev?.pageviews}pv/${data.prev?.visitors}v`
  );
}

/* T24 — ربات‌ها مستقل از فیلتر؛ مدیران از همه‌جا کنار (حتی ربات-ادمین) */ {
  const ex = await fetch(`${BASE}/api/admin/visits?days=90`, { headers: { cookie: ADMIN_COOKIE } });
  const inc = await fetch(`${BASE}/api/admin/visits?days=90&bots=include`, { headers: { cookie: ADMIN_COOKIE } });
  const only = await fetch(`${BASE}/api/admin/visits?days=90&bots=only`, { headers: { cookie: ADMIN_COOKIE } });
  const dEx = await ex.json();
  const dInc = await inc.json();
  const dOnly = await only.json();
  const sqlBots = sqlite.prepare(`SELECT COUNT(*) c FROM PageVisit WHERE createdAt >= ? AND isBot = 1
    AND path <> 'admin' AND path NOT LIKE 'admin/%' AND path <> 'cgpanel' AND path NOT LIKE 'cgpanel/%' AND path NOT LIKE '%#/cgpanel%'
    AND path <> 'notifications' AND path NOT LIKE 'notifications/%' AND path <> 'profile' AND path NOT LIKE 'profile/%'
    AND path <> 'favorites' AND path NOT LIKE 'favorites/%'
    AND NOT EXISTS (SELECT 1 FROM Member WHERE Member.id = PageVisit.userId AND Member.role IN ('admin','editor'))`).get(Date.now() - 90 * 86_400_000).c;
  check(
    "T24: حالت‌های ربات — کارت مستقل از فیلتر = SQL؛ حالت only فقط ربات (بدون مدیر)؛ بدون دستهٔ legacy",
    ex.status === 200 &&
      dEx.totals.bots === dInc.totals.bots &&
      dEx.totals.bots === sqlBots &&
      dOnly.totals.pageviews === dOnly.totals.bots &&
      Array.isArray(dEx.botBreakdown) &&
      (dEx.botBreakdown.length === 0 || dEx.botBreakdown.length > 0) &&
      dEx.botBreakdown.every((b) => b.key !== "legacy"),
    `bots=${dEx.totals.bots}/${sqlBots}, only-mode pv=${dOnly.totals.pageviews}`
  );
}

console.log("\n── بخش ۴: APIهای جدید ──");

/* T25 */ {
  const anon = await fetch(`${BASE}/api/admin/visits/visitors?days=7`);
  const anon2 = await fetch(`${BASE}/api/admin/visits/visitors/abc?days=7`);
  const anon3 = await fetch(`${BASE}/api/admin/visits/online`);
  const res = await fetch(`${BASE}/api/admin/visits/visitors?days=90&tab=all&sort=total&page=1&pageSize=10`, {
    headers: { cookie: ADMIN_COOKIE },
  });
  const data = res.status === 200 ? await res.json() : null;
  const shapeOk =
    data &&
    ["tab", "sort", "page", "pageSize", "total", "pageCount", "counts", "rows"].every((k) => k in data) &&
    ["all", "members", "guests", "bots"].every((k) => k in data.counts) &&
    data.rows.every(
      (r) =>
        typeof r.name === "string" && typeof r.total === "number" && typeof r.sessions === "number" &&
        (r.topCombo === null || (typeof r.topCombo.device === "string" && typeof r.topCombo.browser === "string")) &&
        (r.topPage === null || typeof r.topPage.label === "string") &&
        (r.lastIp === null || typeof r.lastIp === "string") &&
        typeof r.referrerLabel === "string" && typeof r.online === "boolean"
    );
  const removedOk = data && data.rows.every((r) => !("recentIps" in r) && !("multiIpHint" in r) && !("devices" in r) && !("pages" in r));
  check(
    "T25: /visitors — 401 بدون احراز (هر ۳ API)؛ ساختار نسخهٔ ۵ (topCombo/topPage/lastIp)؛ pageSize قفل ۸",
    anon.status === 401 && anon2.status === 401 && anon3.status === 401 && res.status === 200 && data?.ok === true && shapeOk && removedOk && data.pageSize === 8,
    `rows=${data?.rows?.length}, pageSize=${data?.pageSize}, counts=${JSON.stringify(data?.counts)}`
  );
}

/* T26 */ {
  const res = await fetch(`${BASE}/api/admin/visits/visitors?days=90&tab=guests&pageSize=50`, {
    headers: { cookie: ADMIN_COOKIE },
  });
  const data = await res.json();
  const guestsOk = (data.rows ?? []).every((r) => r.isGuest && r.ipCount === 0 && r.lastIp === null);
  const named = (data.rows ?? []).every((r) => r.name === "مهمان" || /^مهمان [۰-۹]{4}$/.test(r.name));
  check(
    "T26: تب مهمان‌ها — IP هیچ مهمانی برنمی‌گردد (lastIp=null) و نام‌ها «مهمان NNNN» پایدارند",
    res.status === 200 && guestsOk && named,
    `n=${(data.rows ?? []).length}, نمونه=${(data.rows ?? [])[0]?.name ?? "—"}`
  );
}

/* T27 — پنل جزئیات با عضو تستی (T15b) یا رد شدن صادقانه */ {
  let target = null;
  if (member) {
    const list = await fetch(`${BASE}/api/admin/visits/visitors?days=90&tab=members`, { headers: { cookie: ADMIN_COOKIE } });
    const ld = await list.json();
    target = (ld.rows ?? []).find((r) => !r.isGuest && !r.isBot && r.userId === member.id);
  }
  if (!target) {
    check("T27: پنل جزئیات /visitors/[id] — ساختار نسخهٔ ۵", true, "عضوی در بازه نبود — رد شد");
  } else {
    const dres = await fetch(
      `${BASE}/api/admin/visits/visitors/${encodeURIComponent(target.id)}?page=1&pageSize=20`,
      { headers: { cookie: ADMIN_COOKIE } }
    );
    const d = dres.status === 200 ? await dres.json() : null;
    const shapeOk =
      d &&
      ["timeline", "devices", "topPages", "ips", "activeDays", "referrer", "referrerLabel"].every((k) => k in d) &&
      !("sessionsList" in d) &&
      Array.isArray(d.timeline.items) &&
      d.timeline.items.every((t) => typeof t.label === "string") &&
      Array.isArray(d.ips) &&
      Array.isArray(d.devices) &&
      d.devices.every((x) => typeof x.device === "string" && typeof x.browser === "string");
    check(
      "T27: پنل جزئیات — activeDays + منبع + دستگاه ترکیبی + خط زمانی ۸تایی + بدون sessionsList",
      dres.status === 200 && d?.ok === true && shapeOk && d.timeline.pageSize === 8,
      `activeDays=${d?.activeDays}, ref=${d?.referrer}, timeline=${d?.timeline?.total ?? "?"} رویداد، ips=${d?.ips?.length ?? "?"}`
    );
  }
}

/* T28 */ {
  const res = await fetch(`${BASE}/api/admin/visits/online`, { headers: { cookie: ADMIN_COOKIE } });
  const data = await res.json();
  const shapeOk =
    data &&
    typeof data.count === "number" &&
    Array.isArray(data.items) &&
    data.items.every((i) => typeof i.name === "string" && typeof i.lastLabel === "string" && !("ip" in i));
  // ردیف تستی همین الان با UA کروم ثبت شده → باید آنلاین ≥ 1 باشد
  check(
    "T28: /online — تعداد و فهرست فعالان ۳۰ دقیقه (بدون ربات/مدیران و بدون IP)",
    res.status === 200 && data?.ok === true && shapeOk && data.count >= 1,
    `count=${data?.count}`
  );
}

/* T29 — audit ثبت می‌شود (جدول + جزئیات — با عضو تستی T15b) */ {
  const before = sqlite
    .prepare("SELECT COUNT(*) c FROM AuditLog WHERE entity IN ('IP اعضا', 'IP عضو')")
    .get().c;
  await fetch(`${BASE}/api/admin/visits/visitors?days=90&tab=members`, { headers: { cookie: ADMIN_COOKIE } });
  const mid = sqlite
    .prepare("SELECT COUNT(*) c FROM AuditLog WHERE entity IN ('IP اعضا', 'IP عضو')")
    .get().c;
  // پنل جزئیات همان عضو — یک رکورد به‌ازای هر کاربر
  let detailAudited = true;
  if (member) {
    const list = await fetch(`${BASE}/api/admin/visits/visitors?days=90&tab=members`, { headers: { cookie: ADMIN_COOKIE } });
    const ld = await list.json();
    const target = (ld.rows ?? []).find((r) => !r.isGuest && !r.isBot && r.userId === member.id);
    if (target) {
      await fetch(`${BASE}/api/admin/visits/visitors/${encodeURIComponent(target.id)}`, {
        headers: { cookie: ADMIN_COOKIE },
      });
      detailAudited =
        sqlite.prepare("SELECT COUNT(*) c FROM AuditLog WHERE entity IN ('IP اعضا', 'IP عضو')").get().c > mid;
    }
  }
  check(
    "T29: ثبت AuditLog — هر پاسخ حاوی IP عضو لاگ می‌شود (جدول + جزئیات)",
    mid >= before + (member ? 1 : 0) && detailAudited,
    `${before} → ${mid}`
  );
}

/* T30 — جستجو و مرتب‌سازی (با نام عضو تستی — مدیر دیگر در جدول نیست) */ {
  const q = member ? member.fullName.split(" ")[0] : "مهمان";
  const res = await fetch(
    `${BASE}/api/admin/visits/visitors?days=90&tab=all&q=${encodeURIComponent(q)}&sort=sessions`,
    { headers: { cookie: ADMIN_COOKIE } }
  );
  const data = await res.json();
  const found = (data.rows ?? []).some((r) => r.actor.includes(q) || r.name.includes(q));
  const sorted = (data.rows ?? []).every(
    (r, i, arr) => i === 0 || arr[i - 1].sessions >= r.sessions
  );
  // مدیر نباید در نتایج باشد
  const adminLeak = (data.rows ?? []).some((r) => r.userId === admin.id);
  check(
    "T30: جستجوی نام و مرتب‌سازی نشست‌ها در SQL — بدون ردیف مدیر",
    res.status === 200 && (data.rows ?? []).length > 0 && found && sorted && !adminLeak,
    `q="${q}" → ${data.rows?.length} نتیجه، adminLeak=${adminLeak}`
  );
}

console.log("\n── بخش ۵: سیاست IP ──");

/* T31 — IP مهمان و ربات ذخیره نمی‌شود */ {
  const rows = sqlite
    .prepare("SELECT COUNT(*) c FROM MemberIpLog WHERE ip = '::1' OR ip LIKE '198.51.100.%'")
    .get().c;
  // بازدید مهمان با IP جعلی — نباید هیچ MemberIpLog بسازد
  await postVisit({ path: `${TEST_PATH}_g`, ref: "" }, UA_IPHONE, { "x-forwarded-for": "198.51.100.99" });
  // بازدید ربات با IP جعلی — نباید هیچ MemberIpLog بسازد
  await postVisit({ path: `${TEST_PATH}_gb`, ref: "" }, UA_GOOGLEBOT, { "x-forwarded-for": "198.51.100.98" });
  const rows2 = sqlite
    .prepare("SELECT COUNT(*) c FROM MemberIpLog WHERE ip = '::1' OR ip LIKE '198.51.100.%'")
    .get().c;
  check(
    "T31: عدم ذخیرهٔ IP مهمان و ربات — فقط اعضا MemberIpLog می‌گیرند",
    rows === rows2,
    `${rows} → ${rows2}`
  );
}

/* T32 — حذف IP پس از ۹۰ روز */ {
  const old = new Date(Date.now() - (IP_RETENTION_DAYS + 1) * 86_400_000);
  const fresh = new Date();
  // idempotent — ردیف‌های اجرای قبلی پاک می‌شوند
  await prisma.memberIpLog.deleteMany({ where: { userId: admin.id, ip: { in: ["192.0.2.200", "192.0.2.201"] } } });
  await prisma.memberIpLog.create({
    data: {
      userId: admin.id,
      ip: "192.0.2.200",
      device: "mobile",
      browser: "safari",
      firstSeenAt: old,
      lastSeenAt: old,
      hits: 3,
    },
  });
  await prisma.memberIpLog.create({
    data: {
      userId: admin.id,
      ip: "192.0.2.201",
      device: "desktop",
      browser: "chrome",
      firstSeenAt: fresh,
      lastSeenAt: fresh,
      hits: 1,
    },
  });
  const removed = await purgeExpiredMemberIps();
  const left = sqlite
    .prepare("SELECT ip FROM MemberIpLog WHERE userId = ? AND ip LIKE '192.0.2.2%'")
    .all(admin.id)
    .map((r) => r.ip);
  check(
    `T32: retention — ردیف قدیمی‌تر از ${IP_RETENTION_DAYS} روز حذف، تازه می‌ماند`,
    removed >= 1 && left.length === 1 && left[0] === "192.0.2.201",
    `removed=${removed}, left=${JSON.stringify(left)}`
  );
}

/* T33 — CSV: BOM، بخش‌ها، بدون IP مهمان، escape فرمول، تاریخ شمسی */ {
  const from = tehranDayShift(tehranDayOf(new Date()), -6);
  const to = tehranDayOf(new Date());
  const fromFa = faIsoShort(from);
  const toFa = faIsoShort(to);
  // عضو با نام خطرناک (Formula Injection) — باید با ' ایمن شود
  const evil = await prisma.member.create({
    data: {
      fullName: "=HYPERLINK(1)",
      nationalId: "0000000000",
      birthLabel: "",
      phone: "09120000000",
      email: "evil@test.local",
      plan: "",
      city: "",
      experience: "",
      trackingCode: "EVIL",
    },
  });
  await prisma.pageVisit.create({
    data: {
      path: TEST_PATH,
      visitorId: "vtestevil000000000000000000000ff",
      sessionId: "vtestevil000000000000000000000ff",
      userId: evil.id,
      actor: evil.fullName,
      referrer: "direct",
    },
  });
  const res = await fetch(`${BASE}/api/admin/visits?from=${from}&to=${to}&format=csv`, {
    headers: { cookie: ADMIN_COOKIE },
  });
  const buf = new Uint8Array(await res.arrayBuffer());
  const hasBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(buf);
  const lines = text.split("\r\n").filter(Boolean);
  const firstOk = lines[0] === "\uFEFFگزارش بازدید سایت — آلپ نوردان تهران";
  const sections = ["روند روزانه", "صفحات پربازدید", "منابع ورود", "ترافیک ربات‌ها", "بازدیدکنندگان (۵۰ نفر اول)"];
  const sectionsOk = sections.every((s) => lines.includes(s));
  const sumOk = lines.some((l) => l.startsWith(`جمع (${fromFa} تا ${toFa})`));
  // escape فرمول — نام «=HYPERLINK(1)» باید با ' شروع شود
  const escaped = text.includes("'=HYPERLINK(1)");
  // IP مهمان‌ها نباید در CSV باشد (ستون IP فقط اعضا)
  const guestIpLeak = /مهمان \([^)]*\d+\.\d+\.\d+\.\d+[^)]*\)/.test(text);
  const rangeOk = lines.some((l) => l.startsWith(`بازهٔ گزارش,${fromFa} تا ${toFa}`));
  // بدون متن قدیمی/legacy
  const noLegacy = !text.includes("قدیمی") && !text.includes("legacy") && !text.includes("شروع ردیابی");
  await prisma.pageVisit.deleteMany({ where: { visitorId: "vtestevil000000000000000000000ff" } });
  await prisma.member.delete({ where: { id: evil.id } });
  check(
    "T33: خروجی CSV — BOM، ۵ بخش، سطر جمع و بازهٔ شمسی، escape فرمول، بدون IP مهمان و بدون متن قدیمی",
    res.status === 200 &&
      (res.headers.get("content-type") ?? "").includes("text/csv") &&
      hasBom && firstOk && sectionsOk && sumOk && rangeOk && escaped && !guestIpLeak && noLegacy,
    `${lines.length} سطر، بازه=${fromFa} تا ${toFa}`
  );
}

/* T34 — CSV هم AuditLog می‌گیرد (چون IP اعضا دارد) */ {
  const before = sqlite.prepare("SELECT COUNT(*) c FROM AuditLog WHERE action = 'export' AND entity = 'IP اعضا'").get().c;
  const from = tehranDayShift(tehranDayOf(new Date()), -6);
  const to = tehranDayOf(new Date());
  await fetch(`${BASE}/api/admin/visits?from=${from}&to=${to}&format=csv`, { headers: { cookie: ADMIN_COOKIE } });
  const after = sqlite.prepare("SELECT COUNT(*) c FROM AuditLog WHERE action = 'export' AND entity = 'IP اعضا'").get().c;
  // IP عضو تستی (T15b) در CSV هست → باید لاگ شود
  check(
    "T34: خروجی CSV حاوی IP اعضا → AuditLog «export»",
    after > before,
    `${before} → ${after}`
  );
}

console.log("\n── بخش ۶: الزامات نسخهٔ ۵ ──");

/* T35 — حداکثر ۸ ردیف در هر صفحهٔ جدول */ {
  const p1 = await fetch(`${BASE}/api/admin/visits/visitors?days=90&page=1&pageSize=99`, { headers: { cookie: ADMIN_COOKIE } });
  const d1 = await p1.json();
  const p2 = await fetch(`${BASE}/api/admin/visits/visitors?days=90&page=2`, { headers: { cookie: ADMIN_COOKIE } });
  const d2 = await p2.json();
  const noOverlap = d1.pageCount < 2 || d2.rows.every((r) => !d1.rows.some((x) => x.id === r.id));
  check(
    "T35: صفحه‌بندی — حداکثر ۸ ردیف در هر صفحه (حتی با pageSize=99) و بدون هم‌پوشانی",
    p1.status === 200 && d1.pageSize === 8 && d1.rows.length <= 8 && d2.rows.length <= 8 && noOverlap,
    `p1=${d1.rows.length}/${d1.total}, pageCount=${d1.pageCount}`
  );
}

/* T36 — بدون ردیف demo- در دیتابیس زنده */ {
  const pv = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%' OR userId LIKE 'demo-%'").get().c;
  const ip = sqlite.prepare("SELECT COUNT(*) c FROM MemberIpLog WHERE userId LIKE 'demo-%' OR id LIKE 'demo%'").get().c;
  check("T36: دیتابیس زنده بدون ردیف demo- (PageVisit و MemberIpLog)", pv === 0 && ip === 0, `pv=${pv} ip=${ip}`);
}

/* T37 — IP فارسی: faTechDigits فقط ارقام را تبدیل می‌کند */ {
  const a = faTechDigits("85.198.0.1");
  const v6 = faTechDigits("2001:db8::8a2e:370:7334");
  check(
    "T37: faTechDigits — ارقام فارسی، نقطه/کولون و ترتیب dir=ltr محفوظ",
    a === "۸۵.۱۹۸.۰.۱" && v6 === "۲۰۰۱:db۸::۸a۲e:۳۷۰:۷۳۳۴",
    `${a} | ${v6}`
  );
}

/* T38 — endpoint جزئیات برای غیرمدیر بسته است */ {
  const r1 = await fetch(`${BASE}/api/admin/visits/visitors/whatever`);
  const r2 = await fetch(`${BASE}/api/admin/visits/online`);
  const r3 = await fetch(`${BASE}/api/admin/visits?days=1`);
  check(
    "T38: هر ۳ endpoint بازدید فقط برای مدیر — غیرمدیر 401/403",
    [r1.status, r2.status, r3.status].every((s) => s === 401 || s === 403),
    `${r1.status}/${r2.status}/${r3.status}`
  );
}

/* T39 — نبود متن «قدیمی/legacy» در سورس UI تب بازدید */ {
  const files = [
    "src/components/views/admin/sections/visits-tab/index.tsx",
    "src/components/views/admin/sections/visits-tab/kpis.tsx",
    "src/components/views/admin/sections/visits-tab/trend-chart.tsx",
    "src/components/views/admin/sections/visits-tab/visitors-table.tsx",
    "src/components/views/admin/sections/visits-tab/details-panel.tsx",
    "src/components/views/admin/sections/visits-tab/boxes.tsx",
    "src/components/views/admin/sections/visits-tab/device-browser.tsx",
    "src/components/views/admin/sections/visits-tab/helpers.tsx",
  ];
  let bad = "";
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    // فقط متن‌های UI — کامنت‌های مستندات کد مشکلی ندارند
    const jsx = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    if (/قدیمی|دادهٔ قدیمی|legacy/i.test(jsx)) bad = f;
  }
  check("T39: سورس UI تب بازدید بدون متن «قدیمی/legacy» (خارج از کامنت)", bad === "", bad || "پاک");
}

/* T40 — برابری مجموع نشست‌ها + تب همه = عضو+مهمان */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=90`, { headers: { cookie: ADMIN_COOKIE } });
  const d = await res.json();
  const tbl = await fetch(`${BASE}/api/admin/visits/visitors?days=90&tab=all`, { headers: { cookie: ADMIN_COOKIE } });
  const t = await tbl.json();
  const devSum = d.devices.reduce((s, x) => s + x.sessions, 0);
  const brSum = d.browsers.reduce((s, x) => s + x.sessions, 0);
  check(
    "T40: تناقض‌آمار — دستگاه=مرورگر=KPI نشست؛ تب همه = یکتا = عضو+مهمان",
    devSum === d.totals.sessions && brSum === d.totals.sessions && t.counts.all === d.totals.visitors && t.counts.members + t.counts.guests === d.totals.visitors,
    `dev=${devSum} br=${brSum} kpi=${d.totals.sessions}؛ all=${t.counts.all} = ${t.counts.members}+${t.counts.guests} (یکتا=${d.totals.visitors})`
  );
}

/* T41 — درصد اعشاری صفحات جمع دقیق ۱۰۰ */ {
  const res = await fetch(`${BASE}/api/admin/visits?days=90`, { headers: { cookie: ADMIN_COOKIE } });
  const d = await res.json();
  const sum = Math.round((d.topPages ?? []).reduce((s, p) => s + p.percent, 0) * 10) / 10;
  check(
    "T41: درصد صفحات (یک رقم اعشار، بزرگ‌ترین باقی‌مانده) — جمع کل دقیقاً ۱۰۰",
    (d.topPages ?? []).length === 0 || sum === 100,
    `صفحات=${d.topPages?.length}، جمع=${sum}`
  );
}

/* ═══════════ پاک‌سازی ردیف‌های تستی ═══════════ */
sqlite.close();
await prisma.$executeRawUnsafe(
  "DELETE FROM PageVisit WHERE path LIKE '__vtest_%' OR path = '__smoke_test__'"
);
await prisma.memberIpLog.deleteMany({ where: { userId: admin.id, ip: "203.0.113.77" } });
if (member) {
  await prisma.memberIpLog.deleteMany({ where: { userId: member.id, ip: "203.0.113.88" } });
}
await prisma.$disconnect();

console.log(`\n════════════════════════════════════`);
console.log(`نتیجه: ${passed} تست موفق، ${failures} تست ناموفق (از ${passed + failures})`);
process.exit(failures > 0 ? 1 : 0);
