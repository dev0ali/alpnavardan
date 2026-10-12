import { NextRequest } from "next/server";
import { crudHandlers, guard, type FieldSpec } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  url: "string",
  title: "string",
  dateLabel: "string",
  location: "string",
  peak: "string",
  photographer: "string",
  category: "string",
  tall: "bool",
};

const cfg = {
  model: "galleryImage",
  auditLabel: "تصویر گالری",
  spec: SPEC,
  createDefaults: { tall: false, url: "", title: "", dateLabel: "", location: "", peak: "", photographer: "", category: "منظره" },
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
  return crudHandlers({ model: "galleryImage", spec: SPEC }).DELETE(req);
}
