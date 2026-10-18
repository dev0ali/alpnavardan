import { NextRequest } from "next/server";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";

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
  province: "string",
  cityRegion: "string",
  trackSlug: "string",
  published: "bool",
};

const transformOut = (row: Record<string, unknown>) => ({
  ...row,
  stats: parseJson(row.stats, { startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "" }),
  images: parseJson(row.images, [] as unknown[]),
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
    stats: JSON.stringify({ startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "" }),
    images: "[]",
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
