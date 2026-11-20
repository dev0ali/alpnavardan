import { NextRequest } from "next/server";
import { crudHandlers, guard, type FieldSpec } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  name: "string",
  role: "string",
  content: "string",
  rating: "int",
  programLabel: "string",
  initials: "string",
  avatar: "string",
};

const cfg = {
  model: "testimonial",
  auditLabel: "نظرسنجی",
  spec: SPEC,
  createDefaults: { rating: 5, initials: "", programLabel: "", name: "", role: "", content: "", avatar: "" },
  validate: (data: Record<string, unknown>) =>
    !String(data.name ?? "").trim() || !String(data.content ?? "").trim()
      ? "نام و متن نظرسنجی الزامی است."
      : null,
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
