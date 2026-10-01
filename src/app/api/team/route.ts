import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/team — active team members (اعضای تیم) ordered for the about page. */
export async function GET() {
  const rows = await db.teamMember.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ items: rows });
}
