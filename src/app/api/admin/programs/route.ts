import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";
import { toFa } from "@/lib/fa";
import { sweepExpiredPrograms } from "@/lib/sweep";
import { notifyProgramDateChanged, notifyProgramRegistrationOpened, notifyProgramCancelledToRequesters } from "@/lib/program-notify";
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
  priceMember: "int",
  priceGuest: "int",
  startDateLabel: "string",
  endDateLabel: "string",
  startISO: "string",
  endISO: "string",
  regDeadlineLabel: "string",
  capacity: "int",
  rating: "float",
  reviewsCount: "int",
  image: "string",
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
    priceMember: 0,
    priceGuest: 0,
    capacity: 0,
    booked: 0,
    rating: 0,
    reviewsCount: 0,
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
  },
  afterCreate: async (item) => {
    await takeSlugAddress("program", String(item.slug ?? ""));
  },
});

/**
 * وقتی ذخیرهٔ ادمین موفق بود و وضعیت برنامه «در حال ثبت‌نام» شد، به کاربرانی که
 * در حالت «به‌زودی» درخواست اطلاع‌رسانی داده‌اند خبر بده (best-effort — هرگز
 * ذخیره را خراب نمی‌کند).
 */
async function maybeNotifyOpened(body: Record<string, unknown> | null, res: Response): Promise<void> {
  try {
    if (!res.ok || !body) return;
    if (String(body.status ?? "") !== "در حال ثبت‌نام") return;
    const slug = String(body.slug ?? "").trim();
    if (!slug) return;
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
        select: { status: true, startISO: true, endISO: true, startDateLabel: true },
      }).catch(() => null)
    : null;
  const res = await handlers.PUT(req);
  await maybeNotifyOpened(body, res);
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
