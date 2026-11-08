import { NextRequest } from "next/server";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { recordSlugChange, clearSlugRedirects, takeSlugAddress } from "@/lib/slug-redirect";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  slug: "string",
  title: "string",
  subtitle: "string",
  excerpt: "string",
  cover: "string",
  author: "string",
  authorRole: "string",
  dateLabel: "string",
  dateISO: "string",
  programTitle: "string",
  difficulty: "string",
  durationLabel: "string",
  durationDays: "int",
  nights: "int",
  content: "string",
  stats: "json", // {startTime, summitTime, returnTime, distance, startAltitude, altitude}
  images: "json", // string[]
  type: "string",
  /** تاریخ بازگشت سفر (ISO) — تب «زمانبندی گزارش» */
  endISO: "string",
  /** شرایط جوی صعود — مقدار انتخابی از فهرست قابل ادیت */
  weather: "string",
  /** منبع آب در مسیر — دارد | ندارد | نامشخص */
  waterSource: "string",
  guide: "json", // GuideInfo {name, role, initials, avatar, crew[]}
  itinerary: "json", // ItineraryDay[] — روزشمار و مسیر
  province: "string",
  cityRegion: "string",
  trackSlug: "string",
  published: "bool",
};

const transformOut = (row: Record<string, unknown>) => ({
  ...row,
  stats: parseJson(row.stats, { startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "", people: "" }),
  images: parseJson(row.images, [] as unknown[]),
  guide: parseJson(row.guide, {} as Record<string, unknown>),
  itinerary: parseJson(row.itinerary, [] as unknown[]),
});

const handlers = crudHandlers({
  model: "report",
  auditLabel: "گزارش سفر",
  spec: SPEC,
  orderBy: { dateISO: "desc" },
  createDefaults: {
    likes: 0,
    type: "کوهنوردی",
    dateLabel: "",
    dateISO: "",
    excerpt: "",
    cover: "",
    author: "",
    authorRole: "",
    programTitle: "",
    difficulty: "متوسط",
    durationLabel: "",
    durationDays: 0,
    nights: 0,
    province: "",
    cityRegion: "",
    content: "",
    stats: JSON.stringify({ startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "", people: "" }),
    images: "[]",
    endISO: "",
    weather: "",
    waterSource: "نامشخص",
    guide: "{}",
    itinerary: "[]",
    published: true,
  },
  transformOut,
  validate: (data) =>
    !String(data.slug ?? "").trim() || !String(data.title ?? "").trim()
      ? "عنوان و اسلاگ گزارش الزامی است."
      : !String(data.subtitle ?? "").trim()
        ? "زیرعنوان گزارش الزامی است — زیر تیتر در هیرو نمایش داده می‌شود."
        : !String(data.province ?? "").trim() || !String(data.cityRegion ?? "").trim()
          ? "استان و شهر / منطقه گزارش الزامی است."
          : null,
  duplicateMsg: "اسلاگ تکراری است — برای این گزارش نشانی دیگری انتخاب کنید.",
  // حذف رکورد سئو همراه با حذف گزارش — دادهٔ یتیم در جدول SeoMeta نماند
  afterDelete: async (_id, gone) => {
    await db.seoMeta.deleteMany({ where: { contentType: "report", contentId: _id } });
    await clearSlugRedirects("report", String(gone.slug ?? ""));
  },
  // تغییر اسلاگ گزارش → ریدایرکت دائمی قدیمی → جدید (رکورد سئو با id ثابت است و جابه‌جا نمی‌شود)
  afterUpdate: async (_id, item, prev) => {
    const slug = String(item.slug ?? "");
    const old = String(prev.slug ?? "");
    if (slug && old && slug !== old) await recordSlugChange("report", old, slug);
  },
  afterCreate: async (item) => {
    await takeSlugAddress("report", String(item.slug ?? ""));
  },
});

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.GET();
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.POST(req);
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.PUT(req);
}

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.DELETE(req);
}
