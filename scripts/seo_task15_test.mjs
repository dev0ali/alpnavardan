#!/usr/bin/env node
// تست end-to-end وظیفهٔ ۱۵ — پاک‌سازی SeoMeta هنگام حذف محتوا + جابه‌جایی با تغییر اسلاگ مقاله
// نشست معتبر ادمین از روی secret محلی و passwordHash واقعی ساخته می‌شود؛
// یک مقالهٔ آزمایشی ساخته → سئو ذخیره → حذف → باید رکورد سئو هم پاک شده باشد.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();

const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};

const admin = await db.member.findFirst({ where: { role: "admin", isActive: true } });
if (!admin) throw new Error("ادمین فعال پیدا نشد");
const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
const token = sign({ uid: admin.id, role: admin.role, exp: Date.now() + 10 * 60_000, pv });
const H = { "content-type": "application/json", cookie: `cg_session=${token}` };

const api = async (path, init = {}) => {
  const res = await fetch(`${BASE}${path}`, { ...init, headers: H });
  const body = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, body };
};

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

/* ─── ۱) ساخت مقالهٔ آزمایشی ─── */
const slug = `seo-test-${Date.now().toString(36)}`;
const created = await api("/api/admin/articles", {
  method: "POST",
  body: JSON.stringify({ slug, title: "آزمایش پاک‌سازی سئو", excerpt: "", content: "<p>تست</p>", kind: "مقاله", published: false }),
});
check("ساخت مقالهٔ آزمایشی", created.ok, `status=${created.status}`);

/* ─── ۲) ذخیرهٔ رکورد سئو برای آن ─── */
const seoPut = await api("/api/admin/seo", {
  method: "PUT",
  body: JSON.stringify({ contentType: "article", contentId: slug, title: "تست", description: "تست", focusKeyphrase: "کوهنوردی" }),
});
check("ذخیرهٔ رکورد سئو", seoPut.ok, `status=${seoPut.status}`);

/* ─── ۳) تغییر اسلاگ مقاله — رکورد سئو باید همراهش برود ─── */
const slug2 = `${slug}-renamed`;
const upd = await api("/api/admin/articles", {
  method: "PUT",
  body: JSON.stringify({ id: slug, slug: slug2, title: "آزمایش پاک‌سازی سئو", content: "<p>تست</p>", published: false }),
});
check("تغییر اسلاگ مقاله", upd.ok, `status=${upd.status}`);
const afterRename = await db.seoMeta.findFirst({ where: { contentType: "article", contentId: slug2 } });
const orphan = await db.seoMeta.findFirst({ where: { contentType: "article", contentId: slug } });
check("رکورد سئو با اسلاگ جدید جابه‌جا شد", !!afterRename, `contentId=${slug2}`);
check("رکورد یتیم با اسلاگ قدیمی نماند", !orphan);

/* ─── ۴) حذف مقاله — رکورد سئو باید پاک شود ─── */
const del = await api(`/api/admin/articles?id=${encodeURIComponent(slug2)}`, { method: "DELETE" });
check("حذف مقالهٔ آزمایشی", del.ok, `status=${del.status}`);
const afterDelete = await db.seoMeta.findFirst({ where: { contentType: "article", contentId: slug2 } });
check("رکورد سئو پس از حذف مقاله پاک شد", !afterDelete);

/* ─── ۵) همین الگو برای گزارش سفر (بر اساس id) ─── */
const rep = await api("/api/admin/reports", {
  method: "POST",
  body: JSON.stringify({ slug: `rep-${slug}`, title: "گزارش آزمایش", subtitle: "زیرعنوان", province: "تهران", cityRegion: "تهران", content: "<p>تست</p>", published: false }),
});
const repId = rep.body?.item?.id;
check("ساخت گزارش آزمایشی", rep.ok && !!repId, `status=${rep.status}`);
await api("/api/admin/seo", {
  method: "PUT",
  body: JSON.stringify({ contentType: "report", contentId: repId, title: "تست" }),
});
const delRep = await api(`/api/admin/reports?id=${encodeURIComponent(repId)}`, { method: "DELETE" });
check("حذف گزارش آزمایشی", delRep.ok, `status=${delRep.status}`);
const repSeo = await db.seoMeta.findFirst({ where: { contentType: "report", contentId: repId } });
check("رکورد سئو پس از حذف گزارش پاک شد", !repSeo);

/* ─── ۶) همین الگو برای برنامه ─── */
const prog = await api("/api/admin/programs", {
  method: "POST",
  body: JSON.stringify({ slug: `prog-${slug}`, title: "برنامهٔ آزمایش", summary: "", description: "", startISO: "2026-12-20", endISO: "2026-12-21", province: "تهران", cityRegion: "تهران", status: "در حال ثبت‌نام", published: false }),
});
const progId = prog.body?.item?.id;
check("ساخت برنامهٔ آزمایشی", prog.ok && !!progId, `status=${prog.status}`);
await api("/api/admin/seo", {
  method: "PUT",
  body: JSON.stringify({ contentType: "program", contentId: progId, title: "تست" }),
});
const delProg = await api(`/api/admin/programs?id=${encodeURIComponent(progId)}`, { method: "DELETE" });
check("حذف برنامهٔ آزمایشی", delProg.ok, `status=${delProg.status}`);
const progSeo = await db.seoMeta.findFirst({ where: { contentType: "program", contentId: progId } });
check("رکورد سئو پس از حذف برنامه پاک شد", !progSeo);

/* ─── پاک‌سازی نهایی (اگر چیزی مانده) ─── */
await db.article.deleteMany({ where: { slug: { in: [slug, slug2] } } }).catch(() => {});
await db.seoMeta.deleteMany({ where: { OR: [{ contentId: slug }, { contentId: slug2 }, { contentId: repId ?? "" }, { contentId: progId ?? "" }] } }).catch(() => {});
await db.$disconnect();

console.log(failures === 0 ? "\nهمهٔ تست‌های وظیفهٔ ۱۵ پاس شد ✓" : `\n${failures} تست شکست خورد ✗`);
process.exit(failures === 0 ? 0 : 1);
