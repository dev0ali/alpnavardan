/**
 * تست «بازتولید خودکار عکس هنگام آپلود» + «تغییر نام واقعی فایل رسانه».
 *
 * M1  آپلود JPEG با بایت مخفیِ پیوست‌شده و بزرگ‌تر از ۲۵۶۰px → فایل ذخیره‌شده
 *     نشانهٔ مخفی را ندارد، ابعادش ≤ ۲۵۶۰ است و decode می‌شود (بایت اصلی هرگز
 *     روی دیسک ننشسته — بازتولید اجباری)
 * M2  آپلود PNG با دادهٔ انتهای فایل → نشانه حذف شده و فرمت PNG مانده
 * M3  تغییر نام واقعی: فایل روی دیسک rename شد، url رکورد عوض شد و ارجاعِ
 *     Setting هم به‌روز شد (لینک‌ها نمی‌شکنند) + نشانی جدید از طریق HTTP
 *     سرو می‌شود و نشانی قدیمی ۴۰۴ است (بررسی سروِ واقعی، نه فقط دیسک)
 * M4  تغییر نام به نام تکراری → پسوند -2 خودکار
 * M5  بدون نشست → 401
 * M6  پاک‌سازی کامل فایل‌ها/رکوردهای آزمایشی
 *
 * اجرا: bun scripts/media_regen_rename_test.ts   (سرور باید روی :3000 روشن باشد)
 */
import { PrismaClient } from "@prisma/client";
import { createHmac } from "node:crypto";
import { readFile, unlink, access } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BASE = "http://localhost:3000";
const ROOT = process.cwd();
const prisma = new PrismaClient();

let failures = 0;
let checks = 0;
const ok = (cond: unknown, label: string, extra = "") => {
  checks++;
  console.log(`${cond ? "✓" : "✗"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};
const section = (t: string) => console.log(`\n━━━ ${t} ━━━`);
const json = async (res: Response) => (await res.json().catch(() => null)) as Record<string, any> | null;

const SECRET =
  (process.env.AUTH_SECRET || "").trim() ||
  readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();

const MARKER = "SECRET-STEG-MARKER-ALP-12345";

/** نشست مدیر تست — همان منطق make-test-session.mjs */
async function adminCookie(): Promise<string> {
  const admin = await prisma.member.findFirst({ where: { role: "admin" } });
  if (!admin) throw new Error("no admin member");
  const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
  const payload = { uid: admin.id, role: admin.role, exp: Date.now() + 2 * 60 * 60 * 1000, pv };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `cg_session=${body}.${sig}`;
}

async function upload(cookie: string, name: string, type: string, bytes: Buffer) {
  const fd = new FormData();
  fd.append("file", new File([bytes], name, { type }));
  fd.append("folder", "تست-خودکار");
  const res = await fetch(`${BASE}/api/admin/media`, { method: "POST", headers: { cookie }, body: fd });
  return res;
}

const diskPath = (url: string) => path.join(ROOT, "public", url.replace(/^\//, ""));
const exists = async (p: string) => access(p).then(() => true, () => false);

async function main() {
  section("M0) پیش‌شرط‌ها");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping?.ok) return;
  const cookie = await adminCookie();

  /* ── M1: بازتولید JPEG ── */
  section("M1) آپلود JPEG با محتوای پنهان → بازتولید اجباری");
  // ۳۰۰۰×۲۰۰۰ (بزرگ‌تر از سقف ۲۵۶۰) + بایت مخفی بعد از انتهای فایل
  const bigJpeg = await sharp({
    create: { width: 3000, height: 2000, channels: 3, background: "#c2410c" },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
  const stegJpeg = Buffer.concat([bigJpeg, Buffer.from(`\n<!-- ${MARKER} -->`)]);
  const up1 = await upload(cookie, "تست-بازتولید.jpg", "image/jpeg", stegJpeg);
  const d1 = await json(up1);
  ok(up1.ok && d1?.ok === true && Array.isArray(d1?.items) && d1.items.length === 1, "آپلود JPEG → ok", `status=${up1.status}`);
  const url1 = String(d1?.items?.[0]?.url ?? "");
  ok(url1.startsWith("/uploads/media/"), "نشانی فایل محلی برگشت", url1);

  const stored1 = await readFile(diskPath(url1)).catch(() => null);
  ok(!!stored1, "فایل روی دیسک ذخیره شد", url1);
  if (stored1) {
    ok(!stored1.includes(Buffer.from(MARKER)), "نشانهٔ مخفیِ پیوست‌شده در فایل ذخیره‌شده نیست");
    ok(!stored1.equals(stegJpeg), "بایت‌های فایل = بازتولید‌شده، نه ورودی خام");
    const meta = await sharp(stored1).metadata().catch(() => null);
    ok(!!meta && meta.format === "jpeg", "فرمت خروجی jpeg است", meta?.format ?? "?");
    ok(!!meta && (meta.width ?? 0) <= 2560 && (meta.height ?? 0) <= 2000, "ابعاد به داخل کادر ۲۵۶۰ کوچک شد", `${meta?.width}x${meta?.height}`);
  }

  /* ── M2: بازتولید PNG ── */
  section("M2) آپلود PNG با دادهٔ انتهای فایل → بازتولید اجباری");
  const png = await sharp({
    create: { width: 900, height: 600, channels: 4, background: "#0e7490" },
  })
    .png()
    .toBuffer();
  const stegPng = Buffer.concat([png, Buffer.from(MARKER)]);
  const up2 = await upload(cookie, "تست-بازتولید.png", "image/png", stegPng);
  const d2 = await json(up2);
  ok(up2.ok && d2?.ok === true, "آپلود PNG → ok", `status=${up2.status}`);
  const url2 = String(d2?.items?.[0]?.url ?? "");
  const stored2 = await readFile(diskPath(url2)).catch(() => null);
  if (stored2) {
    ok(!stored2.includes(Buffer.from(MARKER)), "دادهٔ انتهای PNG حذف شد");
    const meta = await sharp(stored2).metadata().catch(() => null);
    ok(!!meta && meta.format === "png", "فرمت PNG حفظ شد (با آلفا)", `${meta?.format} channels=${meta?.channels}`);
  }

  /* ── M3: تغییر نام واقعی ── */
  section("M3) Rename واقعی — فایل + URL + ارجاع دیتابیس");
  const id1 = String(d1?.items?.[0]?.id ?? "");
  // ارجاع آزمایشی: یک Setting که آدرس قدیمی داخلش هست
  const SET_KEY = "media.regen.rename.test";
  await prisma.setting.upsert({
    where: { key: SET_KEY },
    update: { value: JSON.stringify({ img: url1, note: "ارجاع آزمایشی" }) },
    create: { key: SET_KEY, value: JSON.stringify({ img: url1, note: "ارجاع آزمایشی" }) },
  });
  const rn = await fetch(`${BASE}/api/admin/media/rename`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ id: id1, name: "تست-rename-واقعی" }),
  });
  const rnd = await json(rn);
  ok(rn.ok && rnd?.ok === true, "درخواست تغییر نام → ok", `status=${rn.status}`);
  const newUrl = String(rnd?.url ?? "");
  ok(newUrl.includes("تست-rename-واقعی") && newUrl.endsWith(".jpg"), "نشانی جدید شامل نام تازه + همان پسوند", newUrl);
  ok(!(await exists(diskPath(url1))), "فایل قدیمی روی دیسک نیست");
  ok(await exists(diskPath(newUrl)), "فایل جدید روی دیسک هست");
  const rowAfter = await prisma.galleryImage.findUnique({ where: { id: id1 } });
  ok(rowAfter?.url === newUrl, "url رکورد کتابچه به‌روز شد");
  const setAfter = await prisma.setting.findUnique({ where: { key: SET_KEY } });
  ok(!!setAfter?.value.includes(newUrl) && !setAfter?.value.includes(url1), "ارجاع Setting هم به‌روز شد (لینک نشکست)");
  ok(typeof rnd?.updatedRefs === "number" && rnd.updatedRefs >= 1, "شمار ارجاع‌های به‌روزشده برگشت", `updatedRefs=${rnd?.updatedRefs}`);

  // بررسی سروِ واقعی از طریق HTTP — فایل روی دیسک بودن کافی نیست؛
  // نشانی جدید باید ۲۰۰ بدهد و نشانی قدیمی ۴۰۴ (رگرسیون ۲۰۲۶-۱۱-۰۸:
  // بعد از rename آدرس جدید در dev سرورِ فرسوده ۴۰۴ می‌داد)
  const httpNew = await fetch(`${BASE}${encodeURI(newUrl)}`).then((r) => r.status).catch(() => 0);
  ok(httpNew === 200, "GET نشانی جدید → ۲۰۰ (سروِ واقعی)", `status=${httpNew}`);
  const httpOld = await fetch(`${BASE}${encodeURI(url1)}`).then((r) => r.status).catch(() => 0);
  ok(httpOld === 404, "GET نشانی قدیمی → ۴۰۴ (فایل جابه‌جا شده)", `status=${httpOld}`);

  /* ── M4: نام تکراری → پسوند -2 ── */
  section("M4) Rename به نام تکراری (همان پسوند) → پسوند -2 خودکار");
  // یک JPEG دوم با همان نام هدف آپلود می‌شود تا تداخل واقعی ساخته شود
  const thirdJpeg = await sharp({
    create: { width: 400, height: 300, channels: 3, background: "#166534" },
  })
    .jpeg()
    .toBuffer();
  const up3 = await upload(cookie, "تست-سوم.jpg", "image/jpeg", thirdJpeg);
  const d3 = await json(up3);
  ok(up3.ok && d3?.ok === true, "آپلود JPEG دوم → ok", `status=${up3.status}`);
  const id3 = String(d3?.items?.[0]?.id ?? "");
  const rn2 = await fetch(`${BASE}/api/admin/media/rename`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ id: id3, name: "تست-rename-واقعی" }),
  });
  const rn2d = await json(rn2);
  ok(rn2.ok && rn2d?.ok === true, "تغییر نام به نام تکراری → ok", `status=${rn2.status}`);
  ok(String(rn2d?.url ?? "").includes("تست-rename-واقعی-2."), "نام تکراری → پسوند -2", String(rn2d?.url ?? "").split("/").pop());

  /* ── M5: بدون نشست ── */
  section("M5) بدون نشست → رد");
  const noAuth = await fetch(`${BASE}/api/admin/media/rename`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: id1, name: "نباید-عوض-شود" }),
  });
  ok(noAuth.status === 401, "بدون نشست → 401", `status=${noAuth.status}`);

  /* ── M6: پاک‌سازی ── */
  section("M6) پاک‌سازی");
  const rows = await prisma.galleryImage.findMany({ where: { folder: "تست-خودکار" } });
  for (const r of rows) {
    await unlink(diskPath(r.url)).catch(() => {});
    await prisma.galleryImage.delete({ where: { id: r.id } }).catch(() => {});
  }
  await prisma.setting.deleteMany({ where: { key: SET_KEY } });
  const leftover = await prisma.galleryImage.count({ where: { folder: "تست-خودکار" } });
  ok(leftover === 0, "رکوردها و فایل‌های آزمایشی حذف شدند");
  ok(!(await exists(diskPath(newUrl))), "فایل rename‌شده هم پاک شد");
}

main()
  .then(() => {
    console.log(`\n${failures === 0 ? "✅ همهٔ بررسی‌ها موفق" : `❌ ${failures} بررسی ناموفق`} (${checks} بررسی)\n`);
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
