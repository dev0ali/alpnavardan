import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guard } from "@/lib/admin-helpers";
import { isValidEmail, isValidPhone } from "@/lib/fa";

export const dynamic = "force-dynamic";

const CANCELLED = "لغوشده";
const CONFIRMED = "تاییدشده";
const PENDING = "در حال بررسی";
const VALID_STATUSES = [PENDING, CONFIRMED, CANCELLED] as const;
const MAX_PEOPLE = 8;

interface CompanionPatch {
  firstName: string;
  lastName: string;
}

/** GET /api/admin/bookings — every booking, newest first (with program titles). */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const items = await db.booking.findMany({ orderBy: { createdAt: "desc" } });
  const programs = await db.program.findMany({ select: { slug: true, title: true } });
  const titleOf = new Map(programs.map((p) => [p.slug, p.title]));
  return NextResponse.json({
    items: items.map((b) => ({ ...b, programTitle: titleOf.get(b.programSlug) ?? b.programSlug })),
    total: items.length,
  });
}

/**
 * PUT /api/admin/bookings — {id, status?} و/یا جزئیات قابل ویرایش
 * {firstName, lastName, phone, email, companions, hasVehicle, note}.
 * - لغو (از هر وضعیت غیرلغوشده): آزادسازی ظرفیتِ رزروشده.
 * - تغییر تعداد نفرات در رزروِ فعال: اختلاف ظرفیت اعمال می‌شود
 *   (افزایش تا سقف ظرفیت باقی‌مانده، کاهش تا کف صفر)؛ در رزروِ لغوشده
 *   ظرفیت دست نمی‌خورد. تاییدِ مجدد رزروِ لغوشده ظرفیت رزرو نمی‌کند.
 */
export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    status?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    email?: string;
    companions?: unknown;
    hasVehicle?: boolean;
    note?: string;
  } | null;
  const id = String(body?.id ?? "");
  if (!id) return apiErr("شناسه رزرو الزامی است.");

  const hasStatus = body?.status !== undefined;
  const status = String(body?.status ?? "");
  if (hasStatus && !(VALID_STATUSES as readonly string[]).includes(status)) {
    return apiErr("وضعیت رزرو نامعتبر است.");
  }

  // همراهان — نرمال‌سازی و اعتبارسنجی مثل مسیر ثبت‌نام
  const hasDetails =
    body?.firstName !== undefined ||
    body?.lastName !== undefined ||
    body?.phone !== undefined ||
    body?.email !== undefined ||
    body?.companions !== undefined ||
    body?.hasVehicle !== undefined ||
    body?.note !== undefined;

  let companions: CompanionPatch[] | null = null;
  if (body?.companions !== undefined) {
    if (!Array.isArray(body.companions)) return apiErr("فهرست همراهان نامعتبر است.");
    companions = body.companions
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .map((c) => ({ firstName: String(c.firstName ?? "").trim(), lastName: String(c.lastName ?? "").trim() }))
      .filter((c) => c.firstName || c.lastName)
      .slice(0, MAX_PEOPLE - 1);
    if (1 + companions.length > MAX_PEOPLE) return apiErr(`سقف ثبت‌نام ${MAX_PEOPLE} نفر است.`);
    for (const c of companions) {
      if (c.firstName.length < 2 || c.lastName.length < 2) {
        return apiErr("نام و نام خانوادگی همهٔ همراهان الزامی است.");
      }
    }
  }

  let firstName: string | null = null;
  let lastName: string | null = null;
  if (body?.firstName !== undefined || body?.lastName !== undefined) {
    firstName = String(body?.firstName ?? "").trim();
    lastName = String(body?.lastName ?? "").trim();
    if (firstName.length < 2 || lastName.length < 2) {
      return apiErr("نام و نام خانوادگی ثبت‌نام‌کننده الزامی است.");
    }
  }
  let phone: string | null = null;
  if (body?.phone !== undefined) {
    phone = String(body.phone).trim();
    if (!isValidPhone(phone)) return apiErr("شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است.");
  }
  let email: string | null = null;
  if (body?.email !== undefined) {
    email = String(body.email).trim();
    if (!isValidEmail(email)) return apiErr("ایمیل معتبر الزامی است.");
  }

  try {
    const booking = await db.$transaction(async (tx) => {
      const b = await tx.booking.findUnique({ where: { id } });
      if (!b) return null;

      const prevStatus = b.status;
      const prevGuests = b.guests;
      const newStatus = hasStatus ? status : prevStatus;
      const newGuests = companions ? 1 + companions.length : prevGuests;

      const data: {
        status?: string;
        cancelledAt?: Date | null;
        fullName?: string;
        phone?: string;
        email?: string;
        guests?: number;
        companionsJson?: string;
        hasVehicle?: boolean;
        note?: string;
      } = {};
      if (hasStatus) {
        data.status = newStatus;
        data.cancelledAt = newStatus === CANCELLED ? b.cancelledAt ?? new Date() : null;
      }
      if (firstName !== null && lastName !== null) data.fullName = `${firstName} ${lastName}`.trim();
      if (phone !== null) data.phone = phone;
      if (email !== null) data.email = email;
      if (companions) {
        data.guests = newGuests;
        data.companionsJson = JSON.stringify(companions);
      }
      if (body?.hasVehicle !== undefined) data.hasVehicle = Boolean(body.hasVehicle);
      if (body?.note !== undefined) data.note = String(body.note).trim();

      // Transition confirmed/pending → cancelled (once): free the reserved seats, floored at 0.
      if (prevStatus !== CANCELLED && newStatus === CANCELLED) {
        const program = await tx.program.findUnique({
          where: { slug: b.programSlug },
          select: { booked: true },
        });
        const freed = Math.max(0, Math.min(prevGuests, program?.booked ?? 0));
        if (freed > 0) {
          await tx.program.update({
            where: { slug: b.programSlug },
            data: { booked: { decrement: freed } },
          });
        }
        return tx.booking.update({ where: { id }, data });
      }

      // Guest-count change on an active booking: apply the delta to capacity.
      // (Re-confirming a cancelled booking does NOT re-reserve seats.)
      if (prevStatus !== CANCELLED && newStatus !== CANCELLED && newGuests !== prevGuests) {
        const delta = newGuests - prevGuests;
        const program = await tx.program.findUnique({
          where: { slug: b.programSlug },
          select: { booked: true, capacity: true },
        });
        if (delta > 0 && program && program.capacity - program.booked < delta) {
          throw new Error("CAPACITY");
        }
        if (program && delta !== 0) {
          await tx.program.update({
            where: { slug: b.programSlug },
            data: { booked: Math.max(0, program.booked + delta) },
          });
        }
      }

      return tx.booking.update({ where: { id }, data });
    });

    if (!booking) return apiErr("رکورد مورد نظر یافت نشد.", 404);
    return NextResponse.json({ ok: true, item: booking });
  } catch (e) {
    if (e instanceof Error && e.message === "CAPACITY") {
      return apiErr("ظرفیت باقی‌مانده برای این تعداد کافی نیست.", 409);
    }
    return dbError(e);
  }
}

/** POST /api/admin/bookings — mark all unseen bookings as seen (called when the section opens). */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    const { count } = await db.booking.updateMany({
      where: { seenByAdmin: false },
      data: { seenByAdmin: true },
    });
    return NextResponse.json({ ok: true, marked: count });
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE /api/admin/bookings?id= — remove the row (seats are NOT re-freed; keep simple). */export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه رزرو الزامی است.");
  try {
    await db.booking.delete({ where: { id } });
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}
