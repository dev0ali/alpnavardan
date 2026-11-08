import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin-helpers";
import { runBookingRecovery } from "@/lib/booking/recovery";
import { logger, safeErr } from "@/lib/logger";

export const dynamic = "force-dynamic";

const log = logger("ops-recovery");

/**
 * POST /api/admin/ops-recovery — اجرای دستی Recovery Worker (فقط پنل).
 *
 * تعیین تکلیف فوری عملیات‌های ثبت‌نامِ نیمه‌تمام (بدون انتظار برای سنی‌شدن
 * آن‌ها): رزروِ بدون رکورد → آزادسازی ظرفیت؛ رکوردِ بدون تأیید → تأیید.
 * عملیات idempotent است و lease دارد؛ اجرای هم‌زمان از چند جا بی‌خطر است.
 *
 * body: { force?: boolean } — پیش‌فرض فقط عملیات‌های کهنه؛ force=true همهٔ
 * عملیات‌های باز (مناسب بعد از تست یا حادثه).
 */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = await req.json().catch(() => ({}));
  const force = (body as { force?: boolean })?.force === true;

  try {
    const report = await runBookingRecovery({ force });
    log.info("manual-recovery", { ...report });
    return NextResponse.json({ ok: true, report });
  } catch (e) {
    log.error("manual-recovery-failed", { err: safeErr(e) });
    return NextResponse.json(
      { error: "اجرای بازیابی عملیات‌ها ناموفق بود؛ در لاگ سرور ثبت شد." },
      { status: 500 }
    );
  }
}
