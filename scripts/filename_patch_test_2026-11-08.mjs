/**
 * filename-patch-test — تست سرتاسری قابلیت‌های نام‌گذاری فایل (۲۰۲۶-۱۱-۰۸، فقط dev):
 *  ۱) فینگلیش واحد (lib/filename)
 *  ۲) آپلود مدرک کاربر → نام کاملاً تصادفی + برچسب = نام مدرک
 *  ۳) آپلود مدرک ادمین → نام کاملاً تصادفی
 *  ۴) آپلود رسانه با نام فارسی → نام فینگلیش روی دیسک
 *  ۵) آپلود GPX با نام فارسی → نام فینگلیش + ویرایش نام فایل در PUT
 * هیچ secret ای چاپ نمی‌شود؛ فقط PASS/FAIL. در پایان همهٔ دادهٔ تست پاک می‌شود.
 */
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { readFileSync, existsSync, unlinkSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { finglish, finglishFileBase, randomDocFileName } from "../src/lib/filename";

const db = new PrismaClient();
const secret = readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();
const BASE = "http://localhost:3000";
const ROOT = "/home/z/my-project";

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `s1$${salt}$${hash}`;
}

function tokenFor(member) {
  const pv = createHmac("sha256", secret).update(`pw:${member.passwordHash}`).digest("base64url").slice(0, 22);
  const payload = { uid: member.id, role: member.role, exp: Date.now() + 6 * 60 * 60 * 1000, pv };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

const results = [];
const check = (name, cond, extra = "") =>
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);

async function api(path, { method = "GET", token, body, form } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { "x-session-token": token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(form ? { body: form } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

/* ── ۱) فینگلیش واحد ── */
{
  const cases = [
    ["قله توچال از ولنجک.gpx", "qlh-tvchal-az-vlnjk"],
    ["تصویر شمالی.jpg", "tsvir-shmali"],
    ["کارت ملی ۱۴۰۳.png", "kart-mli-1403"],
    ["سلام دنیا hello 123.webp", "slam-dnia-hello-123"],
    ["🚀 فایل?.pdf", "fail"],
    ["المپیک__نشانه.png", "almpik-nshanh"],
    ["قله دماوند مسیرجبهه جنوبی", "qlh-dmavnd-msirjbhh-jnvbi"],
  ];
  for (const [inp, want] of cases) {
    const got = finglishFileBase(inp, "file");
    check(`finglish(${JSON.stringify(inp.slice(0, 24))})`, got === want, got);
  }
  check("finglish() متن خالص", finglish("سبلان") === "sblan", finglish("سبلان"));
  const r = randomDocFileName("webp", "cmupmino");
  check("randomDocFileName با پیشوند", /^cmupmino-[a-z0-9]{14}\.webp$/.test(r), r);
  check("randomDocFileName بدون پیشوند", /^[a-z0-9]{14}\.pdf$/.test(randomDocFileName("pdf")));
}

const admin = await db.member.findFirst({ where: { role: "admin" } });
const adminTok = tokenFor(admin);

/* تصویر تستی واقعی (بازتولید اجباری از آن رد نمی‌شود) */
const pngBytes = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#3a7d5d" } }).png().toBuffer();

/* ── ۲) آپلود مدرک کاربر → نام تصادفی ── */
{
  const testMember = await db.member.create({
    data: {
      fullName: "کاربر تست نام تصادفی", firstName: "کاربر", lastName: "تست",
      email: `rnd-doc-test-${Date.now()}@local.test`, phone: "09120000001",
      role: "member", passwordHash: hashPassword("TestMember#2026"),
      nationalId: "", birthLabel: "", plan: "", city: "", experience: "", trackingCode: "",
      docsJson: JSON.stringify([{ id: "tpl-test-rnd", name: "کارت ملی", kind: "receive", global: true, userFile: null, userStatus: "none", adminFile: null }]),
    },
  });
  const tok = tokenFor(testMember);
  const form = new FormData();
  form.append("file", new File([pngBytes], "اسکن کارت ملی من.jpg", { type: "image/jpeg" }));
  form.append("docId", "tpl-test-rnd");
  const r = await api("/api/auth/docs", { method: "POST", token: tok, form });
  check("docs upload → ok", r.status === 200 && r.json?.ok, JSON.stringify(r.json).slice(0, 80));
  const url = r.json?.doc?.userFile?.url ?? "";
  const fn = decodeURIComponent(url.split("/").pop() ?? "");
  check("نام فایل تصادفی (id8-rand14)", new RegExp(`^${testMember.id.slice(0, 8)}-[a-z0-9]{14}\\.jpg$`).test(fn), fn);
  check("نام اصلی در نام فایل نیست", !fn.includes("اسکن") && !fn.includes("kart"));
  check("برچسب = نام مدرک", r.json?.doc?.userFile?.name === "کارت ملی", r.json?.doc?.userFile?.name);
  check("فایل روی دیسک هست", existsSync(`${ROOT}/db/uploads/docs/${fn}`));
  // دانلود با توکن خود کاربر
  const dl = await fetch(BASE + url, { headers: { "x-session-token": tok } });
  check("دانلود مدرک با نشست مالک", dl.status === 200, `got ${dl.status}`);
  // docsJson در DB برچسب درست دارد
  const after = await db.member.findUnique({ where: { id: testMember.id }, select: { docsJson: true } });
  const entry = JSON.parse(after.docsJson)[0];
  check("docsJson: url و برچسب تازه", entry.userFile.url === url && entry.userFile.name === "کارت ملی");
  // پاک‌سازی
  try { unlinkSync(`${ROOT}/db/uploads/docs/${fn}`); } catch { /* بی‌اهمیت */ }
  await db.member.delete({ where: { id: testMember.id } });
}

/* ── ۳) آپلود مدرک ادمین → نام تصادفی ── */
{
  const form = new FormData();
  form.append("file", new File([pngBytes], "گواهی بیمه ورزشی.jpg", { type: "image/jpeg" }));
  const r = await api("/api/admin/users/docs", { method: "POST", token: adminTok, form });
  check("admin docs upload → ok", r.status === 200 && r.json?.ok, JSON.stringify(r.json).slice(0, 80));
  const fn = decodeURIComponent((r.json?.url ?? "").split("/").pop() ?? "");
  check("نام ادمین تصادفی", /^[a-z0-9]{14}\.jpg$/.test(fn), fn);
  check("نام اصلی نیست", !fn.includes("bimeh") && !fn.includes("گواهی"));
  check("فایل روی دیسک هست", existsSync(`${ROOT}/db/uploads/docs/${fn}`));
  try { unlinkSync(`${ROOT}/db/uploads/docs/${fn}`); } catch { /* بی‌اهمیت */ }
}

/* ── ۴) رسانه با نام فارسی → فینگلیش ── */
{
  const form = new FormData();
  form.append("file", new File([pngBytes], "عکس قله توچال ۱۲.jpg", { type: "image/jpeg" }));
  const r = await api("/api/admin/media", { method: "POST", token: adminTok, form });
  check("media upload → ok", r.status === 200 && r.json?.ok, JSON.stringify(r.json).slice(0, 100));
  const url = r.json?.items?.[0]?.url ?? "";
  const fn = url.split("/").pop() ?? "";
  check("نام رسانه فینگلیش", fn === "aks-qlh-tvchal-12.jpg", fn);
  check("فایل رسانه روی دیسک", existsSync(`${ROOT}/public${url}`));
  // پاک‌سازی
  await db.galleryImage.deleteMany({ where: { url } });
  try { unlinkSync(`${ROOT}/public${url}`); } catch { /* بی‌اهمیت */ }
}

/* ── ۵) GPX: آپلود فینگلیش + ویرایش نام فایل ── */
{
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>t</name><trkseg>
<trkpt lat="35.70" lon="51.40"><ele>1900</ele></trkpt>
<trkpt lat="35.75" lon="51.45"><ele>2100</ele></trkpt>
<trkpt lat="35.80" lon="51.50"><ele>2500</ele></trkpt>
</trkseg></trk></gpx>`;
  const form = new FormData();
  form.append("file", new File([gpx], "قله تستی مسیر شمالی.gpx", { type: "application/gpx+xml" }));
  form.append("name", "مسیر تست نام‌گذاری");
  const r = await api("/api/admin/tracks", { method: "POST", token: adminTok, form });
  check("track upload → ok", r.status === 200 && r.json?.ok, JSON.stringify(r.json).slice(0, 100));
  const item = r.json?.item ?? {};
  const url = item.fileUrl ?? "";
  const fn = url.split("/").pop() ?? "";
  check("نام GPX فینگلیش", fn === "qlh-tsti-msir-shmali.gpx", fn);
  check("originalName = نام امن", item.originalName === fn, item.originalName);
  check("فایل GPX روی دیسک", existsSync(`${ROOT}/public${url}`));

  // آپلود دوم با همان نام → تداخل → پسوند -2 (نباید فایل اول بازنویسی شود)
  const form2 = new FormData();
  form2.append("file", new File([gpx], "قله تستی مسیر شمالی.gpx", { type: "application/gpx+xml" }));
  form2.append("name", "مسیر تست دوم");
  const r3 = await api("/api/admin/tracks", { method: "POST", token: adminTok, form: form2 });
  const url3 = r3.json?.item?.fileUrl ?? "";
  check("تداخل نام → پسوند -2", url3.split("/").pop() === "qlh-tsti-msir-shmali-2.gpx", url3.split("/").pop());
  check("فایل اول دست‌نخورده", existsSync(`${ROOT}/public${url}`));

  // ویرایش نام فایل از تب اطلاعات مسیر
  const r2 = await api(`/api/admin/tracks?id=${item.id}`, { method: "PUT", token: adminTok, body: { fileName: "تست نام تازه" } });
  check("track rename → ok", r2.status === 200 && r2.json?.ok, JSON.stringify(r2.json).slice(0, 100));
  const url2 = r2.json?.item?.fileUrl ?? "";
  const fn2 = url2.split("/").pop() ?? "";
  check("نام جدید فینگلیش شد", fn2 === "tst-nam-tazh.gpx", fn2);
  check("فایل قبلی رفته/جدید آمده", !existsSync(`${ROOT}/public${url}`) && existsSync(`${ROOT}/public${url2}`));
  check("originalName هم‌گام شد", r2.json?.item?.originalName === fn2);

  // پاک‌سازی
  for (const u of [url2, url3]) {
    await db.track.deleteMany({ where: { fileUrl: u } });
    try { unlinkSync(`${ROOT}/public${u}`); } catch { /* بی‌اهمیت */ }
  }
}

await db.$disconnect();
const fails = results.filter((r) => r.startsWith("FAIL"));
console.log("\n──────────");
console.log(results.join("\n"));
console.log("──────────");
console.log(`${results.length - fails.length}/${results.length} PASS`);
process.exit(fails.length ? 1 : 0);
