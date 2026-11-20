/**
 * make-member-session — ساخت نشست تستی برای یک عضو «معمولی» (role=member)
 * تا بتوان API نشان‌ها را با کاربر واقعی تست کرد (فقط dev).
 * خروجی: /tmp/member-session.txt (توکن cg_session) و /tmp/member-session-id.txt
 */
import { createHmac, randomBytes } from "node:crypto";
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

const SESSION_TTL_MS = 1000 * 60 * 30; // ۳۰ دقیقه برای تست کافی است

const db = new PrismaClient();
const member = await db.member.findFirst({ where: { role: "member", isActive: true } });
if (!member) {
  console.error("no active member found");
  process.exit(1);
}

const sid = randomBytes(12).toString("base64url");
await db.memberSession.create({
  data: {
    id: sid,
    memberId: member.id,
    ip: "127.0.0.1",
    device: "دسکتاپ",
    browser: "تست",
    lastSeenAt: new Date(),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  },
});

// توکن امضاشده — همان ساختار signSession در src/lib/auth.ts
const pv = createHmac("sha256", secret).update(`pw:${member.passwordHash}`).digest("base64url").slice(0, 22);
const body = Buffer.from(
  JSON.stringify({
    uid: member.id,
    role: member.role,
    exp: Date.now() + SESSION_TTL_MS,
    pv,
    sid,
  })
).toString("base64url");
const sig = createHmac("sha256", secret).update(body).digest("base64url");
const token = `${body}.${sig}`;

writeFileSync("/tmp/member-session.txt", token);
writeFileSync("/tmp/member-session-id.txt", member.id);
console.log("member session created for:", member.fullName, "| role:", member.role);
await db.$disconnect();
