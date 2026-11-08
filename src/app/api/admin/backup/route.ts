import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, auditActor, guardAdmin } from "@/lib/admin-helpers";
import { getSessionUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { BACKUP_SECTIONS, BACKUP_SECTION_KEYS, resolveSections } from "@/lib/backup/sections";
import { buildBackup, collectFiles, countRows } from "@/lib/backup/build";
import { BACKUP_KEY_MIN_LEN } from "@/lib/backup/key";
import { isBackupableSettingKey } from "@/lib/backup/setting-keys";
import { verifyAdminPassword, publicDir } from "@/lib/backup/admin-check";
import { dataDir } from "@/lib/data-dir";

/** وضعیت بخش‌های بکاپ (تعداد رکورد و فایل) برای نمایش در پنل. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const models = [...new Set(BACKUP_SECTIONS.flatMap((s) => s.models))];
  const counts = await countRows(db, models);
  // تعداد واقعی ردیف‌های Setting که داخل بکاپ می‌روند — کلیدهای runtime/قدیمی
  // (کش هواشناسی، نشانگرهای زمان اجرا، کلیدهای حذف‌شده) فیلتر می‌شوند.
  try {
    const rows = await db.setting.findMany({ select: { key: true } });
    counts.setting = rows.filter((r) => isBackupableSettingKey(r.key)).length;
  } catch {
    /* شمارش خام قبلی می‌ماند */
  }
  const sections = await Promise.all(
    BACKUP_SECTIONS.map(async (s) => ({
      key: s.key,
      label: s.label,
      description: s.description,
      rows: s.models.reduce((sum, m) => sum + (counts[m] ?? 0), 0),
      files:
        (await collectFiles(publicDir(), [...s.dirs])).length +
        (await collectFiles(dataDir(), [...s.dataDirs])).length,
    }))
  );
  return NextResponse.json({ ok: true, sections });
}

/**
 * دانلود بکاپ دستی رمزگذاری‌شده (.alpbak). نیازمند رمز حساب مدیر و رمز بکاپ.
 */
export async function POST(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const user = await getSessionUser(req);
  if (!user) return apiErr("دسترسی غیرمجاز", 401);

  const limit = rateLimit(`backup:${user.id}`, 5, 10 * 60_000);
  if (!limit.ok) {
    return apiErr(`تعداد تلاش‌ها زیاد است. ${limit.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.`, 429);
  }

  const body = (await req.json().catch(() => null)) as {
    adminPassword?: unknown;
    backupPassword?: unknown;
    sections?: unknown;
  } | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  const adminPassword = typeof body.adminPassword === "string" ? body.adminPassword : "";
  const backupPassword = typeof body.backupPassword === "string" ? body.backupPassword : "";
  const requested = Array.isArray(body.sections) ? body.sections.filter((s): s is string => typeof s === "string") : [];

  if (backupPassword.length < BACKUP_KEY_MIN_LEN) {
    return apiErr(`رمز بکاپ باید حداقل ${BACKUP_KEY_MIN_LEN} نویسه باشد.`);
  }
  const sectionKeys = [...new Set(requested)].filter((k) => (BACKUP_SECTION_KEYS as string[]).includes(k));
  if (sectionKeys.length === 0) return apiErr("حداقل یک بخش معتبر برای بکاپ انتخاب کنید.");

  if (!(await verifyAdminPassword(user.id, adminPassword))) {
    return apiErr("رمز حساب مدیر اشتباه است.", 403);
  }

  try {
    const result = await buildBackup({
      client: db,
      publicDir: publicDir(),
      dataDir: dataDir(),
      sectionKeys,
      secret: backupPassword,
      keySource: 0,
      createdBy: user.fullName,
    });
    const fileName = `alpnavardan-${result.scope}-backup-${result.stamp}.alpbak`;
    const labels = resolveSections(sectionKeys).map((s) => s.label).join("، ");
    await logAudit(await auditActor(req), "export", "پشتیبانی و بازیابی", "backup", `بکاپ دستی: ${labels}`);
    return new NextResponse(new Uint8Array(result.file), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[backup]", e);
    return apiErr("ساخت بکاپ با خطا مواجه شد.", 500);
  }
}
