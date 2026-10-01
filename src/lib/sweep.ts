import { db } from "@/lib/db";
import { todayISO } from "@/lib/status";

/**
 * Auto-expiry sweep (user request): هر برنامه‌ای که تاریخ شروع آن از امروز
 * جلوتر (گذشته) باشد باید به‌صورت خودکار «پایان یافته» شود و وضعیت ثبت‌نامش
 * بسته بماند. این تابع وضعیت را به‌صورت ماندگار در DB اصلاح می‌کند تا پنل
 * مدیریت، داشبورد و APIهای عمومی همه یک وضعیت واحد ببینند.
 *
 * «isProgramEnded» در lib/status.ts همچنان به‌صورت read-time هم محافظت می‌کند
 * (دفاع دوم)، booking API هم ثبت‌نام برنامه‌های گذشته را ۴۰۹ می‌کند.
 */

const ACTIVE_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "در حال اجرا", "به‌زودی"];

/** Flip every past-date active program to «پایان یافته». Returns affected count. */
export async function sweepExpiredPrograms(): Promise<number> {
  try {
    const res = await db.program.updateMany({
      where: {
        startISO: { lt: todayISO() },
        status: { in: ACTIVE_STATUSES },
      },
      data: { status: "پایان یافته" },
    });
    return res.count;
  } catch {
    // never break a read path because of the sweep
    return 0;
  }
}
