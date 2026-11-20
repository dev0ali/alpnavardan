/**
 * بازتولید مشکل ۲۰۲۶-۱۱-۰۸: بعد از Rename رسانه، آدرس جدید ۴۰۴ می‌دهد؟
 *
 * R1  آپلود عکس تستی → GET نشانی → باید ۲۰۰ باشد
 * R2  rename به نام انگلیسی → GET نشانی جدید → وضعیت؟
 * R3  rename به نام فارسی → GET نشانی جدید → وضعیت؟ (خام و percent-encoded)
 * R4  rename با نیم‌فاصله (ZWNJ) → GET → وضعیت؟
 * R5  بررسی تطابق url رکورد با نام واقعی فایل روی دیسک
 * R6  پاک‌سازی
 *
 * اجرا: bun scripts/repro_rename_404.ts
 */
import { PrismaClient } from "@prisma/client";
import { createHmac } from "node:crypto";
import { readFile, unlink, access, readdir } from "node:fs/promises";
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

async function adminCookie(): Promise<string> {
  const admin = await prisma.member.findFirst({ where: { role: "admin" } });
  if (!admin) throw new Error("no admin member");
  const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
  const payload = { uid: admin.id, role: admin.role, exp: Date.now() + 2 * 60 * 60 * 1000, pv };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `cg_session=${body}.${sig}`;
}

async function upload(cookie: string, name: string) {
  const bytes = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#b45309" } })
    .jpeg()
    .toBuffer();
  const fd = new FormData();
  fd.append("file", new File([bytes], name, { type: "image/jpeg" }));
  fd.append("folder", "تست-rename404");
  const res = await fetch(`${BASE}/api/admin/media`, { method: "POST", headers: { cookie }, body: fd });
  return res;
}

const diskPath = (url: string) => path.join(ROOT, "public", url.replace(/^\//, ""));
const exists = async (p: string) => access(p).then(() => true, () => false);

/** GET با هم حالت خام و هم percent-encoded بررسی می‌شود */
async function getStatus(url: string): Promise<{ raw: number; enc: number }> {
  const raw = await fetch(`${BASE}${url}`, { redirect: "manual" }).then((r) => r.status).catch((e) => `ERR:${e.message}`);
  const enc = await fetch(`${BASE}${encodeURI(url)}`, { redirect: "manual" })
    .then((r) => r.status)
    .catch((e) => `ERR:${e.message}`);
  return { raw: raw as any, enc: enc as any };
}

async function rename(cookie: string, id: string, name: string) {
  const res = await fetch(`${BASE}/api/admin/media/rename`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ id, name }),
  });
  return { res, d: await json(res) };
}

async function main() {
  section("R0) پیش‌شرط‌ها");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping?.ok) return;
  const cookie = await adminCookie();

  /* ── R1: آپلود و GET ── */
  section("R1) آپلود → GET نشانی اولیه");
  const up = await upload(cookie, "prologue.jpg");
  const d = await json(up);
  ok(up.ok && d?.ok === true, "آپلود → ok", `status=${up.status}`);
  const id = String(d?.items?.[0]?.id ?? "");
  let url = String(d?.items?.[0]?.url ?? "");
  console.log("   url:", url);
  const s0 = await getStatus(url);
  ok(s0.raw === 200, "GET نشانی اولیه (raw) → 200", `raw=${s0.raw}`);
  ok(s0.enc === 200, "GET نشانی اولیه (encoded) → 200", `enc=${s0.enc}`);

  /* ── R2: rename انگلیسی ── */
  section("R2) Rename به نام انگلیسی");
  const rn1 = await rename(cookie, id, "renamed-english-test");
  ok(rn1.res.ok && rn1.d?.ok === true, "rename → ok", `status=${rn1.res.status} url=${rn1.d?.url}`);
  url = String(rn1.d?.url ?? url);
  const s1 = await getStatus(url);
  ok(await exists(diskPath(url)), "فایل جدید روی دیسک هست", url);
  ok(s1.raw === 200, "GET نشانی جدید انگلیسی (raw) → 200", `raw=${s1.raw}`);
  ok(s1.enc === 200, "GET نشانی جدید انگلیسی (encoded) → 200", `enc=${s1.enc}`);

  /* ── R3: rename فارسی ── */
  section("R3) Rename به نام فارسی");
  const rn2 = await rename(cookie, id, "تست-نام-فارسی");
  ok(rn2.res.ok && rn2.d?.ok === true, "rename فارسی → ok", `status=${rn2.res.status} url=${rn2.d?.url}`);
  url = String(rn2.d?.url ?? url);
  const s2 = await getStatus(url);
  ok(await exists(diskPath(url)), "فایل فارسی روی دیسک هست", url);
  ok(s2.raw === 200, "GET نشانی فارسی (raw) → 200", `raw=${s2.raw}`);
  ok(s2.enc === 200, "GET نشانی فارسی (encoded) → 200", `enc=${s2.enc}`);

  /* ── R4: نیم‌فاصله ── */
  section("R4) Rename با نیم‌فاصله (ZWNJ U+200C)");
  const rn3 = await rename(cookie, id, "تست‌نیم‌فاصله");
  ok(rn3.res.ok && rn3.d?.ok === true, "rename نیم‌فاصله → ok", `status=${rn3.res.status}`);
  url = String(rn3.d?.url ?? url);
  const hasZwnj = url.includes("\u200C");
  console.log("   url (با ZWNJ?):", hasZwnj ? `${url.slice(0, -10)}…[شامل ZWNJ]` : url);
  console.log("   hex نام فایل:", Buffer.from(url.split("/").pop() ?? "", "utf8").toString("hex").match(/.{1,2}/g)?.slice(-6).join(" "));
  const s3 = await getStatus(url);
  ok(await exists(diskPath(url)), "فایل با نیم‌فاصله روی دیسک هست");
  ok(s3.raw === 200, "GET نشانی با نیم‌فاصله (raw) → 200", `raw=${s3.raw}`);
  ok(s3.enc === 200, "GET نشانی با نیم‌فاصله (encoded) → 200", `enc=${s3.enc}`);

  /* ── R5: تطابق رکورد و دیسک ── */
  section("R5) وضعیت نهایی رکورد ↔ دیسک ↔ پوشه");
  const row = await prisma.galleryImage.findUnique({ where: { id } });
  ok(row?.url === url, "url رکورد = آخرین نشانی", row?.url);
  const dir = path.dirname(diskPath(url));
  const files = await readdir(dir);
  const mine = files.filter((f) => f.includes("تست") || f.includes("renamed") || f.includes("prologue"));
  console.log("   فایل‌های مرتبط در پوشه:", mine);

  /* ── R6: پاک‌سازی ── */
  section("R6) پاک‌سازی");
  const rows = await prisma.galleryImage.findMany({ where: { folder: "تست-rename404" } });
  for (const r of rows) {
    await unlink(diskPath(r.url)).catch(() => {});
    await prisma.galleryImage.delete({ where: { id: r.id } }).catch(() => {});
  }
  ok((await prisma.galleryImage.count({ where: { folder: "تست-rename404" } })) === 0, "رکوردهای آزمایشی حذف شدند");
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
