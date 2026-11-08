import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, auditActor, guardAdmin } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { backupKeyFormat, currentBackupKeyHash } from "@/lib/backup/key";
import { nextRunAt, readSchedule, validateScheduleInput, writeSchedule } from "@/lib/backup/schedule";
import { BACKUP_SECTION_KEYS } from "@/lib/backup/sections";

export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const schedule = await readSchedule(db);
  const key = currentBackupKeyHash();
  return NextResponse.json({
    ok: true,
    schedule,
    nextRunAt: nextRunAt(schedule)?.toISOString() ?? null,
    keyConfigured: key !== "",
    // v2 = هش + رمز بازیابی‌پذیر (بکاپ خودکار با «رمز» قفل می‌شود)؛
    // v1 = هش قدیمی — با تغییر رمز به v2 ارتقا می‌یابد.
    keyFormat: backupKeyFormat(key) || null,
  });
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const parsed = validateScheduleInput(await req.json().catch(() => null));
  if (!parsed.ok) return apiErr(parsed.error);
  if (parsed.value.enabled && currentBackupKeyHash() === "") {
    return apiErr("ابتدا کلید بکاپ خودکار (BACKUP_KEY) را تنظیم کنید.");
  }
  const current = await readSchedule(db);
  const next = { ...current, ...parsed.value };
  await writeSchedule(db, next);
  await logAudit(
    await auditActor(req),
    "update",
    "پشتیبانی و بازیابی",
    "backup-schedule",
    next.enabled
      ? `بکاپ خودکار فعال: هر ${next.everyDays} روز ساعت ${next.time}، نگهداری ${next.retention} نسخه — ${
          next.sections.length >= BACKUP_SECTION_KEYS.length ? "کل سایت" : `${next.sections.length} بخش منتخب`
        }`
      : "بکاپ خودکار غیرفعال شد"
  );
  return NextResponse.json({
    ok: true,
    schedule: next,
    nextRunAt: nextRunAt(next)?.toISOString() ?? null,
  });
}
