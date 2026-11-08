#!/usr/bin/env bun
/** تست خروجی CSV نسخهٔ ۳ — ساختار چندبخشی + BOM + فایل نمونه در download */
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
const pv = createHmac("sha256", SECRET).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
const token = sign({ uid: admin.id, role: admin.role, exp: Date.now() + 10 * 60_000, pv });
await prisma.$disconnect();

const res = await fetch(`${BASE}/api/admin/visits?days=30&format=csv`, {
  headers: { cookie: `cg_session=${token}` },
});
console.log("status:", res.status, "| content-type:", res.headers.get("content-type"), "| disposition:", res.headers.get("content-disposition"));
const buf = new Uint8Array(await res.arrayBuffer());
const hasBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
console.log("BOM:", hasBom);
const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(buf);
console.log("───── محتوا ─────");
console.log(text);
await Bun.write("download/visit-report-sample.csv", buf);
console.log("───── نمونه در download/visit-report-sample.csv ذخیره شد ─────");
