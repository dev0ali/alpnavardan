import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { effectiveStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

/**
 * درخواست «اطلاع از شروع ثبت‌نام» برای برنامه‌های در حالت «به‌زودی».
 *
 * - GET  /api/program-notify?slug=…  → وضعیت درخواست کاربر جاری
 * - POST /api/program-notify         → ثبت درخواست (بدنه: { programSlug })
 * - DELETE /api/program-notify       → لغو درخواست (query یا بدنه: { programSlug })
 *
 * فقط کاربر واردشده — هویت از نشست (getSessionUser)، نه از بدنه.
 */
async function slugFrom(req: NextRequest): Promise<string> {
  const fromQuery = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  if (fromQuery) return fromQuery;
  const body = (await req.json().catch(() => null)) as { programSlug?: string; slug?: string } | null;
  return String(body?.programSlug ?? body?.slug ?? "").trim();
}

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const slug = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  if (!slug) return NextResponse.json({ ok: false, error: "برنامه مشخص نیست." }, { status: 400 });

  const row = await db.programNotifyRequest.findUnique({
    where: { programSlug_memberId: { programSlug: slug, memberId: session.id } },
    select: { id: true },
  });
  return NextResponse.json({ ok: true, subscribed: Boolean(row) });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const slug = await slugFrom(req);
  if (!slug) return NextResponse.json({ ok: false, error: "برنامه مشخص نیست." }, { status: 400 });

  const program = await db.program.findUnique({
    where: { slug },
    select: { slug: true, status: true, startISO: true, endISO: true, durationDays: true },
  });
  if (!program) return NextResponse.json({ ok: false, error: "برنامه یافت نشد." }, { status: 404 });

  // فقط برای برنامه‌ای که ثبت‌نامش باز نشده («به‌زودی») معنا دارد
  if (effectiveStatus(program) !== "به‌زودی") {
    return NextResponse.json(
      { ok: false, error: "ثبت‌نام این برنامه باز شده است؛ می‌توانید مستقیم ثبت‌نام کنید." },
      { status: 409 }
    );
  }

  await db.programNotifyRequest.upsert({
    where: { programSlug_memberId: { programSlug: slug, memberId: session.id } },
    create: { programSlug: slug, memberId: session.id },
    update: {},
  });
  return NextResponse.json({ ok: true, subscribed: true });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const slug = await slugFrom(req);
  if (!slug) return NextResponse.json({ ok: false, error: "برنامه مشخص نیست." }, { status: 400 });

  await db.programNotifyRequest.deleteMany({
    where: { programSlug: slug, memberId: session.id, notifiedAt: null },
  });
  return NextResponse.json({ ok: true, subscribed: false });
}
