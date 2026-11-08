import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import path from "node:path";

/** تأیید رمز حساب مدیر جاری (برای عملیات حساس بکاپ و ریستور). */
export async function verifyAdminPassword(userId: string, password: string): Promise<boolean> {
  if (!password) return false;
  const member = await db.member.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  return !!member && member.passwordHash !== "" && verifyPassword(password, member.passwordHash);
}

export function publicDir(): string {
  return path.join(process.cwd(), "public");
}
