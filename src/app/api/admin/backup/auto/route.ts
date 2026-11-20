import { NextRequest, NextResponse } from "next/server";
import { guardAdmin } from "@/lib/admin-helpers";
import { AUTO_PREFIX, autoBackupDir, listBackupFiles } from "@/lib/backup/schedule";

/** فهرست بکاپ‌های خودکار ذخیره‌شده روی سرور (جدیدترین اول). */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const items = await listBackupFiles(autoBackupDir(), AUTO_PREFIX);
  return NextResponse.json({ ok: true, items });
}
