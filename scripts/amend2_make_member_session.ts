/**
 * نشست تست «کاربر عادی» برای اسموک‌تست بند ۵ (فقط dev).
 * از یکی از اعضای واقعیِ فعال نشست می‌سازد (فقط ردیف MemberSession؛
 * هیچ دادهٔ عضو تغییر نمی‌کند). توکن در /tmp/member-test-token.txt.
 */
import { db } from "../src/lib/db";
import { createSession } from "../src/lib/auth";
import { writeFileSync } from "node:fs";

const m = await db.member.findFirst({
  where: { role: "member", isActive: true },
  orderBy: { createdAt: "desc" },
});
if (!m) {
  console.error("NO_ACTIVE_MEMBER");
  process.exit(1);
}
const cookie = await createSession(m, { ip: "127.0.0.1", userAgent: "amend2-smoke" });
writeFileSync("/tmp/member-test-token.txt", cookie.value);
writeFileSync("/tmp/member-test-id.txt", m.id);
console.log("OK member session:", m.id, m.fullName);
