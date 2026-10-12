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

export function isProgramCancelled(p: Pick<Program, "status">): boolean {
  return p.status === PROGRAM_CANCELLED;
}

/** A program whose start date is before today has automatically ended. */
export function isProgramEnded(p: Pick<Program, "startISO">): boolean {
  return Boolean(p.startISO) && p.startISO < todayISO();
}

/**
 * Effective status: past-date programs are always «پایان یافته» regardless of
 * the stored status — registration is closed for them.
 * استثنا: برنامهٔ لغوشده لغو می‌ماند حتی اگر تاریخش گذشته باشد (لغو اولویت دارد).
 * بازگشت: «پایان یافته» فقط برای تاریخ گذشته معنا دارد — اگر تاریخ برنامه به
 * آینده برده شود، وضعیت به «به‌زودی» برمی‌گردد (مدیر می‌تواند دستی عوضش کند).
 */
export function effectiveStatus<T extends Pick<Program, "startISO" | "status">>(p: T): string {
  if (p.status === PROGRAM_CANCELLED) return PROGRAM_CANCELLED;
  if (isProgramEnded(p)) return "پایان یافته";
  if (p.status === "پایان یافته") return "به‌زودی";
  return p.status;
}

/** Registration open? (not cancelled, not ended, not at capacity) */
export function canRegister(p: Pick<Program, "startISO" | "status" | "capacity" | "booked">): boolean {
  if (p.status === PROGRAM_CANCELLED) return false;
  if (isProgramEnded(p)) return false;
  if (p.capacity - p.booked <= 0) return false;
  return true;
}
