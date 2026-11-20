#!/usr/bin/env bun
/** تست دستی سریع API گزارش بازدید نسخهٔ ۳ — خروجی JSON برای بازبینی چشمی */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const BASE = "http://localhost:3000";
const SECRET = readFileSync("db/.auth-secret", "utf8").trim();
const prisma = new PrismaClient();

const b64u = (s) => Buffer.from(s, "utf8").toString("base64url");
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};
const admin = await prisma.member.findFirst({ where: { role: "admin", isActive: true } });
const pv = createHmac("sha256", SECRET)
  .update(`pw:${admin.passwordHash}`)
  .digest("base64url")
  .slice(0, 22);
const token = sign({ uid: admin.id, role: admin.role, exp: Date.now() + 10 * 60_000, pv });
await prisma.$disconnect();

const res = await fetch(`${BASE}/api/admin/visits?days=90`, {
  headers: { cookie: `cg_session=${token}` },
});
console.log("status:", res.status);
const data = await res.json();
console.log(JSON.stringify({
  ok: data.ok,
  from: data.from,
  to: data.to,
  days: data.days,
  totals: data.totals,
  topPages: (data.topPages ?? []).slice(0, 10),
  devices: data.devices,
  browsers: data.browsers,
  referrers: data.referrers,
  botBreakdown: data.botBreakdown,
  visitors: data.visitors,
  perDaySample: (data.perDay ?? []).slice(-3),
}, null, 1));
