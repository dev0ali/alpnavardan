import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/testimonials — member quotes for the carousel. */
export async function GET() {
  const items = await db.testimonial.findMany();
  return NextResponse.json({ items });
}
