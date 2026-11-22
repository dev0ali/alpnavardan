import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";
import { toFa } from "@/lib/fa";
import { sweepExpiredPrograms } from "@/lib/sweep";
import {
  notifyProgramDateChanged,
  notifyProgramRegistrationOpened,
  notifyProgramCancelledToRequesters,
  notifyWaitlistCapacityOpened,
} from "@/lib/program-notify";
import { purgeProgramNotifications } from "@/lib/notifications";
import { cancelProgramBookings, isCancelTransition } from "@/lib/program-cancel";
import { recordSlugChange, clearSlugRedirects, takeSlugAddress } from "@/lib/slug-redirect";

export const dynamic = "force-dynamic";

/** Structured columns stored as JSON strings in SQLite — hydrated back for the UI. */
const SPEC: FieldSpec = {
  slug: "string",
  title: "string",
  peakName: "string",
  province: "string",
  cityRegion: "string",
  category: "string",
  difficulty: "string",
  status: "string",
  durationDays: "int",
  nights: "int",
  maxAlt: "int",
  price: "int",
  isFree: "bool",
  startDateLabel: "string",
  endDateLabel: "string",
  startISO: "string",
  endISO: "string",
  regDeadlineLabel: "string",
  capacity: "int",
  image: "string",
  imageFocus: "string",
  summary: "string",
  description: "string",
  itinerary: "json",
  meals: "json",
  gear: "json",
  faq: "json",
  includes: "json",
  excludes: "json",
  guide: "json",
  departureTime: "string",
  returnTime: "string",
  trackSlug: "string",
  forecastUrl: "string",
  forecastCacheHours: "int",
  published: "bool",
};

const transformOut = (row: Record<string, unknown>) => ({
  ...row,
  itinerary: parseJson(row.itinerary, [] as unknown[]),
  meals: parseJson(row.meals, [] as unknown[]),
  gear: parseJson(row.gear, [] as unknown[]),
  faq: parseJson(row.faq, [] as unknown[]),
  includes: parseJson(row.includes, [] as unknown[]),
  excludes: parseJson(row.excludes, [] as unknown[]),
  guide: parseJson(row.guide, { name: "", role: "", initials: "" }),
});

const handlers = crudHandlers({
  model: "program",
  auditLabel: "برنامه",
  spec: SPEC,
  orderBy: { createdAt: "desc" },
  createDefaults: {
    durationDays: 0,
    nights: 0,
    maxAlt: 0,
    price: 0,
    isFree: false,
    capacity: 0,
    booked: 0,
    departureTime: "",
    returnTime: "",
    startDateLabel: "",
    endDateLabel: "",
    regDeadlineLabel: "",
    startISO: "",
    peakName: "",
    province: "",
    cityRegion: "",
    category: "",
    difficulty: "",
    status: "",
    image: "",
    imageFocus: "",
    summary: "",
    description: "",
    itinerary: "[]",
    meals: "[]",
    gear: "[]",
    faq: "[]",
    includes: "[]",
    excludes: "[]",
    guide: JSON.stringify({ name: "", role: "", initials: "" }),
    forecastCacheHours: 6,
    published: true,
  },
  transformOut,
  validate: (data) => {
    if (!String(data.slug ?? "").trim() || !String(data.title ?? "").trim()) {
      return "عنوان و اسلاگ برنامه الزامی است.";
    }
    const fu = String(data.forecastUrl ?? "").trim();
    if (fu && !isValidMountainForecastUrl(fu)) {
      return "لینک هواشناسی دقیق باید نشانی معتبر mountain-forecast.com/peaks/… باشد.";
    }
    const ch = Math.round(Number(data.forecastCacheHours));
    if (data.forecastCacheHours !== undefined && data.forecastCacheHours !== "" && (!Number.isFinite(ch) || ch < 1 || ch > 168)) {
      return "بازهٔ کش آب و هوا باید عددی بین ۱ تا ۱۶۸ ساعت باشد.";
    }
    if (data.capacity !== undefined && (!Number.isFinite(Number(data.capacity)) || Number(data.capacity) < 0)) {
      return "ظرفیت برنامه باید عددی غیرمنفی باشد.";
    }
    // وضعیت‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» بدون قیمت یا سوییچ رایگان مجاز نیستند (سند بند ۱)
    const status = String(data.status ?? "");
    if (status === "در حال ثبت‌نام" || status === "تکمیل ظرفیت") {
      const price = Math.round(Number(data.price ?? 0));
      const isFree = data.isFree === true;
      if (!isFree && !(price > 0)) {
        return "برای وضعیت «در حال ثبت‌نام» یا «تکمیل ظرفیت»، قیمت برنامه را وارد کنید یا سوییچ «برنامهٔ رایگان» را فعال کنید.";
      }
    }
    return null;
  },
  // ظرفیت جدید نمی‌تواند کمتر از ثبت‌نام‌های فعال باشد — وگرنه شمارندهٔ booked
  // بالاتر از capacity می‌رود و برنامهٔ «تکمیل» به‌نظر می‌رسد در حالی که جا هست.
  validateAsync: async (data, body) => {
    if (data.capacity === undefined) return null;
    const cap = Math.round(Number(data.capacity));
    if (!Number.isFinite(cap) || cap < 0) return null; // validate بالا رد می‌کند
    const id = String(body?.id ?? "");
    if (!id) return null; // برنامهٔ جدید — booked=0
    const cur = await db.program.findUnique({ where: { id }, select: { booked: true } });
    if (cur && cap < cur.booked) {
      return `ظرفیت جدید (${toFa(cap)}) کمتر از ثبت‌نام‌های فعال (${toFa(cur.booked)}) است؛ ابتدا ثبت‌نام‌ها را لغو کنید.`;
    }
    return null;
  },
  duplicateMsg: "اسلاگ تکراری است — برای این برنامه نشانی دیگری انتخاب کنید.",
  // حذف رکورد سئو همراه با حذف برنامه — دادهٔ یتیم در جدول SeoMeta نماند
  afterDelete: async (id, gone) => {
    await db.seoMeta.deleteMany({ where: { contentType: "program", contentId: id } });
    await clearSlugRedirects("program", String(gone.slug ?? ""));
    // اعلان‌های لینک‌شده به برنامه هم یتیم می‌شوند (کلیک ← «برنامه‌ای وجود ندارد»)
    // — همراه برنامه پاک می‌شوند تا صندوق اعلان‌ها تمیز بماند.
    await purgeProgramNotifications(String(gone.slug ?? "")).catch(() => 0);
  },
  // تغییر اسلاگ برنامه → ریدایرکت دائمی قدیمی → جدید (رکورد سئو با id ثابت است و جابه‌جا نمی‌شود)
  afterUpdate: async (_id, item, prev) => {
    const slug = String(item.slug ?? "");
    const old = String(prev.slug ?? "");
    if (slug && old && slug !== old) await recordSlugChange("program", old, slug);

    // ── بازگشایی/بسته‌شدن خودکار ظرفیت (اصلاحیهٔ بند ۴) ──
    // بازگشایی خودکار «تکمیل ظرفیت → در حال ثبت‌نام» فقط وقتی:
    //  ۱) ظرفیت در همین ذخیره افزایش یافته باشد،
    //  ۲) وضعیت قبلی «تکمیل ظرفیت» بوده باشد،
    //  ۳) ادمین وضعیت را هم‌زمان عوض نکرده باشد.
    // هیچ sweep سراسری نیست — برنامه‌هایی که عمداً دستی «تکمیل ظرفیت» اند
    // (مثل ظرفیت بستهٔ اطلاعاتی) با ذخیره‌های عادی باز نمی‌شوند.
    const capacity = Math.round(Number(item.capacity ?? 0));
    const prevCapacity = Math.round(Number(prev.capacity ?? 0));
    const booked = Math.round(Number(item.booked ?? 0));
    const wasFull = String(prev.status ?? "") === "تکمیل ظرفیت";
    const statusUntouched = String(item.status ?? "") === String(prev.status ?? "");
    if (wasFull && statusUntouched && capacity > prevCapacity && capacity - booked > 0) {
      await db.program.update({ where: { slug }, data: { status: "در حال ثبت‌نام" } });
      await notifyWaitlistCapacityOpened(slug);
      return;
    }
    // تغییر دستی وضعیت «تکمیل ظرفیت» → «در حال ثبت‌نام» → فقط اعلان به نوبت لیست انتظار
    if (wasFull && String(item.status ?? "") === "در حال ثبت‌نام" && capacity - booked > 0) {
      await notifyWaitlistCapacityOpened(slug);
      return;
    }
    // بسته‌شدن: «در حال ثبت‌نام» ولی ظرفیت پر → «تکمیل ظرفیت» (بدون اعلان)
    if (String(item.status ?? "") === "در حال ثبت‌نام" && capacity - booked <= 0) {
      await db.program.update({ where: { slug }, data: { status: "تکمیل ظرفیت" } });
    }
  },
  afterCreate: async (item) => {
    await takeSlugAddress("program", String(item.slug ?? ""));
  },
});

/**
 * وقتی ذخیرهٔ ادمین موفق بود و وضعیت برنامه «در حال ثبت‌نام» شد، به کاربرانی که
 * در حالت «به‌زودی» درخواست اطلاع‌رسانی داده‌اند خبر بده (best-effort — هرگز
 * ذخیره را خراب نمی‌کند).
 * توجه: «شروع ثبت‌نام» فقط از «به‌زودی» فعال می‌شود؛ برگشت از «تکمیل ظرفیت»
 * فقط اعلان «بازشدن ظرفیت» دارد (سند بند ۷).
 */
async function maybeNotifyOpened(
  body: Record<string, unknown> | null,
  res: Response,
  prev?: { status: string } | null
): Promise<void> {
  try {
    if (!res.ok || !body) return;
    if (String(body.status ?? "") !== "در حال ثبت‌نام") return;
    const slug = String(body.slug ?? "").trim();
    if (!slug) return;
    if (prev && String(prev.status ?? "") !== "به‌زودی") return;
    await notifyProgramRegistrationOpened(slug);
  } catch {
    /* ignore — اطلاع‌رسانی نباید ذخیرهٔ ادمین را متوقف کند */
  }
}

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  // auto-expiry so the admin list always mirrors the public status
  await sweepExpiredPrograms();
  // توجه: sweep ظرفیت حذف شد (اصلاحیهٔ بند ۴) — بازگشایی فقط با شرط‌های
  // سه‌گانه در afterUpdate یا لغو/کاهش ثبت‌نام انجام می‌شود.
  return handlers.GET();
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.clone().json().catch(() => null)) as Record<string, unknown> | null;
  const res = await handlers.POST(req);
  await maybeNotifyOpened(body, res);
  return res;
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.clone().json().catch(() => null)) as Record<string, unknown> | null;
  // وضعیت و تاریخ قبلی — پیش از به‌روزرسانی، برای تشخیص گذار به «لغو شده» و تغییر تاریخ
  const id = String(body?.id ?? "").trim();
  const prev = id
    ? await db.program.findUnique({
        where: { id },
        select: { status: true, startISO: true, endISO: true, startDateLabel: true, capacity: true, booked: true },
      }).catch(() => null)
    : null;
  const res = await handlers.PUT(req);
  await maybeNotifyOpened(body, res, prev);
  try {
    if (res.ok && isCancelTransition(prev?.status, String(body?.status ?? ""))) {
      const slug = String(body?.slug ?? "").trim();
      const title = String(body?.title ?? "").trim();
      const result = await cancelProgramBookings(slug, title);
      // اطلاع لغو به تیک‌خورده‌های «به‌زودی» هم می‌رسد (خواستهٔ کاربر)
      const requesters = await notifyProgramCancelledToRequesters(slug, title);
      console.log(`[program-cancel] ${slug}:`, result, `requesters notified: ${requesters}`);
    }
    // تغییر تاریخ برنامه → اعلان به ثبت‌نام‌شده‌های فعال (خواستهٔ کاربر)
    if (res.ok && prev) {
      const newStartDay = String(body?.startISO ?? "").trim().slice(0, 10);
      const newEndDay = String(body?.endISO ?? "").trim().slice(0, 10);
      const newLabel = String(body?.startDateLabel ?? "").trim();
      const newEndLabel = String(body?.endDateLabel ?? "").trim();
      const dateChanged =
        (newStartDay && newStartDay !== prev.startISO.slice(0, 10)) ||
        (newEndDay && newEndDay !== prev.endISO.slice(0, 10)) ||
        (!newStartDay && !!newLabel && newLabel !== prev.startDateLabel);
      if (dateChanged && (newStartDay || newLabel)) {
        const slug = String(body?.slug ?? "").trim();
        const title = String(body?.title ?? "").trim();
        const notified = await notifyProgramDateChanged(slug, title, newLabel || newStartDay, newEndLabel);
        if (notified > 0) console.log(`[program-date] ${slug}: notified ${notified} bookings`);
      }
    }
  } catch {
    /* ignore — اطلاع‌رسانی‌ها نباید ذخیرهٔ ادمین را متوقف کنند */
  }
  return res;
}

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.DELETE(req);
}
