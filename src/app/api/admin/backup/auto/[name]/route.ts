import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { apiErr, guardAdmin } from "@/lib/admin-helpers";
import { AUTO_PREFIX, autoBackupDir, BACKUP_NAME_RE } from "@/lib/backup/schedule";

/** دانلود یک بکاپ خودکار ذخیره‌شده (فایل همچنان رمزگذاری‌شده است). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ name: string }> }) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const { name } = await ctx.params;
  if (!BACKUP_NAME_RE.test(name) || !name.startsWith(AUTO_PREFIX)) return apiErr("نام فایل معتبر نیست.", 400);
  try {
    const bytes = await readFile(path.join(autoBackupDir(), name));
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return apiErr("فایل یافت نشد.", 404);
  }
}
