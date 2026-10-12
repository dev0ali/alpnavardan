import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { toFa, faTodayShort } from "@/lib/fa";

export const dynamic = "force-dynamic";

/** POST /api/reports/[slug]/comments — add a comment to a trip report. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const text = String(body?.body ?? "").trim();
  if (!name || !text) {
    return NextResponse.json({ error: "نام و متن دیدگاه الزامی است." }, { status: 400 });
  }
  const report = await db.report.findUnique({ where: { slug } });
  if (!report) {
    return NextResponse.json({ error: "گزارش یافت نشد" }, { status: 404 });
  }
  const session = await getSessionUser(req);
  const comment = await db.comment.create({
    data: { reportSlug: slug, name, body: text, dateLabel: faTodayShort(), ownerId: session?.id ?? "" },
  });
  return NextResponse.json({
    comment: { id: comment.id, name: comment.name, body: comment.body, dateLabel: toFa(comment.dateLabel), ownerId: comment.ownerId, createdAt: comment.createdAt },
    ok: true,
  });
}
