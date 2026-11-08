/**
 * make-test-session — ساخت توکن نشست مدیر برای تست محلی (فقط dev).
 * خروجی در /tmp/cg-session.txt نوشته می‌شود؛ هیچ secret ای چاپ نمی‌شود.
 */
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const env = Object.fromEntries(
  readFileSync("/home/z/my-project/.env", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trimStart().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const secret =
  (env.AUTH_SECRET || "").trim() ||
  readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();

const db = new PrismaClient();
const admin = await db.member.findFirst({ where: { role: "admin" } });
if (!admin) {
  console.error("no admin member found");
  process.exit(1);
}

const pv = createHmac("sha256", secret).update(`pw:${admin.passwordHash}`).digest("base64url").slice(0, 22);
const payload = { uid: admin.id, role: admin.role, exp: Date.now() + 24 * 60 * 60 * 1000, pv };
const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
const sig = createHmac("sha256", secret).update(body).digest("base64url");
writeFileSync("/tmp/cg-session.txt", `${body}.${sig}`, { mode: 0o600 });
console.log("token written for:", admin.fullName);
await db.$disconnect();
