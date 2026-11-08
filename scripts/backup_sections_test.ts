/**
 * تست «انتخاب بخش‌های بکاپ خودکار» (API زمان‌بندی — سیاست ۲۰۲۶-۱۱-۰۸).
 *
 * B1  GET: زمان‌بندی بدون بخش (دادهٔ قدیمی) → sections = همهٔ بخش‌ها (سازگاری)
 * B2  PUT با دو بخش → ذخیره و در GET برمی‌گردد
 * B3  PUT با آرایهٔ خالی → 400
 * B4  PUT بدون sections → بخش‌ها بدون تغییر می‌مانند
 * B5  بازگردانی وضعیت اولیه
 *
 * اجرا: bun scripts/backup_sections_test.ts   (سرور باید روی :3000 روشن باشد)
 */
import { PrismaClient } from "@prisma/client";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

const BASE = "http://localhost:3000";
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

const ALL_KEYS = [
  "users", "bookings", "programs", "reports", "peaks", "tracks", "articles",
  "media", "comments", "polls", "messages", "settings", "audit",
];

async function adminCookie(): Promise<string> {
  const admin = await prisma.member.findFirst({ where: { role: "admin" } });
  if (!admin) throw new Error("no admin member");
  const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
  const payload = { uid: admin.id, role: admin.role, exp: Date.now() + 2 * 60 * 60 * 1000, pv };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `cg_session=${body}.${sig}`;
}

async function main() {
  section("B0) پیش‌شرط‌ها");
  const ping = await fetch(`${BASE}/api/settings`).catch(() => null);
  ok(!!ping && ping.ok, "سرور روی :3000 پاسخ می‌دهد");
  if (!ping?.ok) return;
  const cookie = await adminCookie();

  // وضعیت اولیهٔ سطر Setting برای بازگردانی
  const origRow = await prisma.setting.findUnique({ where: { key: "backup.schedule" } });
  const origValue = origRow?.value ?? null;
  // برای B1 سطر را موقتاً به حالت «بدون sections» قدیمی برمی‌گردانیم
  if (origRow) {
    await prisma.setting.update({
      where: { key: "backup.schedule" },
      data: { value: JSON.stringify({ enabled: false, everyDays: 1, time: "03:00", retention: 5, lastRunAt: null, lastStatus: "", lastFile: null }) },
    });
  }

  section("B1) سازگاری — زمان‌بندی قدیمی بدون sections → همهٔ بخش‌ها");
  const g1 = await json(await fetch(`${BASE}/api/admin/backup/schedule`, { headers: { cookie } }));
  const g1s = g1?.schedule?.sections;
  ok(
    Array.isArray(g1s) && g1s.length === ALL_KEYS.length && ALL_KEYS.every((k) => g1s.includes(k)),
    "GET: sections = همهٔ ۱۳ بخش (پیش‌فرض قدیمی حفظ شد)",
    `len=${Array.isArray(g1s) ? g1s.length : "?"}`
  );

  section("B2) PUT با دو بخش انتخابی");
  const p2 = await fetch(`${BASE}/api/admin/backup/schedule`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ enabled: false, everyDays: 2, time: "04:30", retention: 3, sections: ["users", "settings"] }),
  });
  const p2d = await json(p2);
  ok(p2.ok && p2d?.ok === true, "PUT → ok", `status=${p2.status}`);
  ok(
    Array.isArray(p2d?.schedule?.sections) && p2d.schedule.sections.length === 2 && p2d.schedule.sections.includes("users") && p2d.schedule.sections.includes("settings"),
    "پاسخ PUT فقط دو بخش انتخابی را دارد"
  );
  const stored = await prisma.setting.findUnique({ where: { key: "backup.schedule" } });
  const storedParsed = JSON.parse(stored?.value ?? "{}") as { sections?: string[] };
  ok(
    Array.isArray(storedParsed.sections) && storedParsed.sections.length === 2,
    "در دیتابیس هم دو بخش ذخیره شد"
  );
  const g2 = await json(await fetch(`${BASE}/api/admin/backup/schedule`, { headers: { cookie } }));
  ok(
    Array.isArray(g2?.schedule?.sections) && g2.schedule.sections.join(",") === "users,settings",
    "GET بعد از PUT → همان دو بخش"
  );

  section("B3) PUT با آرایهٔ خالی → 400");
  const p3 = await fetch(`${BASE}/api/admin/backup/schedule`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ enabled: false, everyDays: 2, time: "04:30", retention: 3, sections: [] }),
  });
  ok(p3.status === 400, "بخش‌های خالی → 400", `status=${p3.status}`);

  section("B4) PUT بدون sections → بدون تغییر");
  const p4 = await fetch(`${BASE}/api/admin/backup/schedule`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ enabled: false, everyDays: 3, time: "05:00", retention: 2 }),
  });
  const p4d = await json(p4);
  ok(p4.ok && p4d?.ok === true, "PUT بدون sections → ok", `status=${p4.status}`);
  ok(
    Array.isArray(p4d?.schedule?.sections) && p4d.schedule.sections.join(",") === "users,settings",
    "بخش‌ها دست‌نخورده ماندند"
  );

  section("B5) بازگردانی وضعیت اولیه");
  if (origValue === null) {
    await prisma.setting.deleteMany({ where: { key: "backup.schedule" } }).catch(() => {});
    ok(true, "سطر تستی حذف شد (وضعیت اولیه: بدون سطر)");
  } else {
    await prisma.setting.update({ where: { key: "backup.schedule" }, data: { value: origValue } });
    ok(true, "مقدار اولیهٔ زمان‌بندی برگشت");
  }
  const finalRow = await prisma.setting.findUnique({ where: { key: "backup.schedule" } });
  ok((finalRow?.value ?? null) === origValue, "وضعیت اولیه دقیقاً برقرار شد");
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
