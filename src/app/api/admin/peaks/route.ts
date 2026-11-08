import { NextRequest } from "next/server";
import { crudHandlers, guard, type FieldSpec } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";
import { recordSlugChange, clearSlugRedirects, takeSlugAddress } from "@/lib/slug-redirect";
import { peakUrlName } from "@/lib/slug";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  name: "string",
  height: "int",
  province: "string",
  range: "string",
  difficulty: "string",
  status: "string",
  bestSeason: "string",
  image: "string",
  description: "string",
  mapX: "float",
  mapY: "float",
  lat: "float",
  lng: "float",
  programsCount: "int",
  trackSlug: "string",
  forecastUrl: "string",
  forecastCacheHours: "int",
  simorgh: "bool",
};

const cfg = {
  model: "peak",
  spec: SPEC,
  orderBy: { height: "desc" as const },
  createDefaults: {
    province: "",
    range: "",
    difficulty: "متوسط",
    status: "منتشرشده",
    bestSeason: "",
    image: "",
    description: "",
    mapX: 50,
    mapY: 32,
    lat: 0,
    lng: 0,
    programsCount: 0,
    trackSlug: "",
    forecastCacheHours: 6,
    simorgh: false,
  },
  auditLabel: "قله",
  duplicateMsg: "قله‌ای با این نام قبلاً ثبت شده است.",
  // یکتایی نام قله — نام قله نشانی عمومی صفحهٔ آن است؛ تداخل یعنی URL مبهم
  validateAsync: async (data: Record<string, unknown>, body: Record<string, unknown>) => {
    const name = String(data.name ?? "").trim();
    if (!name) return null;
    const dup = await db.peak.findFirst({ where: { name }, select: { id: true } });
    if (dup && dup.id !== String(body.id ?? "")) return "قله‌ای با این نام قبلاً ثبت شده است — نام قله یکتا باشد.";
    return null;
  },
  // تغییر نام قله → ریدایرکت دائمی نشانی قدیمی به جدید (فرم خط‌تیره‌ای URL)
  afterUpdate: async (_id, item, prev) => {
    const name = String(item.name ?? "");
    const old = String(prev.name ?? "");
    if (name && old && name !== old) await recordSlugChange("peak", peakUrlName(old), peakUrlName(name));
  },
  afterCreate: async (item) => {
    await takeSlugAddress("peak", peakUrlName(String(item.name ?? "")));
  },
  afterDelete: async (_id, gone) => {
    await clearSlugRedirects("peak", peakUrlName(String(gone.name ?? "")));
  },
  validate: (data: Record<string, unknown>) => {
    if (!String(data.name ?? "").trim() || Number(data.height) <= 0) {
      return "نام و ارتفاع قله الزامی است.";
    }
    const fu = String(data.forecastUrl ?? "").trim();
    if (fu && !isValidMountainForecastUrl(fu)) {
      return "لینک هواشناسی دقیق باید نشانی معتبر mountain-forecast.com/peaks/… باشد.";
    }
    const ch = Math.round(Number(data.forecastCacheHours));
    if (data.forecastCacheHours !== undefined && data.forecastCacheHours !== "" && (!Number.isFinite(ch) || ch < 1 || ch > 168)) {
      return "بازهٔ کش آب و هوا باید عددی بین ۱ تا ۱۶۸ ساعت باشد.";
    }
    return null;
  },
};

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return crudHandlers(cfg).GET();
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return crudHandlers(cfg).POST(req);
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return crudHandlers(cfg).PUT(req);
}

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return crudHandlers(cfg).DELETE(req);
}
