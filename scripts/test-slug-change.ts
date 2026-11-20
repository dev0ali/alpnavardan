/**
 * تست باگ تغییر اسلاگ مقاله — PUT با اسلاگ قدیمی به‌عنوان id و اسلاگ جدید در body.
 * یک توکن نشست معتبر اداری می‌سازد (با secret واقعی سایت) و چرخهٔ کامل را می‌آزماید:
 * 1) تغییر اسلاگ مقالهٔ آزمایشی → باید موفق شود (قبلاً «رکورد یافت نشد» می‌داد)
 * 2) داده‌های وابسته (دیدگاه) منتقل شده باشند
 * 3) ریدایرکت ۳۰۸ از نشانی قدیمی
 * 4) بازگرداندن اسلاگ اولیه
 */
import { createHmac } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = "http://localhost:3000";
const db = new PrismaClient();
const SECRET = (await Bun.file("/home/z/my-project/db/.auth-secret").text()).trim();

const b64u = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const signSession = (payload: unknown) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};

const admin = await db.member.findFirst({ where: { role: "admin" } });
if (!admin) throw new Error("no admin");
const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
const token = signSession({
  uid: admin.id,
  role: admin.role,
  exp: Date.now() + 60 * 60 * 1000,
  pv,
});

const api = async (path: string, init?: RequestInit) => {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Cookie: `cg_session=${token}`, ...(init?.headers ?? {}) },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

// ── مقالهٔ آزمایشی + دیدگاه آزمایشی
const ORIG = "slug-test-bugcheck";
const TEMP = "slug-test-bugcheck-renamed";
await db.article.upsert({
  where: { slug: ORIG },
  create: { slug: ORIG, title: "تست باگ اسلاگ", excerpt: "", content: "<p>متن</p>", cover: "", category: "آزمون", level: "مبتدی", author: "تستر", authorRole: "", readTime: 3, publishedLabel: "", publishedISO: "2026-11-01", views: 0, tags: "[]", kind: "مقاله", published: true },
  update: { title: "تست باگ اسلاگ" },
});
await db.comment.create({ data: { articleSlug: ORIG, name: "تستر", body: "دیدگاه آزمایشی", dateLabel: "امروز", approved: true } });

// 1) PUT با id = اسلاگ قدیمی + اسلاگ جدید ← رفتار اصلاح‌شدهٔ پنل
const put = await api("/api/admin/articles", {
  method: "PUT",
  body: JSON.stringify({ id: ORIG, slug: TEMP, title: "تست باگ اسلاگ (ویرایش)", excerpt: "", content: "<p>متن</p>", cover: "", category: "آزمون", level: "مبتدی", author: "تستر", authorRole: "", readTime: 4, publishedLabel: "", publishedISO: "2026-11-01", tags: [], kind: "مقاله", published: true }),
});
console.log("PUT rename:", put.status, JSON.stringify(put.body).slice(0, 120));

const moved = await db.article.findUnique({ where: { slug: TEMP } });
const commentMoved = await db.comment.findFirst({ where: { articleSlug: TEMP } });
const commentOrphan = await db.comment.findFirst({ where: { articleSlug: ORIG } });
console.log("article renamed:", !!moved, "| comment moved:", !!commentMoved, "| comment orphan:", !!commentOrphan);

// 2) رفتار قدیمی (id = اسلاگ جدید که وجود ندارد) باید 404 بدهد — انتظار درست
const putWrong = await api("/api/admin/articles", {
  method: "PUT",
  body: JSON.stringify({ id: "does-not-exist", slug: TEMP, title: "x" }),
});
console.log("PUT missing-id (expect 404):", putWrong.status);

// 3) صفحهٔ عمومی با نشانی قدیمی → ریدایرکت ۳۰۸ به جدید
const pub = await fetch(`${BASE}/articles/${ORIG}`, { redirect: "manual" });
console.log("old URL redirect:", pub.status, pub.headers.get("location"));
const pubNew = await fetch(`${BASE}/articles/${TEMP}`);
console.log("new URL:", pubNew.status);

// 4) بازگرداندن اسلاگ اولیه و پاک‌سازی دیدگاه آزمایشی
const putBack = await api("/api/admin/articles", {
  method: "PUT",
  body: JSON.stringify({ id: TEMP, slug: ORIG, title: "تست باگ اسلاگ", excerpt: "", content: "<p>متن</p>", cover: "", category: "آزمون", level: "مبتدی", author: "تستر", authorRole: "", readTime: 3, publishedLabel: "", publishedISO: "2026-11-01", tags: [], kind: "مقاله", published: true }),
});
console.log("PUT restore:", putBack.status);
await db.comment.deleteMany({ where: { articleSlug: ORIG, body: "دیدگاه آزمایشی" } });
const del = await api(`/api/admin/articles?id=${ORIG}`, { method: "DELETE" });
console.log("cleanup delete:", del.status);
await db.slugRedirect.deleteMany({ where: { contentType: "article", OR: [{ fromSlug: ORIG }, { toSlug: ORIG }, { fromSlug: TEMP }, { toSlug: TEMP }] } });
await db.$disconnect();
console.log("DONE");
