import { NextRequest, NextResponse } from "next/server";
import { apiErr, auditActor, guardAdmin } from "@/lib/admin-helpers";
import { getSessionUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { BACKUP_KEY_MIN_LEN, currentBackupKeyHash, encodeBackupKey, verifyBackupKey, writeBackupKeyHash } from "@/lib/backup/key";
import { verifyAdminPassword } from "@/lib/backup/admin-check";

/** تعیین/تغییر رمز بکاپ خودکار — فرمت v2 در BACKUP_KEY فایل .env نوشته می‌شود:
 *  هشِ صحت‌سنجی + خودِ رمزِ رمزگذاری‌شده (برای زمان‌بند). بکاپ‌های خودکارِ
 *  تازه با همین «رمز» قفل می‌شوند تا حتی پس از حذف BACKUP_KEY با رمزِ درست
 *  باز شوند. */
export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const user = await getSessionUser(req);
  if (!user) return apiErr("دسترسی غیرمجاز", 401);

  const limit = rateLimit(`backup-key:${user.id}`, 5, 10 * 60_000);
  if (!limit.ok) return apiErr(`تعداد تلاش‌ها زیاد است. ${limit.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.`, 429);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const adminPassword = str("adminPassword");
  const currentPassword = str("currentBackupPassword");
  const newPassword = str("newBackupPassword");
  const confirmPassword = str("confirmBackupPassword");

  if (!(await verifyAdminPassword(user.id, adminPassword))) {
    return apiErr("رمز حساب مدیر اشتباه است.", 403);
  }
  const current = currentBackupKeyHash();
  if (current && !verifyBackupKey(currentPassword, current)) {
    return apiErr("رمز فعلی بکاپ خودکار اشتباه است.", 403);
  }
  if (newPassword.length < BACKUP_KEY_MIN_LEN) {
    return apiErr(`رمز جدید باید حداقل ${BACKUP_KEY_MIN_LEN} نویسه باشد.`);
  }
  if (newPassword !== confirmPassword) return apiErr("رمز جدید و تکرار آن یکسان نیستند.");
  if (current && newPassword === currentPassword) return apiErr("رمز جدید باید با رمز فعلی متفاوت باشد.");

  try {
    writeBackupKeyHash(encodeBackupKey(newPassword));
  } catch (e) {
    console.error("[backup-key]", e);
    return NextResponse.json({ ok: false, error: "نوشتن فایل .env با خطا مواجه شد." }, { status: 500 });
  }
  await logAudit(await auditActor(req), "update", "پشتیبانی و بازیابی", "backup-key", "تغییر رمز بکاپ خودکار");
  return NextResponse.json({
    ok: true,
    warning:
      "بکاپ‌های خودکار قبلی فقط با رمز قبلی باز می‌شوند؛ از این پس بکاپ‌های خودکار تازه با همین رمز قفل می‌شوند.",
  });
}
