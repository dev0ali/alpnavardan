#!/usr/bin/env bun
/** تست زندهٔ لغو برنامه: ساخت برنامه+ثبت‌نام آزمایشی، لغو از API، بررسی اعلان، پاک‌سازی */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();
const BASE = "http://localhost:3000";

async function token() {
  const SECRET = readFileSync("db/.auth-secret", "utf8").trim();
  const admin = await p.member.findFirst({ where: { role: "admin", isActive: true } });
  if (!admin) throw new Error("no admin");
  const b64u = (s: string) => Buffer.from(s, "utf8").toString("base64url");
  const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
  const body = b64u(JSON.stringify({ uid: admin.id, role: admin.role, exp: Date.now() + 10 * 60_000, pv }));
  return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
}

async function main() {
  const t = await token();
  const member = await p.member.findFirst({ where: { role: "member" }, select: { id: true } });
  if (!member) throw new Error("no member");

  // ۱) برنامه آزمایشی
  const prog = await p.program.create({ data: {
    slug: "test-cancel-prog", title: "برنامه تست لغو", peakName: "دماوند", category: "کوهنوردی",
    province: "تهران", difficulty: "متوسط", status: "در حال ثبت‌نام",
    durationDays: 1, nights: 0, maxAlt: 4000, priceMember: 0, priceGuest: 0,
    startDateLabel: "۲۹ آذر", endDateLabel: "", startISO: "2026-12-20",
    regDeadlineLabel: "", capacity: 10, booked: 0, reviewsCount: 0, rating: 0,
    image: "", summary: "", description: "", itinerary: "", meals: "", gear: "",
    faq: "", includes: "", excludes: "", guide: "",
  }});
  // ۲) ثبت‌نام فعال
  const b = await p.booking.create({ data: {
    programSlug: "test-cancel-prog", memberId: member.id, fullName: "تست لغو کننده",
    phone: "09129992222", email: "", guests: 1, companionsJson: "[]", hasVehicle: false,
    note: "", trackingCode: "CANCELTEST1", status: "تاییدشده",
  }});

  // ۳) لغو برنامه از API
  const res = await fetch(`${BASE}/api/admin/programs`, {
    method: "PUT",
    headers: { cookie: `cg_session=${t}`, "content-type": "application/json" },
    body: JSON.stringify({ id: prog.id, slug: prog.slug, title: prog.title, peakName: prog.peakName, category: prog.category, province: prog.province, difficulty: "متوسط", status: "لغو شده", durationDays: 1, nights: 0, maxAlt: 4000, priceMember: 0, priceGuest: 0, startDateLabel: "۲۹ آذر", endDateLabel: "", startISO: "2026-12-20", capacity: 10, booked: 0 }),
  });
  console.log("cancel API:", res.status);
  await new Promise((r) => setTimeout(r, 1500));

  // ۴) بررسی اعلان
  const n = await p.notification.findFirst({ where: { dedupeKey: `program-cancel-booking:${b.id}` } });
  console.log("CANCEL NOTIF:", n ? JSON.stringify({ title: n.title, body: n.body, audience: n.audience }) : "NOT FOUND");
  const b2 = await p.booking.findUnique({ where: { id: b.id } });
  console.log("booking status now:", b2?.status);

  // ۵) پاک‌سازی کامل
  await p.notificationRead.deleteMany({ where: { notificationId: { in: (await p.notification.findMany({ where: { OR: [{ dedupeKey: `program-cancel-booking:${b.id}` }, { link: "/programs/test-cancel-prog" }] }, select: { id: true } })).map((x) => x.id) } } });
  await p.notification.deleteMany({ where: { OR: [{ dedupeKey: `program-cancel-booking:${b.id}` }, { link: "/programs/test-cancel-prog" }] } });
  await p.booking.delete({ where: { id: b.id } });
  await p.program.delete({ where: { id: prog.id } });
  console.log("cleanup done");
  await p.$disconnect();
}

main();
