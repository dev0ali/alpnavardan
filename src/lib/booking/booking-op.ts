import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { logger, safeErr } from "@/lib/logger";
import { bump } from "@/lib/metrics";
import { withBusyRetry } from "@/lib/db-retry";

/**
 * چرخهٔ عمر عملیات ثبت‌نام (نمای پایدار در جدول BookingOp):
 *
 *   reserving ──(تراکنش اتمیک: رزرو ظرفیت + تغییر وضعیت)──▶ reserved
 *   reserved  ──(ساخت رکورد Booking)──▶ confirmed
 *   reserving ──▶ failed     (Crash قبل/حین رزرو — هیچ ظرفیتی گرفته نشده)
 *   reserved  ──▶ released   (رزرو شده ولی رکورد ساخته نشد — ظرفیت آزاد شد)
 *
 * ویژگی‌ها:
 *  - همهٔ گذارها UPDATE «شرطی»‌اند → اجرای هم‌زمان/چندباره هرگز نتیجه را
 *    خراب نمی‌کند (idempotent).
 *  - رزرو ظرفیت و ثبت وضعیت reserved در «یک تراکنش» انجام می‌شود؛ پس
 *    Recovery می‌داند کدام عملیات واقعاً ظرفیت گرفته است.
 *  - کلید Idempotency یکتاست → Retry کلاینت با همان کلید، ثبت‌نام دوباره
 *    نمی‌سازد و پاسخ اصلی را بازمی‌گرداند (پنجرهٔ replay: ۳۰ روز نگهداری
 *    عملیات‌های confirmed؛ پس از آن، سدِ «ثبت‌نام فعال تکراری» جلوی دوباره‌کاری را می‌گیرد).
 */

export const OP_RESERVING = "reserving";
export const OP_RESERVED = "reserved";
export const OP_CONFIRMED = "confirmed";
export const OP_FAILED = "failed";
export const OP_RELEASED = "released";

const log = logger("booking-op");

/** حداقل سن عملیات قبل از اینکه Recovery آن را «نیمه‌تمام» تلقی کند. */
export const STALE_AFTER_MS = 90_000;
/** نگهداری لاگ عملیات‌های تکیف‌یافته (confirmed) برای پنجرهٔ replay کلید. */
export const KEEP_CONFIRMED_DAYS = 30;
/** پاک‌سازی زودتر عملیات‌های بی‌نتیجه (failed/released). */
export const KEEP_DEAD_DAYS = 7;

/** نرمال‌سازی کلید Idempotency ارسالی کلاینت (هدر یا فیلد body). */
export function normalizeIdempotencyKey(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  // حروف/رقم/خط تیره/زیرخط/نقطه/کولن — حداکثر ۱۰۰ نویسه
  return s.replace(/[^A-Za-z0-9\-_.:]/g, "").slice(0, 100);
}

export function newOpId(): string {
  return randomUUID();
}

/* ═══════════════ acquiring / resuming ═══════════════ */

export interface OpContext {
  memberId: string;
  programSlug: string;
  guests: number;
  idempotencyKey: string;
}

export type AcquireResult =
  | { kind: "created"; opId: string }
  | { kind: "resumed"; opId: string }
  | { kind: "replay"; opId: string; bookingId: string }
  | { kind: "inflight"; opId: string; ageMs: number }
  | { kind: "conflict"; message: string };

type OpRow = {
  id: string;
  memberId: string;
  programSlug: string;
  guests: number;
  status: string;
  bookingId: string | null;
  updatedAt: Date;
};

/**
 * شروع/ادامهٔ یک عملیات ثبت‌نام.
 *
 * - بدون کلید → همیشه عملیات تازه.
 * - با کلید تازه → رکورد reserving ساخته می‌شود (یکتایی کلید، تلاش‌های
 *   هم‌زمان را سریال می‌کند؛ برخورد P2002 یعنی درخواست موازی → دوباره خوانده می‌شود).
 * - کلید تکراری:
 *    • confirmed و ثبت‌نامش هنوز فعال → replay (بدون ثبت‌نام جدید)
 *    • confirmed ولی ثبت‌نام لغو شده → عملیات ریست و ادامه (ثبت‌نام مجدد مجاز)
 *    • failed/released → ریست و ادامه (Retry پس از خطا)
 *    • reserving تازه → in-flight (کلاینت باید کمی بعد دوباره بزند)
 *    • reserving کهنه یا reserved ناتمام → resume (ادامهٔ همان عملیات)
 *    • بار متفاوت (برنامه/تعداد نفرات) → conflict (422)
 */
export async function acquireBookingOp(ctx: OpContext): Promise<AcquireResult> {
  if (!ctx.idempotencyKey) {
    const op = await db.bookingOp.create({
      data: {
        memberId: ctx.memberId,
        programSlug: ctx.programSlug,
        guests: ctx.guests,
        status: OP_RESERVING,
        idempotencyKey: null,
      },
    });
    return { kind: "created", opId: op.id };
  }

  const existing = await db.bookingOp.findUnique({ where: { idempotencyKey: ctx.idempotencyKey } });
  if (!existing) {
    try {
      const op = await db.bookingOp.create({
        data: {
          memberId: ctx.memberId,
          programSlug: ctx.programSlug,
          guests: ctx.guests,
          status: OP_RESERVING,
          idempotencyKey: ctx.idempotencyKey,
        },
      });
      return { kind: "created", opId: op.id };
    } catch (e) {
      // P2002 — درخواست هم‌زمان با همان کلید؛ دوباره خوانده می‌شود
      if ((e as { code?: string }).code === "P2002") {
        const again = await db.bookingOp.findUnique({ where: { idempotencyKey: ctx.idempotencyKey } });
        if (again) return classify(again, ctx);
      }
      throw e;
    }
  }
  return classify(existing, ctx);
}

function classify(op: OpRow, ctx: OpContext): AcquireResult {
  // بار متفاوت با همان کلید — پذیرفته نمی‌شود
  if (op.memberId !== ctx.memberId || op.programSlug !== ctx.programSlug || op.guests !== ctx.guests) {
    return {
      kind: "conflict",
      message: "این کلید یکتایی قبلاً برای ثبت‌نام دیگری (برنامه یا تعداد نفرات متفاوت) استفاده شده است.",
    };
  }

  if (op.status === OP_CONFIRMED && op.bookingId) {
    return { kind: "replay", opId: op.id, bookingId: op.bookingId };
  }

  if (op.status === OP_RESERVING) {
    const ageMs = Date.now() - op.updatedAt.getTime();
    if (ageMs < STALE_AFTER_MS) return { kind: "inflight", opId: op.id, ageMs };
    return { kind: "resumed", opId: op.id };
  }
  if (op.status === OP_RESERVED) {
    return { kind: "resumed", opId: op.id };
  }

  // failed / released → ریست برای تلاش مجدد
  return { kind: "resumed", opId: op.id };
}

/* ═══════════════ رزرو اتمیک ظرفیت + وضعیت عملیات ═══════════════ */

/**
 * رزرو اتمیک ظرفیت + گذار عملیات به reserved — یک تراکنش آرایه‌ای ۴-عبارتی:
 *
 *   ۱) UPDATE گذار op (reserving → reserved) — فقط برندهٔ گذار ادامه می‌یابد
 *   ۲) اگر گذار انجام نشد → خطای عمدی (abs(INT_MIN)) → rollback کل
 *   ۳) UPDATE رزرو صندلی (booked + g فقط اگر جا هست)
 *   ۴) اگر صندلی گرفته نشد → خطای عمدی → rollback کل (گذار هم بی‌اثر می‌ماند)
 *
 * چرا این طراحی؟
 *  - تراکنش «آرایه‌ای» Prisma روی SQLite زیر فشار هم‌زمانی پایدار است
 *    (برخلاف تراکنش تعاملی که در تست با ۵ درخواست هم‌زمان به P1008/قفل انجامید).
 *  - گاردهای ۲ و ۴ با «INSERT شرطی با همان id عملیات» نقض یکتایی PK می‌سازند
 *    تا کل تراکنش rollback شود — یعنی گذار op و گرفتن صندلی «یا هر دو یا
 *    هیچ‌کدام»: هیچ پنجرهٔ crash بین این دو باقی نمی‌ماند (قید PK همیشه فعال است).
 *  - در catch با «خواندن وضعیت op + انتظار کوتاه» تشخیص داده می‌شود کدام گارد
 *    فعال بوده (پایدارتر از متن‌یابی پیام خطا).
 *
 * خطاها و مسیرها:
 *  - برندهٔ گذار نبودیم (resume هم‌زمان) → rollback → op دوباره خوانده می‌شود؛
 *    reserved یعنی رزروِ دیگری معتبر است → true (بدون گرفتن دوبارهٔ ظرفیت).
 *  - صندلی نبود → rollback → op هنوز reserving → failOp → false (۴۰۹ ظرفیت).
 */
export async function reserveCapacity(opId: string, programSlug: string, guests: number, capacity: number): Promise<boolean> {
  return withBusyRetry(async () => {
    // پیش‌بررسی سریع: op از قبل reserved (resume پس از Crash) → ظرفیت قبلاً گرفته شده
    const pre = await db.bookingOp.findUnique({ where: { id: opId }, select: { status: true } });
    if (pre?.status === OP_RESERVED) return true;
    if (pre && pre.status !== OP_RESERVING) return false;

    try {
      await db.$transaction([
        // ۱) گذار شرطی op — فقط از reserving
        db.$executeRawUnsafe(
          `UPDATE "BookingOp" SET "status" = 'reserved', "updatedAt" = ? WHERE "id" = ? AND "status" = 'reserving'`,
          new Date(),
          opId
        ),
        // ۲) گارد گذار: اگر عبارت ۱ هیچ ردیفی را تغییر نداد، INSERT با «همان id»
        //    اجرا می‌شود → نقض یکتایی PK → خطا → rollback کل تراکنش
        db.$executeRawUnsafe(
          `INSERT INTO "BookingOp" ("id") SELECT ? WHERE changes() = 0`,
          opId
        ),
        // ۳) رزرو شرطی صندلی — فقط اگر هنوز جا هست
        db.$executeRawUnsafe(
          `UPDATE "Program" SET "booked" = "booked" + ? WHERE "slug" = ? AND "booked" <= ?`,
          guests,
          programSlug,
          capacity - guests
        ),
        // ۴) گارد صندلی: اگر عبارت ۳ هیچ ردیفی را تغییر نداد → نقض PK → rollback
        //    (گذار op در عبارت ۱ هم بی‌اثر می‌شود — «یا هر دو یا هیچ‌کدام»)
        db.$executeRawUnsafe(
          `INSERT INTO "BookingOp" ("id") SELECT ? WHERE changes() = 0`,
          opId
        ),
      ]);
      return true;
    } catch {
      // rollback شده — کدام شاخه؟ با خواندن وضعیت op (با کمی صبر برای commit برندهٔ
      // هم‌زمان) تشخیص می‌دهیم؛ پیام خطا را متن‌یابی نمی‌کنیم (ناپایدار است).
      for (let i = 0; i < 4; i += 1) {
        const cur = await db.bookingOp.findUnique({ where: { id: opId }, select: { status: true } });
        if (cur?.status === OP_RESERVED) return true; // رزروِ دیگری معتبر است — ادامه
        if (cur?.status !== OP_RESERVING) return false; // failed/released/confirmed — ادامه نمی‌یابد
        await new Promise((r) => setTimeout(r, 150)); // شاید برندهٔ هم‌زمان هنوز commit نکرده
      }
      // هنوز reserving → صندلی نبود (rollback عبارت ۴) → failed
      await db.bookingOp.updateMany({
        where: { id: opId, status: OP_RESERVING },
        data: { status: OP_FAILED, note: "ظرفیت در همین لحظه تکمیل شد" },
      });
      bump("bookingCapacityConflict");
      return false;
    }
  });
}

/** عملیات را failed کند (گذار شرطی — idempotent). */
export async function failOp(opId: string, note: string): Promise<void> {
  await db.bookingOp.updateMany({
    where: { id: opId, status: { in: [OP_RESERVING, OP_RESERVED] } },
    data: { status: OP_FAILED, note: note.slice(0, 200) },
  });
}

/** تأیید نهایی عملیات پس از ساخت رکورد ثبت‌نام. */
export async function confirmOp(opId: string, bookingId: string): Promise<void> {
  await db.bookingOp.updateMany({
    where: { id: opId, status: { in: [OP_RESERVED, OP_RESERVING] } },
    data: { status: OP_CONFIRMED, bookingId },
  });
}

/**
 * آزادسازی ظرفیتِ یک عملیات رزروشده — گذار شرطی روی وضعیت + کاهش شرطی
 * ظرفیت؛ هر دو مرحله idempotent‌اند و اجرای چندباره فقط یک‌بار اثر می‌گذارد.
 */
export async function releaseOpCapacity(opId: string, programSlug: string, guests: number): Promise<boolean> {
  const done = await db.bookingOp.updateMany({
    where: { id: opId, status: OP_RESERVED },
    data: { status: OP_RELEASED, note: "رزرو بدون رکورد ماند — ظرفیت توسط بازیابی آزاد شد" },
  });
  if (done.count === 0) return false; // قبلاً تعیین تکلیف شده
  await db.program.updateMany({
    where: { slug: programSlug, booked: { gte: guests } },
    data: { booked: { decrement: guests } },
  });
  return true;
}

export { safeErr };
