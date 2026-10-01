import { NextRequest } from "next/server";
import { crudHandlers, guard, type FieldSpec } from "@/lib/admin-helpers";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  name: "string",
  role: "string",
  bio: "string",
  image: "string",
  active: "bool",
  sortOrder: "int",
};

const cfg = {
  model: "teamMember",
  auditLabel: "عضو تیم",
  spec: SPEC,
  orderBy: { sortOrder: "asc" as const },
  createDefaults: { active: true, sortOrder: 0, bio: "", image: "", name: "", role: "" },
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
  return crudHandlers({ ...cfg }).PUT(req);
}

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return crudHandlers(cfg).DELETE(req);
}
