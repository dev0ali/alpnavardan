/**
 * پاک‌سازی نشست تست ادمین (پس از پایان QA).
 * فقط ردیف MemberSession مربوط به توکن /tmp/admin-test-token.txt را حذف می‌کند.
 */
import { db } from "../src/lib/db";
import { readFileSync, unlinkSync, existsSync } from "node:fs";

const tokenPath = "/tmp/admin-test-token.txt";
if (!existsSync(tokenPath)) {
  console.log("no test session to clean");
  process.exit(0);
}
const token = readFileSync(tokenPath, "utf8").trim();
// sid بعد از آخرین نقطهٔ امضای payload است: base64(payload).signature — payload شامل sid
const parts = token.split(".");
let sid: string | null = null;
for (const p of parts) {
  try {
    const json = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    if (json && typeof json.sid === "string") sid = json.sid;
  } catch {
    /* not the payload part */
  }
}
if (sid) {
  const r = await db.memberSession.deleteMany({ where: { id: sid } });
  console.log("deleted test session rows:", r.count);
} else {
  console.log("could not extract sid — nothing deleted");
}
await db.$disconnect();
unlinkSync(tokenPath);
console.log("token file removed");
