import { NextRequest } from "next/server";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { recordSlugChange, clearSlugRedirects, takeSlugAddress } from "@/lib/slug-redirect";
import { normalizeTripDifficulty } from "@/lib/fa";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  slug: "string",
  title: "string",
  subtitle: "string",
  excerpt: "string",
  cover: "string",
  imageFocus: "string",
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
  difficulty: normalizeTripDifficulty(row.difficulty),
  stats: parseJson(row.stats, { startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "", people: "" }),
  images: parseJson(row.images, [] as unknown[]),
  guide: parseJson(row.guide, {} as Record<string, unknown>),
  itinerary: parseJson(row.itinerary, [] as unknown[]),
});

/**
 * شمارش بازخورد گزارش («آیا این گزارش برای شما مفید بود؟») — برای ستون «بازخورد»
 * جدول گزارش‌های پنل. رأی هر بازدیدکننده یک‌بار شمرده می‌شود (کلید یکتای
 * گزارش+بازدیدکننده در جدول ReportFeedback) — عین ستون بازخوردِ مقالات.
 */
async function withFeedbackCounts(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return rows;
  const grouped = await db.reportFeedback.groupBy({
    by: ["reportSlug", "value"],
    _count: { _all: true },
  });
  const up = new Map<string, number>();
  const down = new Map<string, number>();
  for (const g of grouped) {
    const slug = String(g.reportSlug);
    if (g.value > 0) up.set(slug, (up.get(slug) ?? 0) + g._count._all);
    else down.set(slug, (down.get(slug) ?? 0) + g._count._all);
  }
  return rows.map((row) => {
    const slug = String(row.slug ?? "");
    return {
      ...row,
      feedbackUp: up.get(slug) ?? 0,
      feedbackDown: down.get(slug) ?? 0,
    };
  });
}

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
    imageFocus: "",
    author: "",
    authorRole: "",
    programTitle: "",
    difficulty: "",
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
  enrich: withFeedbackCounts,
  validate: (data) => {
    data.difficulty = normalizeTripDifficulty(data.difficulty);
    return !String(data.slug ?? "").trim() || !String(data.title ?? "").trim()
      ? "عنوان و اسلاگ گزارش الزامی است."
      : !String(data.subtitle ?? "").trim()
        ? "زیرعنوان گزارش الزامی است — زیر تیتر در هیرو نمایش داده می‌شود."
        : !String(data.province ?? "").trim() || !String(data.cityRegion ?? "").trim()
          ? "استان و شهر / منطقه گزارش الزامی است."
          : null;
  },
  duplicateMsg: "اسلاگ تکراری است — برای این گزارش نشانی دیگری انتخاب کنید.",
  // حذف رکورد سئو همراه با حذف گزارش — دادهٔ یتیم در جدول SeoMeta نماند
  afterDelete: async (_id, gone) => {
    await db.seoMeta.deleteMany({ where: { contentType: "report", contentId: _id } });
    await clearSlugRedirects("report", String(gone.slug ?? ""));
    // بازخورد خوانندگان روی گزارش هم با خودِ گزارش پاک می‌شود
    await db.reportFeedback.deleteMany({ where: { reportSlug: String(gone.slug ?? "") } });
  },
  // تغییر اسلاگ گزارش → ریدایرکت دائمی قدیمی → جدید (رکورد سئو با id ثابت است و جابه‌جا نمی‌شود)
  afterUpdate: async (_id, item, prev) => {
    const slug = String(item.slug ?? "");
    const old = String(prev.slug ?? "");
    if (slug && old && slug !== old) {
      await recordSlugChange("report", old, slug);
      // بازخورد خوانندگان همراه گزارش جابه‌جا می‌شود (عین مقالات)
      await db.reportFeedback.updateMany({ where: { reportSlug: old }, data: { reportSlug: slug } });
    }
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
