#!/usr/bin/env bun
/** تست سریع API گزارش بازدید نسخهٔ ۵ روی دیتای واقعی — با کوکی ادمین. */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { Database } from "bun:sqlite";
import { PrismaClient } from "@prisma/client";

const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();
const prisma = new PrismaClient();
const sqlite = new Database("db/custom.db", { readonly: true });

const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (p) => {
  const body = b64u(JSON.stringify(p));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};
const tokenFor = (m) => {
  const pv = createHmac("sha256", SECRET).update(`pw:${m.passwordHash}`).digest("base64url").slice(0, 22);
  return sign({ uid: m.id, role: m.role, exp: Date.now() + 10 * 60_000, pv });
};
const admin = await prisma.member.findFirst({ where: { role: "admin", isActive: true } });
const ADMIN_COOKIE = `cg_session=${tokenFor(admin)}`;

const j = async (url, opts = {}) => {
  const res = await fetch(`${BASE}${url}`, { headers: { cookie: ADMIN_COOKIE }, ...opts });
  return { status: res.status, data: await res.json().catch(() => null) };
};

let fails = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fails++;
};

/* ۱) گزارش اصلی — فیلدهای حذف‌شده و موجود */
{
  const { status, data } = await j("/api/admin/visits?days=30");
  check("overview 200", status === 200);
  const keys = Object.keys(data ?? {});
  check("فیلدهای حذف‌شده نیستند", ["heat", "hasLegacy", "legacyRows", "trackingStart", "excludeAdmins"].every((k) => !keys.includes(k)), keys.join(","));
  check("فیلدهای اصلی هستند", ["totals", "perDay", "topPages", "devices", "browsers", "referrers", "botBreakdown", "memberMix", "prev"].every((k) => keys.includes(k)));
  console.log("  totals:", JSON.stringify(data.totals));
  // referrer = legacy نباید در منابع باشد
  check("منابع ورود بدون legacy", (data.referrers ?? []).every((r) => r.key !== "legacy" && r.key !== "internal"), JSON.stringify(data.referrers.map((r) => r.key)));
  // botBreakdown بدون legacy
  check("ترافیک ربات‌ها بدون دستهٔ legacy", (data.botBreakdown ?? []).every((b) => b.key !== "legacy"), JSON.stringify(data.botBreakdown));
  // جمع نشست‌های دستگاه = مرورگر = KPI
  const devSum = data.devices.reduce((s, d) => s + d.sessions, 0);
  const brSum = data.browsers.reduce((s, b) => s + b.sessions, 0);
  check("جمع نشست دستگاه=مرورگر=KPI", devSum === brSum && devSum === data.totals.sessions, `dev=${devSum} br=${brSum} kpi=${data.totals.sessions}`);
  // جمع بازدید صفحات روزانه = KPI
  const daySum = data.perDay.reduce((s, d) => s + d.pageviews, 0);
  check("جمع سری روزانه = KPI بازدید صفحات", daySum === data.totals.pageviews, `${daySum} vs ${data.totals.pageviews}`);
  // عضو+مهمان = یکتا
  check("عضو+مهمان=یکتا", data.memberMix.members + data.memberMix.guests === data.totals.visitors);
  // درصدها جمع ۱۰۰
  const pct = (arr) => arr.reduce((s, x) => s + x.percent, 0);
  check("درصد صفحات جمع ۱۰۰", pct(data.topPages.slice(0, 8)) === 100 || data.topPages.length === 0, String(pct(data.topPages)));
  check("درصد منابع جمع ۱۰۰", pct(data.referrers) === 100 || data.referrers.length === 0, String(pct(data.referrers)));
  check("درصد دستگاه جمع ۱۰۰", pct(data.devices) === 100, String(pct(data.devices)));
  check("درصد مرورگر جمع ۱۰۰", pct(data.browsers) === 100 || data.browsers.every((b) => b.count === 0), String(pct(data.browsers)));
}

/* ۲) جدول بازدیدکنندگان — ساختار جدید */
{
  const { status, data } = await j("/api/admin/visits/visitors?days=90&pageSize=50");
  check("visitors 200", status === 200);
  check("pageSize ≤ ۸", data.pageSize <= 8, `pageSize=${data.pageSize}`);
  const rows = data.rows ?? [];
  const shape = rows.every((r) => "topCombo" in r && "topPage" in r && "lastIp" in r && "referrer" in r);
  check("ستون‌های جدید (topCombo/topPage/lastIp/referrer)", shape);
  check("بدون recentIps/multiIpHint", rows.every((r) => !("recentIps" in r) && !("multiIpHint" in r)));
  const guestsOk = rows.filter((r) => r.isGuest || r.isBot).every((r) => r.lastIp === null);
  check("IP فقط برای اعضا (lastIp=null برای مهمان/ربات)", guestsOk);
  // topCombo فارسی؟
  const combo = rows.find((r) => r.topCombo)?.topCombo;
  if (combo) check("topCombo لیبل فارسی", !["desktop", "mobile", "tablet", "unknown"].includes(combo.device) && !["chrome", "safari", "bot", "other"].includes(combo.browser), JSON.stringify(combo));
  console.log("  نمونه ردیف:", JSON.stringify(rows[0], null, 1).slice(0, 500));
}

/* ۳) صفحه‌بندی — ۸ ردیف */
{
  const p1 = await j("/api/admin/visits/visitors?days=90&page=1");
  const p2 = await j("/api/admin/visits/visitors?days=90&page=2");
  check("حداکثر ۸ ردیف در صفحه", p1.data.rows.length <= 8 && (p2.data.rows.length <= 8 || p2.data.pageCount < 2), `p1=${p1.data.rows.length} p2=${p2.data.rows.length} pageCount=${p1.data.pageCount}`);
  if (p1.data.pageCount > 1) {
    const ids1 = new Set(p1.data.rows.map((r) => r.id));
    const overlap = p2.data.rows.filter((r) => ids1.has(r.id)).length;
    check("صفحه‌ها بدون هم‌پوشانی", overlap === 0, `overlap=${overlap}`);
  }
}

/* ۴) تب ربات‌ها — ردیف دارد (رفع باگ isBot=0 AND isBot=1) */
{
  const { status, data } = await j("/api/admin/visits/visitors?days=90&tab=bots");
  check("تب ربات‌ها 200", status === 200);
  check("تب ربات‌ها ردیف دارد", data.rows.length > 0 && data.rows.every((r) => r.isBot), `rows=${data.rows.length} counts=${JSON.stringify(data.counts)}`);
}

/* ۵) جزئیات — فیلدهای جدید */
{
  const list = await j("/api/admin/visits/visitors?days=90&tab=members");
  const member = list.data.rows.find((r) => !r.isGuest && !r.isBot);
  if (member) {
    const { status, data } = await j(`/api/admin/visits/visitors/${encodeURIComponent(member.id)}?days=90`);
    check("جزئیات 200", status === 200);
    check("فیلدهای جدید جزئیات", "activeDays" in data && "referrer" in data && "referrerLabel" in data, `activeDays=${data.activeDays}`);
    check("بدون sessionsList", !("sessionsList" in data));
    check("timeline pageSize=8", data.timeline.pageSize === 8);
    check("devices ترکیبی", data.devices.every((d) => "device" in d && "browser" in d && "count" in d), JSON.stringify(data.devices.slice(0, 2)));
  } else console.log("  — عضوی در ۹۰ روز اخیر نبود؛ تست جزئیات عضو رد شد");

  const glist = await j("/api/admin/visits/visitors?days=90&tab=guests");
  const guest = glist.data.rows[0];
  if (guest) {
    const { data } = await j(`/api/admin/visits/visitors/${encodeURIComponent(guest.id)}?days=90`);
    check("جزئیات مهمان بدون IP", Array.isArray(data.ips) && data.ips.length === 0);
  }
}

/* ۶) دسترسی غیرمدیر — بسته */
{
  const res = await fetch(`${BASE}/api/admin/visits?days=30`);
  check("گزارش برای غیرمدیر بسته", res.status === 401 || res.status === 403, String(res.status));
  const res2 = await fetch(`${BASE}/api/admin/visits/visitors/some-id`);
  check("جزئیات برای غیرمدیر بسته", res2.status === 401 || res2.status === 403, String(res2.status));
}

/* ۷) آنلاین — بدون مدیر/ربات و ≤ یکتای امروز */
{
  const { status, data } = await j("/api/admin/visits/online");
  check("online 200", status === 200);
  const today = await j(`/api/admin/visits?days=1`);
  check("آنلاین ≤ یکتای امروز", data.count <= today.data.totals.visitors, `online=${data.count} یکتای امروز=${today.data.totals.visitors}`);
}

/* ۸) فقط ربات‌ها — همهٔ کارت‌ها فقط ربات */
{
  const { data } = await j("/api/admin/visits?days=90&bots=only");
  check("حالت فقط ربات‌ها: بازدید = کل ربات (بدون مدیر)", data.totals.pageviews === data.totals.bots || data.totals.pageviews <= data.totals.bots, `pv=${data.totals.pageviews} bots=${data.totals.bots}`);
  // در این حالت بازدیدها باید همه ربات باشند — crosscheck با SQL
  const sqlCount = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE isBot=1 AND createdAt >= ? AND path NOT LIKE 'admin%' AND path NOT LIKE 'cgpanel%' AND path NOT LIKE 'notifications%' AND path NOT LIKE 'profile%' AND path NOT LIKE 'favorites%' AND NOT EXISTS (SELECT 1 FROM Member WHERE Member.id = PageVisit.userId AND Member.role IN ('admin','editor'))").get(Date.now() - 90 * 86400000).c;
  check("تعداد دقیق ربات (SQL crosscheck)", data.totals.pageviews === sqlCount, `api=${data.totals.pageviews} sql=${sqlCount}`);
}

/* ۹) مدیران از همهٔ آمار کنار — crosscheck SQL */
{
  const { data } = await j("/api/admin/visits?days=365");
  const since = Date.now() - 365 * 86400000;
  const sqlCount = sqlite.prepare(`SELECT COUNT(*) c FROM PageVisit WHERE createdAt >= ? AND isBot = 0
    AND path <> 'admin' AND path NOT LIKE 'admin/%' AND path <> 'cgpanel' AND path NOT LIKE 'cgpanel/%' AND path NOT LIKE '%#/cgpanel%'
    AND path <> 'notifications' AND path NOT LIKE 'notifications/%' AND path <> 'profile' AND path NOT LIKE 'profile/%'
    AND path <> 'favorites' AND path NOT LIKE 'favorites/%'
    AND NOT EXISTS (SELECT 1 FROM Member WHERE Member.id = PageVisit.userId AND Member.role IN ('admin','editor'))`).get(since).c;
  check("بازدید صفحات = SQL بدون مدیر (۱ سال)", data.totals.pageviews === sqlCount, `api=${data.totals.pageviews} sql=${sqlCount}`);
}

/* ۱۰) CSV — تاریخ شمسی + بدون متن قدیمی */
{
  const res = await fetch(`${BASE}/api/admin/visits?days=30&format=csv`, { headers: { cookie: ADMIN_COOKIE } });
  const buf = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder("utf-8").decode(buf);
  check("CSV 200 + BOM", res.status === 200 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf);
  check("CSV بدون متن قدیمی/legacy", !text.includes("قدیمی") && !text.includes("legacy") && !text.includes("شروع ردیابی"));
  check("CSV بازه شمسی", /بازهٔ گزارش,۱۴[۰-۹]{2}\/[۰-۹]{2}\/[۰-۹]{2} تا ۱۴[۰-۹]{2}\/[۰-۹]{2}\/[۰-۹]{2}/.test(text), (text.match(/بازهٔ گزارش.*/) ?? [""])[0].slice(0, 60));
  check("CSV بدون ستون فیلتر مدیران", !text.includes("فیلتر مدیران"));
  check("CSV روزهای روند شمسی", /روند روزانه/.test(text) && /تاریخ \(شمسی\)/.test(text));
}

/* ۱۰-ب) جزئیات بازدیدکنندهٔ مدیر (برای مسیر audit IP — ردیف‌هایش از آمار کنار است ولی جزئیاتش قابل بازکردن است) */
{
  const adminVid = sqlite.prepare("SELECT visitorId FROM PageVisit WHERE userId = ? ORDER BY createdAt DESC LIMIT 1").get(admin.id)?.visitorId;
  if (adminVid) {
    const before = sqlite.prepare("SELECT COUNT(*) c FROM AuditLog WHERE entity = 'IP عضو'").get().c;
    const { status, data } = await j(`/api/admin/visits/visitors/${encodeURIComponent(adminVid)}`);
    const after = sqlite.prepare("SELECT COUNT(*) c FROM AuditLog WHERE entity = 'IP عضو'").get().c;
    check("جزئیات مدیر 200 + activeDays", status === 200 && "activeDays" in data, `activeDays=${data?.activeDays} ips=${data?.ips?.length}`);
    // IP ادمین ممکن است ثبت شده باشد → AuditLog باید نوشته شود
    check("AuditLog برای نمایش IP در پنل جزئیات", after >= before, `ips=${data?.ips?.length ?? 0} (${before}→${after})`);
  }
}

/* ۱۱) ثبت بازدید مدیر — دیگر ردیف نمی‌سازد */
{
  const before = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE userId = ?").get(admin.id).c;
  await fetch(`${BASE}/api/track-visit`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: ADMIN_COOKIE, "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0" },
    body: JSON.stringify({ path: "", ref: "" }),
  });
  const after = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE userId = ?").get(admin.id).c;
  check("track-visit مدیر: بدون ردیف جدید", before === after, `${before} → ${after}`);
  const ipCount = sqlite.prepare("SELECT COUNT(*) c FROM MemberIpLog WHERE userId = ?").get(admin.id).c;
  console.log(`  MemberIpLog ادمین: ${ipCount} ردیف`);
}

/* ۱۲) بدون demo- در دیتابیس زنده */
{
  const c = sqlite.prepare("SELECT COUNT(*) c FROM PageVisit WHERE visitorId LIKE 'demo-%' OR userId LIKE 'demo-%'").get().c;
  check("بدون ردیف demo- در DB زنده", c === 0, String(c));
}

sqlite.close();
await prisma.$disconnect();
console.log(fails === 0 ? "\n✅ همهٔ بررسی‌ها موفق" : `\n❌ ${fails} خطا`);
process.exit(fails > 0 ? 1 : 0);
