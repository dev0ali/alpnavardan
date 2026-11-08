import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const KINDS = new Set(["program", "report", "article"]);

/**
 * GET /api/ratings?kind=program&slug=damavand-south
 * میانگین و تعداد امتیازهای ثبت‌شده برای یک برنامه یا گزارش + امتیاز خود کاربر.
 * «امتیاز خود کاربر» از روی نشست سرور تشخیص داده می‌شود (کوکی cg_session)؛
 * هیچ پارامتری از مرورگر برای هویت پذیرفته نمی‌شود.
 */
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind") ?? "";
  const slug = req.nextUrl.searchParams.get("slug") ?? "";
  if (!KINDS.has(kind) || !slug) {
    return NextResponse.json({ error: "پارامترهای kind و slug الزامی است." }, { status: 400 });
  }
  const session = await getSessionUser(req);
  const [agg, mine] = await Promise.all([
    db.rating.aggregate({ where: { kind, slug }, _avg: { value: true }, _count: { _all: true } }),
    session ? db.rating.findFirst({ where: { kind, slug, userName: session.id } }) : null,
  ]);
  return NextResponse.json({
    avg: agg._avg.value ? Math.round(agg._avg.value * 10) / 10 : 0,
    count: agg._count._all,
    myRating: mine?.value ?? 0,
  });
}

/**
 * POST /api/ratings — ثبت/به‌روزرسانی امتیاز (۱ تا ۵) برای کاربر لاگین‌شده.
 *
 * امنیت: هویت رأی‌دهنده «فقط» از نشست معتبر سمت سرور (getSessionUser) گرفته
 * می‌شود و شناسهٔ یکتای عضو (session.id) در دیتابیس ذخیره می‌گردد — مقدار user
 * ارسالی از مرورگر کاملاً نادیده گرفته می‌شود تا ثبت امتیاز به نام دیگران
 * یا دست‌کاری میانگین‌ها ممکن نباشد.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ error: "برای ثبت امتیاز ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  let body: { kind?: string; slug?: string; value?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 });
  }

  const kind = (body.kind ?? "").trim();
  const slug = (body.slug ?? "").trim();
  const value = Math.round(Number(body.value));

  if (!KINDS.has(kind) || !slug) {
    return NextResponse.json({ error: "اطلاعات امتیاز ناقص است." }, { status: 400 });
  }
  if (!(value >= 1 && value <= 5)) {
    return NextResponse.json({ error: "امتیاز باید بین ۱ تا ۵ باشد." }, { status: 400 });
  }
  // موجودیت هدف باید واقعاً وجود داشته باشد
  const exists =
    kind === "program"
      ? await db.program.findUnique({ where: { slug }, select: { slug: true } })
      : kind === "article"
        ? await db.article.findUnique({ where: { slug }, select: { slug: true } })
        : await db.report.findUnique({ where: { slug }, select: { slug: true } });
  if (!exists) {
    return NextResponse.json({ error: "مورد موردنظر یافت نشد." }, { status: 404 });
  }

  const saved = await db.rating.upsert({
    where: { kind_slug_userName: { kind, slug, userName: session.id } },
    create: { kind, slug, userName: session.id, value },
    update: { value },
  });

  const agg = await db.rating.aggregate({
    where: { kind, slug },
    _avg: { value: true },
    _count: { _all: true },
  });

  // میانگین زنده روی خود رکورد ذخیره می‌شود تا کارت‌ها هم به‌روز باشند
  // (مقاله فیلد امتیاز ندارد — فقط پاسخ زنده برمی‌گردد)
  const avg = agg._avg.value ? Math.round(agg._avg.value * 10) / 10 : 0;
  if (kind === "program") {
    await db.program.update({
      where: { slug },
      data: { rating: avg, reviewsCount: agg._count._all },
    });
  } else if (kind === "report") {
    await db.report.update({
      where: { slug },
      data: { rating: avg },
    });
  }

  return NextResponse.json({ ok: true, avg, count: agg._count._all, myRating: saved.value });
}
