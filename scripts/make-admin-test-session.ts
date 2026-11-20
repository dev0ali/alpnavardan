/**
 * ساخت نشست تست ادمین (فقط برای اسموک‌تست APIهای ادمین در محیط dev).
 * - رمز ادمین دست نمی‌خورد؛ فقط یک ردیف MemberSession موقت ساخته می‌شود.
 * - توکن در /tmp/admin-test-token.txt ذخیره می‌شود (خارج از ریپو).
 * - در پایان تست با cleanup-admin-session.ts پاک می‌شود.
 */
import { db } from "../src/lib/db";
import { createSession } from "../src/lib/auth";
import { ADMIN_EMAIL } from "../src/lib/admin-auth";
import { writeFileSync } from "node:fs";

const admin = await db.member.findFirst({ where: { email: ADMIN_EMAIL } });
if (!admin) {
  console.error("ADMIN_NOT_FOUND");
  process.exit(1);
}
if (admin.role !== "admin") {
  console.error("ADMIN_ROLE_INVALID:" + admin.role);
  process.exit(1);
}
const cookie = await createSession(admin, { ip: "127.0.0.1", userAgent: "qa-smoke-test" });
writeFileSync("/tmp/admin-test-token.txt", cookie.value);
console.log("OK session created for admin user", admin.id, "sid row written; token saved to /tmp/admin-test-token.txt");
