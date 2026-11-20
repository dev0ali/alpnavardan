/**
 * Mint a local testing session for the site admin (dev-server verification).
 * Reads the session secret (env AUTH_SECRET or db/.auth-secret), creates a
 * MemberSession row for the active admin member and writes the signed cookie
 * token to /tmp/cg_session.txt (never printed to stdout).
 */
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

function loadEnv() {
  try {
    for (const line of readFileSync("/home/z/my-project/.env", "utf8").split("\n")) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}
loadEnv();

const secret =
  (process.env.AUTH_SECRET ?? "").trim() || readFileSync("/home/z/my-project/db/.auth-secret", "utf8").trim();

const b64u = (s) => Buffer.from(s).toString("base64url");
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
};
const fingerprint = (hash) => createHmac("sha256", secret).update(`pw:${hash}`).digest("base64url").slice(0, 22);

const member = await db.member.findFirst({ where: { role: "admin", isActive: true } });
if (!member) {
  console.error("no active admin member found");
  process.exit(1);
}
const TTL = 60 * 60 * 24 * 30;
const now = Date.now();
const row = await db.memberSession.create({
  data: {
    memberId: member.id,
    ip: "127.0.0.1",
    device: "desktop",
    browser: "other",
    lastSeenAt: new Date(now),
    expiresAt: new Date(now + TTL * 1000),
  },
});
const token = sign({
  uid: member.id,
  role: member.role,
  exp: now + TTL * 1000,
  pv: fingerprint(member.passwordHash),
  sid: row.id,
});
writeFileSync("/tmp/cg_session.txt", token, { mode: 0o600 });
console.log(`session minted for member id=${member.id.slice(0, 8)}… role=${member.role}`);
await db.$disconnect();
