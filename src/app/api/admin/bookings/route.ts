import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiErr, apiOk, dbError, guard } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

const CANCELLED = "لغوشده";
const CONFIRMED = "تاییدشده";

/** GET /api/admin/bookings — every booking, newest first. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const items = await db.booking.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ items, total: items.length });
}

/** PUT /api/admin/bookings — {id, status}. Cancelling frees the seats (floor 0). */
export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as { id?: string; status?: string } | null;
  const id = String(body?.id ?? "");
  const status = String(body?.status ?? "");
  if (!id) return apiErr("شناسه رزرو الزامی است.");
  if (status !== CONFIRMED && status !== CANCELLED) return apiErr("وضعیت رزرو نامعتبر است.");

  try {
    const booking = await db.$transaction(async (tx) => {
      const b = await tx.booking.findUnique({ where: { id } });
      if (!b) return null;

      // Transition confirmed → cancelled (once): free the reserved seats, floored at 0.
      if (b.status !== CANCELLED && status === CANCELLED) {
        const program = await tx.program.findUnique({
          where: { slug: b.programSlug },
          select: { booked: true },
        });
        const freed = Math.max(0, Math.min(b.guests, program?.booked ?? 0));
        if (freed > 0) {
          await tx.program.update({
            where: { slug: b.programSlug },
            data: { booked: { decrement: freed } },
          });
        }
        return tx.booking.update({
          where: { id },
          data: { status, cancelledAt: new Date() },
        });
      }

      // Re-confirming a cancelled booking does NOT re-reserve seats (keep it simple/safe);
      // anything else is a plain status touch.
      return tx.booking.update({
        where: { id },
        data: {
          status,
          cancelledAt: status === CANCELLED ? (b.cancelledAt ?? new Date()) : null,
        },
      });
    });

    if (!booking) return apiErr("رکورد مورد نظر یافت نشد.", 404);
    return NextResponse.json({ ok: true, item: booking });
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE /api/admin/bookings?id= — remove the row (seats are NOT re-freed; keep simple). */
export async function DELETE(req: NextRequest) {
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
