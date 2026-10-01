import { NextRequest } from "next/server";
import { crudHandlers, guard, type FieldSpec } from "@/lib/admin-helpers";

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
    simorgh: false,
  },
  auditLabel: "قله",
  duplicateMsg: "قله‌ای با این نام قبلاً ثبت شده است.",
  validate: (data: Record<string, unknown>) => {
    if (!String(data.name ?? "").trim() || Number(data.height) <= 0) {
      return "نام و ارتفاع قله الزامی است.";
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
