import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  VID_COOKIE,
  VID_MAX_AGE,
  resolveVisitorId,
  visitorCookieOptions,
} from "@/lib/visitor-id";
import { decodePathSegment } from "@/lib/slug";

export const dynamic = "force-dynamic";

/**
 * بازخورد مقاله («آیا این مقاله برای شما مفید بود؟»).
 *
 * GET  /api/articles/[slug]/feedback → { up, down, myValue }
 * POST /api/articles/[slug]/feedback { value: 1 | -1 } → { ok, up, down, myValue }
 *
 * هویت رأی‌دهنده: عضو واردشده (نشست معتبر) یا بازدیدکنندهٔ مهمان (کوکی
 * اول‌شخص alenord_vid). کلید یکتای (مقاله، بازدیدکننده) تضمین می‌کند هر
 * بازدیدکننده فقط یک رأی داشته باشد — با رفرش صفحه شمارنده بالا نمی‌رود.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  const slug = decodePathSegment(slugRaw);
  const session = await getSessionUser(req).catch(() => null);
  const { vid, fresh } = resolveVisitorId(req);
  const visitorId = session?.id ?? vid;

  const [agg, mine] = await Promise.all([
    db.articleFeedback.groupBy({
      by: ["value"],
      where: { articleSlug: slug },
      _count: { _all: true },
    }),
    db.articleFeedback.findUnique({
      where: { articleSlug_visitorId: { articleSlug: slug, visitorId } },
      select: { value: true },
    }),
  ]);

  const up = agg.find((g) => g.value > 0)?._count._all ?? 0;
  const down = agg.find((g) => g.value < 0)?._count._all ?? 0;

  const res = NextResponse.json({ up, down, myValue: mine?.value ?? 0 });
  if (fresh) {
    res.cookies.set(VID_COOKIE, vid, { ...visitorCookieOptions, maxAge: VID_MAX_AGE });
  }
  return res;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  const slug = decodePathSegment(slugRaw);

  let body: { value?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 });
  }

  const value = Math.sign(Math.round(Number(body?.value)));
  if (value !== 1 && value !== -1) {
    return NextResponse.json({ error: "مقدار بازخورد نامعتبر است." }, { status: 400 });
  }

  const article = await db.article.findUnique({
    where: { slug },
    select: { slug: true, published: true },
  });
  if (!article || article.published === false) {
    return NextResponse.json({ error: "مقاله یافت نشد." }, { status: 404 });
  }

  const session = await getSessionUser(req).catch(() => null);
  const { vid, fresh } = resolveVisitorId(req);
  const visitorId = session?.id ?? vid;

  // یک رأی برای هر بازدیدکننده — رأی بعدی همان ردیف را به‌روزرسانی می‌کند
  const key = { articleSlug_visitorId: { articleSlug: slug, visitorId } };
  const existing = await db.articleFeedback.findUnique({ where: key, select: { value: true } });
  if (!existing || existing.value !== value) {
    await db.articleFeedback.upsert({
      where: key,
      create: { articleSlug: slug, visitorId, value },
      update: { value },
    });
  }

  const agg = await db.articleFeedback.groupBy({
    by: ["value"],
    where: { articleSlug: slug },
    _count: { _all: true },
  });
  const up = agg.find((g) => g.value > 0)?._count._all ?? 0;
  const down = agg.find((g) => g.value < 0)?._count._all ?? 0;

  const res = NextResponse.json({ ok: true, up, down, myValue: value });
  if (fresh) {
    res.cookies.set(VID_COOKIE, vid, { ...visitorCookieOptions, maxAge: VID_MAX_AGE });
  }
  return res;
}
