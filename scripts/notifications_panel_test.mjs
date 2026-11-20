#!/usr/bin/env bun
// تست end-to-end قابلیت‌های جدید پیام:
//  A) پیام خوش‌آمدگویی خودکار بعد از ثبت‌نام سایت (audience=user, kind=admin-message)
//  B) صفحه‌بندی باکس «پیام‌های ارسالی»: ۶ در صفحهٔ ۱، هفتم به صفحهٔ ۲ + total
//  C) حل نام مخاطبان پیام شخصی (recipients) در خروجی broadcasts
//  D) DELETE پیام ارسالی: حذف + ردِ حالت‌های خطا + محافظت kind
//  E) ثبت‌نام idempotent نیست ولی خوش‌آمد هست: dedupeKey یکتا per member
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

/* ─── سازندهٔ توکن نشست ─── */
const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};
const tokenFor = (m) => {
  const pv = createHmac("sha256", SECRET).update(`pw:${m.passwordHash}`).digest("base64url").slice(0, 22);
  return sign({ uid: m.id, role: m.role, exp: Date.now() + 10 * 60_000, pv });
};
const H = (m) => ({ "content-type": "application/json", cookie: `cg_session=${tokenFor(m)}` });

const admin = await db.member.findFirst({ where: { role: "admin", isActive: true } });
if (!admin) throw new Error("ادمین فعال پیدا نشد");
const member = await db.member.findFirst({ where: { role: "member", isActive: true } });
if (!member) throw new Error("عضو عادی فعال پیدا نشد");
const member2 = (await db.member.findMany({ where: { role: "member", isActive: true } }))[1];
if (!member2 || member2.id === member.id) throw new Error("عضو دوم لازم است");

/* ═══ A) خوش‌آمدگویی بعد از ثبت‌نام ═══ */
console.log("\n── A) پیام خوش‌آمدگویی تازه‌وارد ──");
const stamp = Date.now();
const regRes = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    name: "تست خوش آمدگویی",
    identifier: `0912${String(stamp).slice(-7)}`,
    email: `welcome-test-${stamp}@example.com`,
    password: "TestPass1234",
  }),
});
const regJson = await regJsonSafe(regRes);
async function regJsonSafe(r) { try { return await r.json(); } catch { return null; } }
check("A0: ثبت‌نام موفق", regRes.status === 200 && regJson?.ok === true, `status=${regRes.status}`);
const newUser = regJson?.user;
if (newUser?.id) {
  // برای توکن نشست، هش رمز از DB خوانده می‌شود (پاسخ ثبت‌نام passwordHash ندارد)
  const newUserRow = await db.member.findUnique({ where: { id: newUser.id } });
  const welcome = await db.notification.findFirst({
    where: { audience: "user", memberId: newUser.id, kind: "admin-message" },
  });
  check("A1: اعلان خوش‌آمدگویی ساخته شد", !!welcome);
  check("A2: dedupeKey بر پایهٔ عضو", welcome?.dedupeKey === `welcome:${newUser.id}`, welcome?.dedupeKey ?? "-");
  check("A3: فرستندهٔ خودکار", welcome?.actor === "خوش‌آمدگویی خودکار", welcome?.actor ?? "-");
  check("A4: عنوان خوش‌آمد", !!welcome?.title?.includes("خوش آمدید"), welcome?.title ?? "-");
  // در صندوق خود کاربر دیده شود
  const inbox = await fetch(`${BASE}/api/notifications?limit=10`, { headers: H(newUserRow) });
  const inboxJson = await inbox.json();
  check(
    "A5: خوش‌آمدگویی در صندوق خود کاربر است",
    (inboxJson.items ?? []).some((n) => n.id === welcome?.id)
  );
  // دوباره صدا زدن → dedupe نمی‌گذارد تکرار شود
  const again = await db.notification.count({ where: { audience: "user", memberId: newUser.id, kind: "admin-message" } });
  check("A6: فقط یک خوش‌آمدگویی", again === 1, `count=${again}`);
}

/* ═══ B) صفحه‌بندی پیام‌های ارسالی ═══ */
console.log("\n── B) صفحه‌بندی باکس پیام‌های ارسالی ──");
// تعداد فعلی + پیام‌های تستی تا بالای ۷ برسیم
const before = await db.notification.count({ where: { kind: "admin-message" } });
const need = Math.max(0, 7 - before);
const testIds = [];
for (let i = 0; i < need; i++) {
  const r = await db.notification.create({
    data: { audience: "all", kind: "admin-message", title: `تست صفحه‌بندی ${i + 1}`, body: `متن تستی ${i + 1}`, actor: "تست" },
  });
  testIds.push(r.id);
}
const total = await db.notification.count({ where: { kind: "admin-message" } });
check("B0: دست‌کم ۷ پیام ارسالی موجود است", total >= 7, `total=${total}`);

const p1 = await (await fetch(`${BASE}/api/admin/notifications?broadcasts=1&limit=6&offset=0`, { headers: H(admin) })).json();
check("B1: صفحهٔ ۱ دقیقاً ۶ پیام", (p1.items ?? []).length === 6, `len=${p1.items?.length}`);
check("B2: total کل برگشت", p1.total === total, `total=${p1.total} vs ${total}`);
check("B3: جدیدترین اول", p1.items[0].createdAt >= p1.items[5].createdAt);
const p2 = await (await fetch(`${BASE}/api/admin/notifications?broadcasts=1&limit=6&offset=6`, { headers: H(admin) })).json();
check("B4: صفحهٔ ۲ بقیه (۱ یا بیشتر)", (p2.items ?? []).length >= 1 && p2.items.length <= 6, `len=${p2.items?.length}`);
check("B5: هیچ هم‌پوشانی بین دو صفحه", !p2.items.some((b) => p1.items.some((x) => x.id === b.id)));
// بدون پارامتر → پیش‌فرض ۶
const pd = await (await fetch(`${BASE}/api/admin/notifications?broadcasts=1`, { headers: H(admin) })).json();
check("B6: پیش‌فرض limit=6", (pd.items ?? []).length === 6, `len=${pd.items?.length}`);
// غیر ادمین → 401 (نقش غیرپنلی؛ guardAdmin این‌طور طراحی شده)
const forbidden = await fetch(`${BASE}/api/admin/notifications?broadcasts=1`, { headers: H(member) });
check("B7: عضو عادی رد می‌شود (401)", forbidden.status === 401, `status=${forbidden.status}`);

/* ═══ C) نام مخاطبان پیام شخصی ═══ */
console.log("\n── C) مخاطبان مشخص ═══");
const personal = await db.notification.create({
  data: {
    audience: "users",
    memberId: `,${member.id},${member2.id},`,
    kind: "admin-message",
    title: "تست مخاطبان",
    body: "متن",
    actor: "تست",
  },
});
testIds.push(personal.id);
const pc = await (await fetch(`${BASE}/api/admin/notifications?broadcasts=1&limit=6&offset=0`, { headers: H(admin) })).json();
const row = (pc.items ?? []).find((b) => b.id === personal.id);
check("C0: پیام شخصی در صفحهٔ ۱", !!row);
check(
  "C1: نام هر دو مخاطب حل شد",
  !!row && row.recipients?.length === 2 && row.recipients.includes(member.fullName) && row.recipients.includes(member2.fullName),
  JSON.stringify(row?.recipients ?? [])
);
const single = await db.notification.create({
  data: { audience: "user", memberId: member.id, kind: "admin-message", title: "تست تک‌مخاطب", body: "متن", actor: "تست" },
});
testIds.push(single.id);
const ps = await (await fetch(`${BASE}/api/admin/notifications?broadcasts=1&limit=6&offset=0`, { headers: H(admin) })).json();
const rowS = (ps.items ?? []).find((b) => b.id === single.id);
check("C2: پیام تک‌مخاطب نام را نشان می‌دهد", rowS?.recipients?.[0] === member.fullName, JSON.stringify(rowS?.recipients ?? []));
const bAll = (ps.items ?? []).find((b) => b.audience === "all");
check("C3: broadcast مخاطب خالی دارد", bAll ? (bAll.recipients ?? []).length === 0 : false);

/* ═══ D) حذف پیام ارسالی ═══ */
console.log("\n── D) حذف پیام ارسالی ──");
// یک سطر خوانده‌شده هم بساز تا cascade سطر read چک شود
await db.notificationRead.create({ data: { notificationId: personal.id, memberId: member.id } });
const del1 = await fetch(`${BASE}/api/admin/notifications`, {
  method: "DELETE",
  headers: H(admin),
  body: JSON.stringify({ id: personal.id }),
});
const del1Json = await del1.json();
check("D0: حذف موفق", del1.status === 200 && del1Json?.ok === true && del1Json?.deleted === 1, `status=${del1.status}`);
check("D1: سطر اعلان حذف شد", (await db.notification.findUnique({ where: { id: personal.id } })) === null);
check(
  "D2: سطرهای خوانده‌شدن هم پاک شدند",
  (await db.notificationRead.count({ where: { notificationId: personal.id } })) === 0
);
// بدون شناسه → 400
const delBad = await fetch(`${BASE}/api/admin/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({}) });
check("D3: بدنهٔ خالی رد می‌شود (400)", delBad.status === 400, `status=${delBad.status}`);
// id ناموجود → 404
const del404 = await fetch(`${BASE}/api/admin/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({ id: "nonexistent" }) });
check("D4: شناسهٔ ناموجود 404", del404.status === 404, `status=${del404.status}`);
// اعلان غیر admin-message محافظت می‌شود
const sysNotif = await db.notification.create({ data: { audience: "all", kind: "system", title: "سیستمی" } });
const delSys = await fetch(`${BASE}/api/admin/notifications`, { method: "DELETE", headers: H(admin), body: JSON.stringify({ id: sysNotif.id }) });
check("D5: اعلان سیستم از این باکس حذف نمی‌شود (404)", delSys.status === 404, `status=${delSys.status}`);
check("D6: اعلان سیستم هنوز سر جایش است", (await db.notification.findUnique({ where: { id: sysNotif.id } })) !== null);
// عضو عادی → 401 (نقش غیرپنلی)
const delMember = await fetch(`${BASE}/api/admin/notifications`, { method: "DELETE", headers: H(member), body: JSON.stringify({ id: single.id }) });
check("D7: عضو عادی رد می‌شود (401)", delMember.status === 401, `status=${delMember.status}`);
// حذف گروهی
const delMulti = await fetch(`${BASE}/api/admin/notifications`, {
  method: "DELETE",
  headers: H(admin),
  body: JSON.stringify({ ids: [single.id, sysNotif.id] }),
});
const delMultiJson = await delMulti.json();
check("D8: حذف گروهی فقط پیام‌های مجاز را می‌برد", delMultiJson?.deleted === 1, `deleted=${delMultiJson?.deleted}`);

/* ═══ پاک‌سازی دادهٔ تستی ═══ */
console.log("\n── پاک‌سازی ──");
if (newUser?.id) {
  await db.notificationRead.deleteMany({ where: { memberId: newUser.id } });
  await db.notification.deleteMany({ where: { audience: "user", memberId: newUser.id } });
  await db.member.delete({ where: { id: newUser.id } });
  check("Z0: کاربر تستی خوش‌آمد حذف شد", (await db.member.findUnique({ where: { id: newUser.id } })) === null);
}
const remaining = testIds.filter(Boolean);
if (remaining.length > 0) {
  await db.notificationRead.deleteMany({ where: { notificationId: { in: remaining } } });
  await db.notification.deleteMany({ where: { id: { in: remaining } } });
}
await db.notification.deleteMany({ where: { id: sysNotif.id } });
check("Z1: پیام‌های تستی حذف شدند", (await db.notification.count({ where: { title: { contains: "تست صفحه‌بندی" } } })) === 0);
check(
  "Z2: هیچ ردی از تست‌ها در اعضا نماند",
  (await db.member.count({ where: { email: { contains: "welcome-test-" } } })) === 0
);

await db.$disconnect();
console.log(`\n${failures === 0 ? "✅ همهٔ تست‌ها پاس شدند" : `❌ ${failures} تست شکست خورد`}`);
process.exit(failures === 0 ? 0 : 1);
