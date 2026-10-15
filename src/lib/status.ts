/** Program lifecycle helpers (D6) — «پایان یافته» is derived from startISO at read time. */

import type { Program } from "@/lib/types";

/** Today as «YYYY-MM-DD» (local date, no UTC drift). */
export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** وضعیت لغو برنامه — بر هر منطق تاریخ‌محور اولویت دارد. */
export const PROGRAM_CANCELLED = "لغو شده";

/**
 * ساعت حرکت نامشخص — «در گروه اعلام می‌شود».
 * در ستون departureTime دیتابیس به‌همین مقدار ذخیره می‌شود تا بدون مایگریشن
 * ماندگار بماند؛ تاریخ شروع (روز) همچنان ذخیره و در تقویم/شمارش استفاده می‌شود.
 */
export const DEPARTURE_TIME_TBD = "TBD";

/** وضعیت‌هایی که در فهرست «برنامه‌های پیش‌رو» نمایش داده می‌شوند (لغوشده و پایان‌یافته حذف). */
export const UPCOMING_STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "در حال اجرا", "به‌زودی"];

export function isProgramCancelled(p: Pick<Program, "status">): boolean {
  return p.status === PROGRAM_CANCELLED;
}

/** A program whose start date is before today has automatically ended. */
export function isProgramEnded(p: Pick<Program, "startISO">): boolean {
  return Boolean(p.startISO) && p.startISO < todayISO();
}

/**
 * Effective status: time-aware lifecycle derived at read time —
 * - before departure → stored status (with revive: future «پایان یافته» → «به‌زودی»)
 * - departure..trip-end → «در حال اجرا» (unless manually cancelled/finished)
 * - after trip-end → «پایان یافته» — registration closed.
 * استثنا: برنامهٔ لغوشده لغو می‌ماند حتی اگر تاریخش گذشته باشد (لغو اولویت دارد).
 */
export function effectiveStatus<
  T extends Pick<Program, "startISO" | "status"> & Partial<Pick<Program, "endISO" | "durationDays">>,
>(p: T, now: number = Date.now()): string {
  if (p.status === PROGRAM_CANCELLED) return PROGRAM_CANCELLED;
  const dep = departureMs(p.startISO);
  const end = tripEndMs(p.startISO, (p as { endISO?: string }).endISO, (p as { durationDays?: number }).durationDays);
  if (dep !== null && end !== null) {
    if (now < dep) {
      if (p.status === "پایان یافته") return "به‌زودی";
      return p.status;
    }
    if (now <= end) {
      if (p.status === "پایان یافته" || p.status === PROGRAM_CANCELLED) return p.status;
      return "در حال اجرا";
    }
    return "پایان یافته";
  }
  if (isProgramEnded(p)) return "پایان یافته";
  // بدون تاریخ شروع (به‌زودی/لغو شده/پایان یافتهٔ دستی): وضعیت ذخیره‌شده دست‌نخورده می‌ماند
  if (!p.startISO?.trim()) return p.status;
  if (p.status === "پایان یافته") return "به‌زودی";
  return p.status;
}

/** Registration open? (not cancelled, not ended/running, not at capacity) */
export function canRegister(
  p: Pick<Program, "startISO" | "status" | "capacity" | "booked"> & Partial<Pick<Program, "endISO" | "durationDays">>,
): boolean {
  if (p.status === PROGRAM_CANCELLED) return false;
  if (p.status === "تکمیل ظرفیت") return false;
  if (isProgramEnded(p)) return false;
  if (hasDeparturePassed(p.startISO)) return false;
  if (p.capacity - p.booked <= 0) return false;
  return true;
}

/**
 * ساعت اعزام واقعی به میلی‌ثانیه (Tehran +03:30) — منطق واحد با Countdown.
 * «YYYY-MM-DD» (بدون ساعت — برنامه‌های «اعلام در گروه» و ردیف‌های قدیمی) → فرض ۰۰:۰۰ تهران؛
 * «YYYY-MM-DDTHH:mm» → همان ساعت.
 * خروجی null یعنی تاریخ نامعتبر و نباید «نزدیک‌ترین اعزام» شود.
 */
export function departureMs(iso: string): number | null {
  if (!iso) return null;
  const [isoDate, isoTime] = iso.trim().split("T");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate ?? "")) return null;
  const clock = isoTime && /^\d{2}:\d{2}/.test(isoTime) ? `${isoTime.slice(0, 5)}:00` : "00:00:00";
  const t = new Date(`${isoDate}T${clock}+03:30`).getTime();
  return Number.isFinite(t) ? t : null;
}

/** اعزام گذشته؟ (مبنای تایمر تقویم — ساعت‌محور، نه روزمحور) */
export function hasDeparturePassed(iso: string, now: number = Date.now()): boolean {
  const t = departureMs(iso);
  if (t === null) return true;
  return t <= now;
}

/** ISO «YYYY-MM-DD» + n روز → ISO (محاسبه تقویمی، بدون دریفت UTC). */
function addDaysISO(iso: string, n: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n);
  const p = (v: number) => String(v).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

/**
 * آخرین روز سفر (ISO تاریخ): endISO معتبر و بعد از شروع → همان؛
 * وگرنه از مدت سفر (حداقل ۱ روز). منطق واحد با تقویم.
 */
export function tripEndDayISO(startISO: string, endISO?: string, durationDays?: number): string | null {
  const start = startISO.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const end = (endISO ?? "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end > start) return end;
  return addDaysISO(start, Math.max(1, durationDays || 1) - 1);
}

/** پایان سفر به میلی‌ثانیه — ساعت بازگشتِ واردشده؛ اگر ساعت ندارد، پیش‌فرض ۱۹:۰۰ روز بازگشت.
 * همین مبنا وضعیت «در حال اجرا» و گذار خودکار به «پایان یافته» را تعیین می‌کند. */
export function tripEndMs(startISO: string, endISO?: string, durationDays?: number): number | null {
  const day = tripEndDayISO(startISO, endISO, durationDays);
  if (!day) return null;
  const t = (endISO ?? "").split("T")[1]?.slice(0, 5) ?? "";
  const clock = /^\d{2}:\d{2}$/.test(t) ? `${t}:00` : "19:00:00";
  const ms = new Date(`${day}T${clock}+03:30`).getTime();
  return Number.isFinite(ms) ? ms : null;
}
