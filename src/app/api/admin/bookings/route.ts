import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guard, auditActor } from "@/lib/admin-helpers";
import { isValidEmail, isValidPhone } from "@/lib/fa";
import { logger } from "@/lib/logger";
import { bump } from "@/lib/metrics";
import { dispatchNotify } from "@/lib/notify-dispatch";
import { resolveBookingMemberId, notifyWaitlistCapacityOpened } from "@/lib/program-notify";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const log = logger("admin-bookings");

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
 * - لغو (از هر وضعیت غیرلغوشده): آزادسازی ظرفیتِ رزروشده + پاک‌کردن activeKey
 *   (ثبت‌نام مجدد کاربر باز می‌شود) + بازگشایی خودکار «تکمیل ظرفیت».
 * - تغییر تعداد نفرات در رزروِ فعال: اختلاف ظرفیت اعمال می‌شود
 *   (افزایش تا سقف ظرفیت باقی‌مانده، کاهش تا کف صفر)؛ در رزروِ لغوشده
 *   ظرفیت دست نمی‌خورد. تاییدِ مجدد رزروِ لغوشده ظرفیت رزرو نمی‌کند اما
 *   activeKey دوباره ست می‌شود — اگر ثبت‌نام فعال دیگری برای همان کاربر/برنامه
 *   وجود داشته باشد خطای ۴۰۹ می‌گیرد (سد دیتابیسی یکتایی).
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

  // وضعیت قبلی — بیرون از تراکنش برای اطلاع‌رسانی تغییر وضعیت به کاربر
  const before = await db.booking.findUnique({ where: { id }, select: { status: true, guests: true } });
  const prevStatus = before?.status ?? "";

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
        activeKey?: string | null;
      } = {};
      if (hasStatus) {
        data.status = newStatus;
        data.cancelledAt = newStatus === CANCELLED ? b.cancelledAt ?? new Date() : null;
        // سد یکتایی ثبت‌نام فعال: لغو → کلید پاک؛ فعال‌سازی مجدد → کلید برمی‌گردد
        if (b.memberId) {
          data.activeKey = newStatus === CANCELLED ? null : `${b.memberId}:${b.programSlug}`;
        }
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
          select: { booked: true, capacity: true },
        });
        const freed = Math.max(0, Math.min(prevGuests, program?.booked ?? 0));
        if (freed > 0) {
          await tx.program.update({
            where: { slug: b.programSlug },
            data: { booked: { decrement: freed } },
          });
        }
        bump("cancelSuccess");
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

    // آزادسازی ظرفیت (لغو رزرو فعال یا کاهش نفراتش) ← بازگشایی خودکار + اعلان
    // «بازشدن ظرفیت» به نوبت لیست انتظار (اصلاحیهٔ بند ۴ — کاهش guests هم
    // بازگشایی می‌کند) — پس از commit و best-effort؛ هرگز ذخیره را خراب نمی‌کند.
    const freedByCancel = hasStatus && booking.status === "لغوشده" && prevStatus !== "لغوشده";
    const freedByShrink = booking.status !== "لغوشده" && before ? booking.guests < before.guests : false;
    if (freedByCancel || freedByShrink) {
      const fresh = await db.program
        .findUnique({
          where: { slug: booking.programSlug },
          select: { status: true, capacity: true, booked: true },
        })
        .catch(() => null);
      if (fresh && fresh.status === "تکمیل ظرفیت" && fresh.capacity - fresh.booked > 0) {
        await db.program
          .update({ where: { slug: booking.programSlug }, data: { status: "در حال ثبت‌نام" } })
          .catch(() => undefined);
      }
      await notifyWaitlistCapacityOpened(booking.programSlug).catch(() => undefined);
    }

    // تغییر وضعیت رزرو (تایید/رد/لغو/بررسی) ← اعلان به کاربر ثبت‌نام‌کننده —
    // کانال‌ها و قالب متن از باکس «نوع ارسال پیام‌ها» (پنل اعلان‌ها) خوانده
    // می‌شود؛ best-effort و هرگز پاسخ ذخیره را خراب نمی‌کند (خواستهٔ کاربر).
    if (hasStatus && booking.status !== prevStatus) {
      try {
        const actor = await auditActor(req).catch(() => "مدیر");
        const program = await db.program.findUnique({
          where: { slug: booking.programSlug },
          select: { title: true, startDateLabel: true },
        });
        const memberId = booking.memberId?.trim() || (await resolveBookingMemberId(booking));
        await dispatchNotify({
          typeKey: "booking-status",
          target: { memberId: memberId || undefined, phone: booking.phone, email: booking.email },
          vars: {
            "نام_کوچک": booking.fullName.trim().split(/\s+/)[0] || "",
            "نام_برنامه": program?.title ?? booking.programSlug,
            "وضعیت_رزرو_کاربر": booking.status,
            "کدپیگیری_رزرو_کاربر": booking.trackingCode,
            "تاریخ_رفت_برنامه": program?.startDateLabel ?? "",
            "لینک_برنامه": `/programs/${booking.programSlug}`,
          },
          link: `/programs/${booking.programSlug}`,
          icon: booking.status === "تاییدشده" ? "badge-check" : booking.status === "لغوشده" ? "circle-x" : "clock-3",
          level: booking.status === "لغوشده" ? "warning" : "info",
          dedupeKey: `booking-status:${booking.id}:${booking.status}`,
          actor,
        });
      } catch {
        /* ignore — اطلاع‌رسانی نباید ذخیره را خراب کند */
      }
    }

    return NextResponse.json({ ok: true, item: booking });
  } catch (e) {
    if (e instanceof Error && e.message === "CAPACITY") {
      return apiErr("ظرفیت باقی‌مانده برای این تعداد کافی نیست.", 409);
    }
    // سد دیتابیسی یکتایی activeKey — فعال‌سازی مجدد ثبت‌نامی که کاربر ثبت‌نام
    // فعال دیگری در همان برنامه دارد
    if ((e as { code?: string }).code === "P2002") {
      return apiErr(
        "این کاربر ثبت‌نام فعال دیگری در همین برنامه دارد؛ ابتدا آن را لغو کنید.",
        409
      );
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

/**
 * DELETE /api/admin/bookings?id= — remove the row.
 * اگر ثبت‌نام «فعال» بود ظرفیتش آزاد می‌شود (مثل لغو) تا شمارندهٔ booked با
 * واقعیت ناهماهنگ نماند؛ در رزرو لغوشده ظرفیت از قبل آزاد شده است.
 */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه رزرو الزامی است.");
  try {
    const b = await db.booking.findUnique({ where: { id } });
    if (!b) return apiErr("رکورد مورد نظر یافت نشد.", 404);

    if (b.status !== "لغوشده" && b.guests > 0) {
      const program = await db.program.findUnique({
        where: { slug: b.programSlug },
        select: { booked: true, capacity: true },
      });
      const freed = Math.max(0, Math.min(b.guests, program?.booked ?? 0));
      if (freed > 0) {
        await db.program.update({
          where: { slug: b.programSlug },
          data: { booked: { decrement: freed } },
        });
        if (program) {
          await db.program
            .updateMany({
              where: { slug: b.programSlug, status: "تکمیل ظرفیت", booked: { lt: program.capacity } },
              data: { status: "در حال ثبت‌نام" },
            })
            .catch(() => undefined);
        }
      }
      // اعلان «بازشدن ظرفیت» به نوبت لیست انتظار (سند بند ۷) — best-effort
      await notifyWaitlistCapacityOpened(b.programSlug).catch(() => undefined);
      log.info("admin-delete-freed-seats", { bookingId: id, programSlug: b.programSlug, freed });
    }

    await db.booking.delete({ where: { id } });
    return apiOk();
  } catch (e) {
    return dbError(e);
  }
}
