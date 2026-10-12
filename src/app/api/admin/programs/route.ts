import { NextRequest } from "next/server";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";
import { sweepExpiredPrograms } from "@/lib/sweep";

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
  trackSlug: "string",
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
  },
  transformOut,
  validate: (data) =>
    !String(data.slug ?? "").trim() || !String(data.title ?? "").trim()
      ? "عنوان و اسلاگ برنامه الزامی است."
      : null,
  duplicateMsg: "اسلاگ تکراری است — برای این برنامه نشانی دیگری انتخاب کنید.",
});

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
