import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const KINDS = new Set(["program", "report"]);

/**
 * GET /api/ratings?kind=program&slug=damavand-south&user=…
 * میانگین و تعداد امتیازهای ثبت‌شده برای یک برنامه یا گزارش + امتیاز خود کاربر.
 */
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind") ?? "";
  const slug = req.nextUrl.searchParams.get("slug") ?? "";
  if (!KINDS.has(kind) || !slug) {
    return NextResponse.json({ error: "پارامترهای kind و slug الزامی است." }, { status: 400 });
  }
  const user = req.nextUrl.searchParams.get("user");
  const [agg, mine] = await Promise.all([
    db.rating.aggregate({ where: { kind, slug }, _avg: { value: true }, _count: { _all: true } }),
    user ? db.rating.findFirst({ where: { kind, slug, userName: user } }) : null,
  ]);
  return NextResponse.json({
    avg: agg._avg.value ? Math.round(agg._avg.value * 10) / 10 : 0,
    count: agg._count._all,
    myRating: mine?.value ?? 0,
  });
}

/**
 * POST /api/ratings — ثبت/به‌روزرسانی امتیاز (۱ تا ۵) برای کاربر لاگین‌شده.
 * Gate ورود سمت کلاینت با requireAuth (منوی شناور ورود/ثبت‌نام) انجام می‌شود؛
 * اینجا اعتبار داده و وجود رکورد هدف بررسی می‌شود.
 */
export async function POST(req: NextRequest) {
  let body: { kind?: string; slug?: string; user?: string; value?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 });
  }

  const kind = (body.kind ?? "").trim();
  const slug = (body.slug ?? "").trim();
  const user = (body.user ?? "").trim();
  const value = Math.round(Number(body.value));

  if (!KINDS.has(kind) || !slug || !user) {
    return NextResponse.json({ error: "اطلاعات امتیاز ناقص است." }, { status: 400 });
  }
  if (!(value >= 1 && value <= 5)) {
    return NextResponse.json({ error: "امتیاز باید بین ۱ تا ۵ باشد." }, { status: 400 });
  }
  // موجودیت هدف باید واقعاً وجود داشته باشد
  const exists =
    kind === "program"
      ? await db.program.findUnique({ where: { slug }, select: { slug: true } })
      : await db.report.findUnique({ where: { slug }, select: { slug: true } });
  if (!exists) {
    return NextResponse.json({ error: "مورد موردنظر یافت نشد." }, { status: 404 });
  }

  const saved = await db.rating.upsert({
    where: { kind_slug_userName: { kind, slug, userName: user } },
    create: { kind, slug, userName: user.slice(0, 60), value },
    update: { value },
  });

  const agg = await db.rating.aggregate({
    where: { kind, slug },
    _avg: { value: true },
    _count: { _all: true },
  });

  // میانگین زنده روی خود رکورد ذخیره می‌شود تا کارت‌ها هم به‌روز باشند
  const avg = agg._avg.value ? Math.round(agg._avg.value * 10) / 10 : 0;
  if (kind === "program") {
    await db.program.update({
      where: { slug },
      data: { rating: avg, reviewsCount: agg._count._all },
    });
  } else {
    await db.report.update({
      where: { slug },
      data: { rating: avg },
    });
  }

  return NextResponse.json({ ok: true, avg, count: agg._count._all, myRating: saved.value });
}
