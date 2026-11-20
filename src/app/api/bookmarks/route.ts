import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { applyGuideLabels } from "@/lib/guide-label";
import { applyPeakAltitudes } from "@/lib/peak-altitude";
import { hydrateProgram } from "@/lib/program-hydrate";

export const dynamic = "force-dynamic";

/**
 * نشان (بوکمارک) محتوا برای هر عضو — ذخیره در دیتابیس؛ جایگزین کامل
 * علاقه‌مندی کوکی‌محور قدیمی (hk-wishlist) که از سایت حذف شد.
 *
 *  - GET    → { slugs, items, reportSlugs, reportItems, articleSlugs, articleItems, total }
 *             هر سه دسته: برنامه‌ها، گزارش سفرها و مقالات (جدیدترین اول).
 *             items همان شکل آیتم‌های api/programs است؛ reportItems همان api/reports؛
 *             articleItems همان api/articles (تا کارت‌ها بدون تغییر شکل داده بخورند).
 *  - POST   → افزودن نشان (idempotent با upsert روی کلید memberId+kind+programSlug).
 *             kind: "program" (پیش‌فرض) | "report" | "article".
 *  - DELETE → با slug همان محتوا حذف می‌شود؛ بدون slug «همهٔ» نشان‌ها پاک می‌شوند.
 *
 * نشان‌ها فقط برای اعضای واردشده معنا دارند (خواستهٔ کاربر) — مهمان ۴۰۱ می‌گیرد.
 */

/** انواع محتوای قابل نشان‌کردن — همان kind جدول MemberBookmark */
const KINDS = ["program", "report", "article"] as const;
type Kind = (typeof KINDS)[number];
const DEFAULT_KIND: Kind = "program";

interface BookmarkBody {
  kind?: string;
  programSlug?: string;
  slug?: string;
}

async function bodyOf(req: NextRequest): Promise<BookmarkBody> {
  const fromQuery = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  const kindQuery = (req.nextUrl.searchParams.get("kind") ?? "").trim();
  if (fromQuery || kindQuery) return { programSlug: fromQuery, kind: kindQuery };
  return ((await req.json().catch(() => null)) as BookmarkBody | null) ?? {};
}

const slugOf = (b: BookmarkBody): string => String(b.programSlug ?? b.slug ?? "").trim();

/** نرمال‌سازی kind بدنه — نامعتبر → program (سازگاری با فراخوان‌های قدیمی) */
function kindOf(b: BookmarkBody): Kind {
  const k = (b.kind ?? "").trim();
  return (KINDS as readonly string[]).includes(k) ? (k as Kind) : DEFAULT_KIND;
}

/** وجود و انتشارِ محتوای هدف — پیش از ثبت نشان بررسی می‌شود */
async function targetExists(kind: Kind, slug: string): Promise<boolean> {
  if (kind === "program") {
    const p = await db.program.findUnique({ where: { slug }, select: { published: true } });
    return !!p && p.published !== false;
  }
  if (kind === "report") {
    const r = await db.report.findUnique({ where: { slug }, select: { published: true } });
    return !!r && r.published !== false;
  }
  const a = await db.article.findUnique({ where: { slug }, select: { published: true } });
  return !!a && a.published !== false;
}

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const rows = await db.memberBookmark.findMany({
    where: { memberId: session.id },
    orderBy: { createdAt: "desc" },
    select: { kind: true, programSlug: true },
  });

  const programSlugs = rows.filter((r) => (r.kind ?? "program") === "program").map((r) => r.programSlug);
  const reportSlugs = rows.filter((r) => r.kind === "report").map((r) => r.programSlug);
  const articleSlugs = rows.filter((r) => r.kind === "article").map((r) => r.programSlug);

  /* ── برنامه‌های نشان‌شده — حذف‌شده/منتشرنشده فیلتر می‌شوند؛ slugs خام
        برمی‌گردد تا دکمهٔ نشان روی کارت‌ها وضعیت درست داشته باشد ── */
  const programs = programSlugs.length
    ? await db.program.findMany({ where: { slug: { in: programSlugs }, published: true } })
    : [];
  const hydrated = await applyPeakAltitudes(await applyGuideLabels(programs.map((r) => hydrateProgram(r))));
  const bySlug = new Map((hydrated as Record<string, unknown>[]).map((p) => [String(p.slug), p]));
  const items = programSlugs.map((s) => bySlug.get(s)).filter(Boolean);

  /* ── گزارش‌های نشان‌شده — همان هیدراتِ api/reports (stats/images پارس‌شده،
        شمار دیدگاه‌ها و میانگین امتیاز) تا ReportGridCard بی‌تغییر کار کند ── */
  const reportItems = reportSlugs.length ? await hydrateReports(reportSlugs) : [];

  /* ── مقالات نشان‌شده — همان هیدراتِ api/articles (tags پارس‌شده، عکس نویسنده) ── */
  const articleItems = articleSlugs.length ? await hydrateArticles(articleSlugs) : [];

  return NextResponse.json({
    ok: true,
    slugs: programSlugs,
    items,
    reportSlugs,
    reportItems,
    articleSlugs,
    articleItems,
    total: items.length + reportItems.length + articleItems.length,
  });
}

/** هیدرات گزارش‌ها برای کارت‌ها — پارس JSON + دیدگاه + امتیاز (کیپی api/reports) */
async function hydrateReports(slugs: string[]): Promise<Record<string, unknown>[]> {
  const [rows, counts, ratings, members] = await Promise.all([
    db.report.findMany({ where: { slug: { in: slugs }, published: true } }),
    db.comment.groupBy({
      by: ["reportSlug"],
      where: { reportSlug: { in: slugs, not: "" }, approved: true },
      _count: { _all: true },
    }),
    db.rating.groupBy({
      by: ["slug"],
      where: { slug: { in: slugs }, kind: "report" },
      _avg: { value: true },
    }),
    // Member profiles -> author avatar matched by full name (same as articles)
    db.member.findMany({ select: { fullName: true, avatar: true } }),
  ]);
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }
  const countBySlug = new Map(counts.map((c) => [c.reportSlug, c._count._all]));
  const avgBySlug = new Map(ratings.map((r) => [r.slug, r._avg.value ? Math.round(r._avg.value * 10) / 10 : 0]));
  const bySlug = new Map(
    rows.map((r) => [
      r.slug,
      {
        ...r,
        stats: JSON.parse(String(r.stats)),
        images: JSON.parse(String(r.images)),
        reviewsCount: countBySlug.get(r.slug) ?? 0,
        rating: avgBySlug.get(r.slug) ?? 0,
        authorAvatar: avatarOf.get(String(r.author ?? "").trim()) ?? null,
      },
    ])
  );
  // حفظ ترتیب نشان‌زدن
  return slugs.map((s) => bySlug.get(s)).filter(Boolean) as Record<string, unknown>[];
}

/** هیدرات مقالات برای کارت‌ها — پارس tags + عکس پروفایل نویسنده (کیپی api/articles) */
async function hydrateArticles(slugs: string[]): Promise<Record<string, unknown>[]> {
  const [rows, members] = await Promise.all([
    db.article.findMany({ where: { slug: { in: slugs }, published: true } }),
    db.member.findMany({ select: { fullName: true, avatar: true } }),
  ]);
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }
  const bySlug = new Map(
    rows.map((a) => [
      a.slug,
      {
        ...a,
        tags: JSON.parse(String(a.tags)),
        authorAvatar: avatarOf.get(String(a.author ?? "").trim()) ?? null,
      },
    ])
  );
  return slugs.map((s) => bySlug.get(s)).filter(Boolean) as Record<string, unknown>[];
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const body = await bodyOf(req);
  const slug = slugOf(body);
  const kind = kindOf(body);
  if (!slug) return NextResponse.json({ ok: false, error: "محتوای مورد نظر مشخص نیست." }, { status: 400 });

  if (!(await targetExists(kind, slug))) {
    return NextResponse.json({ ok: false, error: "محتوای مورد نظر یافت نشد." }, { status: 404 });
  }

  // idempotent — دوباره زدن نشان خطا نمی‌دهد و ردیف تکراری نمی‌سازد
  await db.memberBookmark.upsert({
    where: { memberId_kind_programSlug: { memberId: session.id, kind, programSlug: slug } },
    create: { memberId: session.id, kind, programSlug: slug },
    update: {}, // ردیف موجود دست‌نخورده می‌ماند (تاریخ نشان اول باقی می‌ماند)
  });

  return NextResponse.json({ ok: true, bookmarked: true });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return NextResponse.json({ ok: false, error: "برای این کار وارد حساب خود شوید." }, { status: 401 });

  const body = await bodyOf(req);
  const slug = slugOf(body);
  const kind = kindOf(body);

  if (!slug) {
    // پاک‌کردن همهٔ نشان‌ها — دکمهٔ «پاک کردن همه» صفحهٔ علاقه‌مندی‌ها
    const cleared = await db.memberBookmark.deleteMany({ where: { memberId: session.id } });
    return NextResponse.json({ ok: true, cleared: cleared.count });
  }

  await db.memberBookmark.deleteMany({
    where: { memberId: session.id, kind, programSlug: slug },
  });

  return NextResponse.json({ ok: true, bookmarked: false });
}
