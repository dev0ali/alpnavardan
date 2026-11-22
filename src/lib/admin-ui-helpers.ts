import { toEnDigits } from "@/lib/fa";

export interface BookingSummaryInput {
  status: string;
  guests: number;
  hasVehicle: boolean;
  fullName?: string;
  programTitle?: string;
  programSlug?: string;
  trackingCode?: string;
  phone?: string;
}

export interface BookingStats {
  total: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  activeGuests: number;
  totalGuests: number;
  withVehicle: number;
}

export const BOOKING_STATUS_PENDING = "در حال بررسی";
export const BOOKING_STATUS_CONFIRMED = "تاییدشده";
export const BOOKING_STATUS_CANCELLED = "لغوشده";

export type BookingFilterStatus =
  | "all"
  | typeof BOOKING_STATUS_PENDING
  | typeof BOOKING_STATUS_CONFIRMED
  | typeof BOOKING_STATUS_CANCELLED;

export function computeBookingStats(rows: readonly BookingSummaryInput[]): BookingStats {
  let pending = 0;
  let confirmed = 0;
  let cancelled = 0;
  let activeGuests = 0;
  let totalGuests = 0;
  let withVehicle = 0;

  for (const r of rows) {
    const guests = Math.max(0, Number(r.guests) || 0);
    totalGuests += guests;
    if (r.status === BOOKING_STATUS_CANCELLED) {
      cancelled += 1;
    } else if (r.status === BOOKING_STATUS_CONFIRMED) {
      confirmed += 1;
      activeGuests += guests;
      if (r.hasVehicle) withVehicle += 1;
    } else {
      pending += 1;
      activeGuests += guests;
      if (r.hasVehicle) withVehicle += 1;
    }
  }

  return {
    total: rows.length,
    pending,
    confirmed,
    cancelled,
    activeGuests,
    totalGuests,
    withVehicle,
  };
}

export function filterBookings<T extends BookingSummaryInput>(
  rows: readonly T[],
  statusFilter: BookingFilterStatus,
  query: string
): T[] {
  const normalizedQuery = toEnDigits(query).trim().toLowerCase();
  return rows.filter((row) => {
    if (statusFilter !== "all" && (row.status || BOOKING_STATUS_PENDING) !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      row.fullName ?? "",
      row.programTitle ?? "",
      row.programSlug ?? "",
      toEnDigits(row.trackingCode ?? ""),
      toEnDigits(row.phone ?? ""),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export interface CapacityStats {
  booked: number;
  capacity: number;
  pct: number;
  tone: "ok" | "warn" | "full";
}

export function capacityStats(booked: number, capacity: number): CapacityStats {
  const safeBooked = Math.max(0, Number(booked) || 0);
  const safeCap = Math.max(0, Number(capacity) || 0);
  if (safeCap === 0) {
    return { booked: safeBooked, capacity: 0, pct: 0, tone: "ok" };
  }
  const pct = Math.min(100, Math.round((safeBooked / safeCap) * 100));
  const tone = pct >= 100 ? "full" : pct >= 75 ? "warn" : "ok";
  return { booked: safeBooked, capacity: safeCap, pct, tone };
}

export function todayJalaliLabel(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function isEducationalCategory(name: string): boolean {
  const norm = name.replace(/[\u200c\s]/g, "").trim();
  return norm.includes("آموزش");
}

/**
 * مرتب‌سازی دسته‌های برنامه: «آموزشی» همیشه به انتهای لیست می‌رود و در صورت نبود آیکون،
 * کلید آیکون پیش‌فرض GraduationCap می‌گیرد.
 */
export function orderProgramCategories<T extends { name: string; icon?: string }>(categories: readonly T[]): T[] {
  const regular: T[] = [];
  const educational: T[] = [];
  for (const c of categories) {
    if (isEducationalCategory(c.name)) {
      educational.push({ ...c, icon: c.icon || "GraduationCap" });
    } else {
      regular.push(c);
    }
  }
  return [...regular, ...educational];
}

