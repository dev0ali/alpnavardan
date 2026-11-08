#!/usr/bin/env node
// تست E2E استانداردسازی اسلاگ — اسلاگ فارسی + ریدایرکت ۳۰۱ + ضد زنجیره + قله‌ها + اعتبارسنجی
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();

const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const admin = await db.member.findFirst({ where: { role: "admin", isActive: true } });
const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
const payload = b64u(JSON.stringify({ uid: admin.id, role: admin.role, exp: Date.now() + 15 * 60_000, pv }));
const H = { "content-type": "application/json", cookie: `cg_session=${payload}.${createHmac("sha256", SECRET).update(payload).digest("base64url")}` };

let fails = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fails++;
};
const api = async (path, init = {}) => {
  const res = await fetch(`${BASE}${path}`, { ...init, headers: H, redirect: "manual" });
  const txt = await res.text();
  let json = null;
  try { json = JSON.parse(txt); } catch {}
  return { status: res.status, ok: res.ok, json, txt, location: res.headers.get("location") };
};
const page = async (path) => {
  const res = await fetch(`${BASE}${path}`, { redirect: "manual" });
  return { status: res.status, location: res.headers.get("location"), txt: await res.text() };
};
const enc = encodeURIComponent;

// وضعیت SeoMeta قبل از تست — داده‌های واقعی سایت (مثل صفحهٔ svc-school)
// نباید «باقی‌ماندهٔ آزمایشی» شمرده شوند؛ معیار: هیچ رکورد جدیدی نمانده باشد.
const seoBefore = new Set(
  (await db.seoMeta.findMany({ select: { contentType: true, contentId: true } })).map((r) => `${r.contentType}:${r.contentId}`)
);

/* ═══ ۱) مقاله با اسلاگ فارسی ═══ */
const slug1 = "آزمایش-اسلاگ-فارسی";
const slug2 = "نشانی-جدید-مقاله";
const slug3 = "نشانی-نهایی-مقاله";
const created = await api("/api/admin/articles", {
  method: "POST",
  body: JSON.stringify({ slug: slug1, title: "آزمایش اسلاگ فارسی", excerpt: "چکیدهٔ آزمایش", content: "<p>متن آزمایشی</p>", kind: "مقاله", published: true }),
});
check("۱.۱ ساخت مقاله با اسلاگ فارسی", created.ok, `status=${created.status} ${created.json?.error ?? ""}`);

const apiFa = await fetch(`${BASE}/api/articles/${enc(slug1)}`).then((r) => r.json());
check("۱.۲ API عمومی با اسلاگ فارسی", apiFa?.article?.slug === slug1, `slug=${apiFa?.article?.slug}`);

const ssrFa = await page(`/articles/${enc(slug1)}`);
check("۱.۳ صفحهٔ SSR با اسلاگ فارسی", ssrFa.status === 200 && ssrFa.txt.includes("آزمایش اسلاگ فارسی"), `status=${ssrFa.status}`);
check("۱.۴ Canonical صفحهٔ SSR (percent-encoded)", ssrFa.txt.includes(`href="https://alpnavardan.ir/articles/${enc(slug1)}"`), "");

/* ═══ ۲) تغییر اسلاگ → ریدایرکت دائمی ═══ */
await api("/api/admin/articles", {
  method: "PUT",
  body: JSON.stringify({ id: slug1, slug: slug2, title: "آزمایش اسلاگ فارسی", content: "<p>متن آزمایشی</p>", published: true }),
});
const oldSsr = await page(`/articles/${enc(slug1)}`);
check("۲.۱ نشانی قدیمی SSR → ریدایرکت دائمی", [301, 307, 308].includes(oldSsr.status) && (oldSsr.location ?? "").includes(enc(slug2)), `status=${oldSsr.status} → ${oldSsr.location}`);
const oldApi = await api(`/api/articles/${enc(slug1)}`);
check("۲.۲ نشانی قدیمی API → ریدایرکت ۳۰۱", oldApi.status === 301 && (oldApi.location ?? "").includes(enc(slug2)), `status=${oldApi.status}`);
const followed = await fetch(`${BASE}/api/articles/${enc(slug1)}`).then((r) => r.json());
check("۲.۳ fetch با دنبال‌کردن ریدایرکت → محتوا", followed?.article?.slug === slug2, `slug=${followed?.article?.slug}`);
const newSsr = await page(`/articles/${enc(slug2)}`);
check("۲.۴ نشانی جدید SSR سالم", newSsr.status === 200 && newSsr.txt.includes("آزمایش اسلاگ فارسی"), `status=${newSsr.status}`);

/* ═══ ۳) ضد زنجیره — تغییر دوم ═══ */
await api("/api/admin/articles", {
  method: "PUT",
  body: JSON.stringify({ id: slug2, slug: slug3, title: "آزمایش اسلاگ فارسی", content: "<p>متن آزمایشی</p>", published: true }),
});
const chain = await db.slugRedirect.findUnique({ where: { contentType_fromSlug: { contentType: "article", fromSlug: slug1 } } });
check("۳.۱ قدیمی‌ترین نشانی مستقیم به نهایی (نه زنجیره)", chain?.toSlug === slug3, `${slug1} → ${chain?.toSlug}`);
const mid = await db.slugRedirect.findUnique({ where: { contentType_fromSlug: { contentType: "article", fromSlug: slug2 } } });
check("۳.۲ نشانی میانی هم مستقیم به نهایی", mid?.toSlug === slug3, `${slug2} → ${mid?.toSlug}`);
const oldSsr2 = await page(`/articles/${enc(slug1)}`);
check("۳.۳ ریدایرکت قدیمی‌ترین همچنان کار می‌کند", (oldSsr2.location ?? "").includes(enc(slug3)), `→ ${oldSsr2.location}`);
const sm = await fetch(`${BASE}/sitemap/articles`).then((r) => r.text());
check("۳.۴ sitemap فقط نشانی نهایی", sm.includes(enc(slug3)) && !sm.includes(enc(slug1)) && !sm.includes(enc(slug2)), "");

/* ═══ ۴) گزارش سفر با اسلاگ فارسی + ریدایرکت ═══ */
const repSlug1 = "گزارش-آزمایشی-فارسی";
const repSlug2 = "گزارش-آزمایشی-تغییرکرده";
const rep = await api("/api/admin/reports", {
  method: "POST",
  body: JSON.stringify({ slug: repSlug1, title: "گزارش آزمایشی", subtitle: "زیرعنوان", province: "تهران", cityRegion: "تهران", content: "<p>تست</p>", published: true }),
});
const repId = rep.json?.item?.id;
check("۴.۱ ساخت گزارش فارسی", rep.ok && !!repId, `status=${rep.status}`);
const repApi = await fetch(`${BASE}/api/reports/${enc(repSlug1)}`).then((r) => r.json());
check("۴.۲ API گزارش فارسی", repApi?.report?.slug === repSlug1, `slug=${repApi?.report?.slug}`);
await api("/api/admin/reports", {
  method: "PUT",
  body: JSON.stringify({ id: repId, slug: repSlug2, title: "گزارش آزمایشی", subtitle: "زیرعنوان", province: "تهران", cityRegion: "تهران", content: "<p>تست</p>", published: true }),
});
const repOld = await page(`/reports/${enc(repSlug1)}`);
check("۴.۳ ریدایرکت گزارش", (repOld.location ?? "").includes(enc(repSlug2)), `→ ${repOld.location}`);
const repSsr = await page(`/reports/${enc(repSlug2)}`);
check("۴.۴ SSR گزارش جدید", repSsr.status === 200 && repSsr.txt.includes("گزارش آزمایشی"), `status=${repSsr.status}`);

/* ═══ ۵) برنامه با اسلاگ فارسی ═══ */
const progSlug1 = "برنامه-آزمایشی-فارسی";
const prog = await api("/api/admin/programs", {
  method: "POST",
  body: JSON.stringify({ slug: progSlug1, title: "برنامهٔ آزمایشی", summary: "خلاصه", description: "توضیح", startISO: "2026-12-20", endISO: "2026-12-21", province: "تهران", cityRegion: "تهران", status: "در حال ثبت‌نام", published: true }),
});
const progId = prog.json?.item?.id;
check("۵.۱ ساخت برنامهٔ فارسی", prog.ok && !!progId, `status=${prog.status}`);
const progApi = await fetch(`${BASE}/api/programs/${enc(progSlug1)}`).then((r) => r.json());
check("۵.۲ API برنامهٔ فارسی", progApi?.program?.slug === progSlug1, `slug=${progApi?.program?.slug}`);
const progSsr = await page(`/programs/${enc(progSlug1)}`);
check("۵.۳ SSR برنامهٔ فارسی", progSsr.status === 200, `status=${progSsr.status}`);

/* ═══ ۶) صفحهٔ دستی با اسلاگ فارسی (نرمال‌سازی خودکار «هٔ») + ریدایرکت ═══ */
const cpId = `test-${Date.now().toString(36)}`;
const cpSlugRaw = "صفحهٔ-آزمایشی"; // فرم ورودی با «هٔ» ترکیبی
const cpSlug1 = "صفحه-آزمایشی"; // فرم استاندارد پس از نرمال‌سازی خودکار
const cpSlug2 = "صفحه-آزمایشی-جدید";
const cur = await db.setting.findUnique({ where: { key: "customPages" } });
const curList = JSON.parse(cur?.value || "[]");
const withPage = (slug) => JSON.stringify({ customPages: JSON.stringify([...curList, { id: cpId, title: "صفحهٔ آزمایشی", slug, html: "<p>محتوای صفحهٔ آزمایشی</p>", excerpt: "", published: true, updatedAt: new Date().toISOString() }]) });
const cpPut1 = await api("/api/admin/settings", { method: "PUT", body: withPage(cpSlugRaw) });
check("۶.۱ صفحهٔ دستی فارسی + نرمال‌سازی خودکار «هٔ»", cpPut1.ok && cpPut1.json?.settings?.customPages?.includes(cpSlug1), `status=${cpPut1.status} ${cpPut1.json?.error ?? ""}`);
const cpSsr = await page(`/${enc(cpSlug1)}`);
check("۶.۲ SSR صفحهٔ دستی فارسی", cpSsr.status === 200, `status=${cpSsr.status}`);
await api("/api/admin/settings", { method: "PUT", body: withPage("صفحهٔ-آزمایشی-جدید") });
const cpOld = await page(`/${enc(cpSlug1)}`);
check("۶.۳ ریدایرکت صفحهٔ دستی", (cpOld.location ?? "").includes(enc(cpSlug2)), `→ ${cpOld.location}`);
const cpNew = await page(`/${enc(cpSlug2)}`);
check("۶.۴ SSR نشانی جدید صفحه", cpNew.status === 200, `status=${cpNew.status}`);

/* ═══ ۷) اعتبارسنجی یکتایی/رزرو (سمت سرور) ═══ */
const dupPut = await api("/api/admin/settings", {
  method: "PUT",
  body: JSON.stringify({ customPages: JSON.stringify([...curList, { id: "x1", title: "یک", slug: "duplicate-slug", html: "", published: true }, { id: "x2", title: "دو", slug: "duplicate-slug", html: "", published: true }]) }),
});
check("۷.۱ اسلاگ تکراری صفحات دستی رد می‌شود", dupPut.status === 400 && !!dupPut.json?.error, `${dupPut.json?.error}`);
const resPut = await api("/api/admin/settings", {
  method: "PUT",
  body: JSON.stringify({ customPages: JSON.stringify([...curList, { id: "x1", title: "یک", slug: "programs", html: "", published: true }]) }),
});
check("۷.۲ اسلاگ رزروشده رد می‌شود", resPut.status === 400 && !!resPut.json?.error, `${resPut.json?.error}`);
const badChar = await api("/api/admin/settings", {
  method: "PUT",
  body: JSON.stringify({ customPages: JSON.stringify([...curList, { id: "x1", title: "یک", slug: "اسلاگ با فاصله!", html: "", published: true }]) }),
});
check("۷.۳ فاصله و علامت خودکار نرمال می‌شوند", badChar.ok && badChar.json?.settings?.customPages?.includes("اسلاگ-با-فاصله"), `→ ${badChar.json?.settings?.customPages?.slice(0, 80)}`);
const staticBad = await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ pageAboutSlug: "درباره ما!" }) });
check("۷.۴ نرمال‌سازی خودکار اسلاگ صفحهٔ ایستا", staticBad.ok && staticBad.json?.settings?.pageAboutSlug === "درباره-ما", `→ ${staticBad.json?.settings?.pageAboutSlug}`);
await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ pageAboutSlug: "" }) });
const staticFa = await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ pageAboutSlug: "درباره-گروه" }) });
check("۷.۵ اسلاگ فارسی صفحهٔ ایستا پذیرفته می‌شود", staticFa.ok, `${staticFa.json?.error ?? ""}`);
const aboutNew = await page(`/${enc("درباره-گروه")}`);
check("۷.۶ صفحهٔ ایستا با اسلاگ فارسی بلافاصله باز می‌شود (بدون تأخیر کش)", aboutNew.status === 200, `status=${aboutNew.status}`);
const aboutOld = await page("/about");
check("۷.۷ نشانی قدیمی /about → ریدایرکت", (aboutOld.location ?? "").includes(enc("درباره-گروه")), `→ ${aboutOld.location}`);
await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ pageAboutSlug: "" }) });
const aboutSeed = await page("/about");
check("۷.۸ بازگردانی به پیش‌فرض", aboutSeed.status === 200, `status=${aboutSeed.status}`);

/* ═══ ۸) قله‌ها — فرم خط‌تیره‌ای + سازگاری قدیمی ═══ */
const peakDashed = await fetch(`${BASE}/api/peaks/${enc("زردکوه-بختیاری")}`).then((r) => (r.ok ? r.json() : null));
check("۸.۱ API قله با فرم خط‌تیره‌ای", peakDashed?.peak?.name === "زردکوه بختیاری", `name=${peakDashed?.peak?.name}`);
const peakSpace = await fetch(`${BASE}/api/peaks/${enc("زردکوه بختیاری")}`).then((r) => (r.ok ? r.json() : null));
check("۸.۲ آدرس قدیمی فاصله‌دار هنوز کار می‌کند", peakSpace?.peak?.name === "زردکوه بختیاری", `name=${peakSpace?.peak?.name}`);
const peakSsrDashed = await page(`/peaks/${enc("زردکوه-بختیاری")}`);
check("۸.۳ SSR قله با فرم خط‌تیره‌ای", peakSsrDashed.status === 200, `status=${peakSsrDashed.status}`);
const smPeaks = await fetch(`${BASE}/sitemap/peaks`).then((r) => r.text());
check("۸.۴ sitemap قله‌ها فرم خط‌تیره‌ای", smPeaks.includes(enc("زردکوه-بختیاری")) && !smPeaks.includes(enc("زردکوه بختیاری")), "");

/* ═══ ۹) نام قله — تغییر نام → ریدایرکت + یکتایی ═══ */
const zk = await db.peak.findFirst({ where: { name: "زردکوه بختیاری" } });
if (zk) {
  const peakPut = (name) => api("/api/admin/peaks", { method: "PUT", body: JSON.stringify({ id: zk.id, name, height: zk.height, province: zk.province, status: zk.status }) });
  await peakPut("زردکوه بزرگ");
  const redir = await db.slugRedirect.findUnique({ where: { contentType_fromSlug: { contentType: "peak", fromSlug: "زردکوه-بختیاری" } } });
  check("۹.۱ تغییر نام قله → ریدایرکت ثبت شد", redir?.toSlug === "زردکوه-بزرگ", `${redir?.fromSlug} → ${redir?.toSlug}`);
  const peakOld = await page(`/peaks/${enc("زردکوه-بختیاری")}`);
  check("۹.۲ نشانی قدیمی قله → ریدایرکت", (peakOld.location ?? "").includes(enc("زردکوه-بزرگ")), `→ ${peakOld.location}`);
  const dupPeak = await peakPut("دماوند");
  check("۹.۳ نام تکراری قله رد می‌شود", dupPeak.status === 400 && !!dupPeak.json?.error, `${dupPeak.json?.error}`);
  await peakPut("زردکوه بختیاری");
  const restored = await fetch(`${BASE}/api/peaks/${enc("زردکوه-بختیاری")}`).then((r) => (r.ok ? r.json() : null));
  check("۹.۴ بازگردانی نام — قله در دسترس", !!restored?.peak, "");
} else {
  console.log("– قلهٔ زردکوه پیدا نشد؛ بخش ۹ رد شد");
}

/* ═══ ۱۰) صفحات اصلی هنوز سالم + ۴۰۴ ═══ */
for (const p of ["/", "/articles", "/peaks", "/sitemap.xml", "/robots.txt"]) {
  const r = await page(p);
  check(`۱۰ صفحهٔ ${p}`, r.status === 200, `status=${r.status}`);
}
const nf = await page(`/articles/${enc("چنین-مقاله‌ای-نیست")}`);
check("۱۰.۶ نشانی ناشناخته → ۴۰۴ واقعی", nf.status === 404, `status=${nf.status}`);

/* ═══ پاک‌سازی دادهٔ آزمایشی ═══ */
await db.article.deleteMany({ where: { slug: { in: [slug1, slug2, slug3] } } });
await db.report.deleteMany({ where: { id: repId ?? "none" } });
await db.program.deleteMany({ where: { id: progId ?? "none" } });
await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ customPages: JSON.stringify(curList) }) });
await db.slugRedirect.deleteMany({});
const seoAfter = (await db.seoMeta.findMany({ select: { contentType: true, contentId: true } })).map((r) => `${r.contentType}:${r.contentId}`);
const newSeo = seoAfter.filter((k) => !seoBefore.has(k));
const leftoverPages = await db.setting.findUnique({ where: { key: "customPages" } });
const pagesRestored = JSON.parse(leftoverPages?.value || "[]").length === curList.length;
const aboutSlugNow = await db.setting.findUnique({ where: { key: "pageAboutSlug" } });
check(
  "پاک‌سازی: دادهٔ آزمایشی حذف شد",
  newSeo.length === 0 && pagesRestored && !(aboutSlugNow?.value ?? "").trim(),
  `SeoMeta جدید=${newSeo.length}${newSeo.length ? ` (${newSeo.join("، ")})` : ""}, pages=${pagesRestored}`
);

await db.$disconnect();
console.log(fails === 0 ? "\n═══ همهٔ تست‌های E2E پاس شد ✓ ═══" : `\n═══ ${fails} تست شکست خورد ✗ ═══`);
process.exit(fails === 0 ? 0 : 1);
