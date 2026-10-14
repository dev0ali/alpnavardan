import { db } from "@/lib/db";
import { isValidPhone } from "@/lib/fa";
import { sendSms } from "@/lib/messaging";
import { PROGRAM_CANCELLED } from "@/lib/status";

/** وضعیت‌های فعال ثبت‌نام که با لغو برنامه باید لغو شوند */
const ACTIVE_BOOKING_STATUSES = ["در حال بررسی", "تاییدشده"];

export interface ProgramCancelResult {
  checked: number;
  cancelled: number;
  freedSeats: number;
  sent: number;
  failed: number;
  skipped: number;
}

const ZEROS: ProgramCancelResult = {
  checked: 0,
  cancelled: 0,
  freedSeats: 0,
  sent: 0,
  failed: 0,
  skipped: 0,
};

/**
 * لغو دسته‌جمعی ثبت‌نام‌های فعال یک برنامهٔ لغوشده.
 *
 * - ثبت‌نام‌های «در حال بررسی» و «تاییدشده» → «لغوشده» (+ cancelledAt).
 * - ظرفیت اشغال‌شده آزاد می‌شود (booked کفِ صفر).
 * - برای موبایل هر ثبت‌نام‌کننده پیامک لغو ارسال می‌شود (best-effort).
 *
 * هرگز throw نمی‌کند تا مسیر ذخیرهٔ ادمین را خراب نکند — مناسب برای تست
 * پیامکی بعدی (فقط سرویس پیامک باید در تنظیمات فعال باشد).
 */
export async function cancelProgramBookings(
  programSlug: string,
  programTitle?: string
): Promise<ProgramCancelResult> {
  const slug = (programSlug ?? "").trim();
  if (!slug) return { ...ZEROS };

  try {
    const targets = await db.booking.findMany({
      where: { programSlug: slug, status: { in: ACTIVE_BOOKING_STATUSES } },
      select: { id: true, phone: true, guests: true, trackingCode: true },
    });
    if (targets.length === 0) return { ...ZEROS };

    const title = (programTitle ?? "").trim() || slug;
    const now = new Date();

    await db.booking.updateMany({
      where: { id: { in: targets.map((t) => t.id) } },
      data: { status: "لغوشده", cancelledAt: now },
    });

    const freedSeats = targets.reduce((sum, t) => sum + (t.guests || 0), 0);
    if (freedSeats > 0) {
      const program = await db.program.findUnique({
        where: { slug },
        select: { booked: true },
      });
      if (program) {
        await db.program.update({
          where: { slug },
          data: { booked: Math.max(0, program.booked - freedSeats) },
        });
      }
    }

    let sent = 0;
    let failed = 0;
    let skipped = 0;
    for (const t of targets) {
      const to = (t.phone ?? "").trim();
      if (!isValidPhone(to)) {
        skipped += 1;
        continue;
      }
      try {
        const res = await sendSms({
          to,
          message: `آلپ نوردان: برنامهٔ «${title}» لغو شد؛ ثبت‌نام شما (کد پیگیری ${t.trackingCode}) لغو گردید.`,
        });
        if (res.ok) sent += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }

    return { checked: targets.length, cancelled: targets.length, freedSeats, sent, failed, skipped };
  } catch {
    return { ...ZEROS };
  }
}

/** آیا این ذخیره، گذار به «لغو شده» است؟ */
export function isCancelTransition(prevStatus: string | undefined, nextStatus: string | undefined): boolean {
  return String(nextStatus ?? "") === PROGRAM_CANCELLED && String(prevStatus ?? "") !== PROGRAM_CANCELLED;
}
