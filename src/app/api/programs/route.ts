import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { UPCOMING_STATUSES } from "@/lib/status";
import { getSettings } from "@/lib/settings";
import { parsePinnedPrograms } from "@/lib/site-settings";
import { sweepExpiredPrograms } from "@/lib/sweep";
import { applyGuideLabels } from "@/lib/guide-label";
import { applyPeakAltitudes } from "@/lib/peak-altitude";
import { hydrateProgram } from "@/lib/program-hydrate";

export const dynamic = "force-dynamic";

type ProgramItem = Record<string, unknown> & { slug: string; status: string; pinned: boolean };
const CACHE_TTL = 60_000;
const listCache = new Map<string, { at: number; items: ProgramItem[]; pinnedSlugs: string[] }>();

/**
 * آواتار سرپرست/مسئولین به‌صورت base64 داخل ستون guide ذخیره می‌شود (~۳۸KB
 * متن به‌ازای هر برنامه) و پاسخ «لیست» را تا ۱۰ برابر سنگین می‌کند. هیچ
 * ویوی فهرستی (خانه/برنامه‌ها/تقویم/نشان‌شده‌ها/پروفایل) آواتار سرپرست را
 * نمایش نمی‌دهد — فقط صفحهٔ جزئیات از مسیر جداگانهٔ [slug] آن را می‌خواند.
 * پس در پاسخ فهرست، data-URLها حذف می‌شوند (نام/نقش/حروف اول می‌ماند).
 */
function stripInlineGuideAvatars<
  T extends {
    guide?: {
      avatar?: unknown;
      crew?: { avatar?: unknown }[] | null;
    } | null;
  },
>(programs: T[]): T[] {
  return programs.map((p) => {
    const g = p.guide;
    if (!g || typeof g !== "object") return p;
    const nextGuide = { ...g };
    if (typeof nextGuide.avatar === "string" && nextGuide.avatar.startsWith("data:")) {
      nextGuide.avatar = "";
    }
    if (Array.isArray(nextGuide.crew)) {
      nextGuide.crew = nextGuide.crew.map((c) =>
        typeof c?.avatar === "string" && c.avatar.startsWith("data:") ? { ...c, avatar: "" } : c,
      );
    }
    return { ...p, guide: nextGuide };
  });
}


/** GET /api/programs — filtered, sorted, paginated program list. */
export async function GET(req: NextRequest) {
  // auto-expiry: past-date programs are persistently flipped to «پایان یافته»
  await sweepExpiredPrograms();
  // توجه: هیچ sweep سراسریِ ظرفیت اینجا نیست (اصلاحیهٔ بند ۴) — برنامه‌هایی که
  // عمداً دستی «تکمیل ظرفیت» اند نباید با هر بارگذاری صفحه باز شوند.
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  const category = sp.get("category") ?? "";
  const difficulty = sp.get("difficulty") ?? "";
  const province = sp.get("province") ?? "";
  const sort = sp.get("sort") ?? "newest";
  const limitParam = sp.get("limit");
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(24, Math.max(1, Number(sp.get("pageSize") ?? 6) || 6));
  // scope=upcoming → فقط برنامه‌های پیش‌رو (لغوشده/پایان‌یافته حذف)؛ در غیر این صورت همه
  const scope = sp.get("scope") ?? "";

  const where: Record<string, unknown> = { published: true };
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { peakName: { contains: q } },
      { province: { contains: q } },
      { cityRegion: { contains: q } },
      { summary: { contains: q } },
    ];
  }
  if (category && category !== "همه") where.category = category;
  if (difficulty && difficulty !== "همه سطوح") where.difficulty = difficulty;
  if (province && province !== "همه استان‌ها") where.province = province;
  // همهٔ برنامه‌های یک قله (اجراشده + در حال اجرا) — برای صفحهٔ قله و «برنامه‌های پیشین»
  const peak = sp.get("peak")?.trim();
  if (peak) {
    where.peakName = peak;
    delete where.OR;
  }
  const month = sp.get("month");
  if (month && month !== "همه ماه‌ها") where.startDateLabel = { contains: month };

  const orderBy =
    sort === "date"
      ? { startISO: "asc" as const }
      : sort === "priceAsc"
        ? { price: "asc" as const }
        : sort === "priceDesc"
          ? { price: "desc" as const }
          : sort === "oldest"
            ? { createdAt: "asc" as const }
            : { createdAt: "desc" as const };

  /* کش ۶۰ ثانیه‌ای فهرست برنامه‌ها — صفحه‌بندی به‌ازای هر صفحه، دیتابیس را
     دوباره نمی‌خواند؛ فقط همان صفحه از فهرست کش‌شده بریده می‌شود. */
  const cacheKey = JSON.stringify({ q, category, difficulty, province, sort, scope, peak: sp.get("peak") ?? "", month: sp.get("month") ?? "" });
  const hit = listCache.get(cacheKey);
  let items: ProgramItem[];
  let pinnedSlugs: string[];
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    items = hit.items;
    pinnedSlugs = hit.pinnedSlugs;
  } else {
    const [settings, rows] = await Promise.all([
      getSettings(),
      db.program.findMany({
        where,
        orderBy: [orderBy],
      }),
    ]);
    pinnedSlugs = parsePinnedPrograms(settings.pinnedPrograms);
    const rank = new Map(pinnedSlugs.map((s, i) => [s, i]));

    items = rows.map((r) => ({
      ...hydrateProgram(r),
      pinned: rank.has(r.slug),
    }));
    // فیلتر پیش‌رو — روی وضعیت مؤثر (زمان‌محور) اعمال می‌شود، نه مقدار خام دیتابیس
    if (scope === "upcoming") {
      items = items.filter((p) => UPCOMING_STATUSES.includes(p.status));
    }
    // دسته‌بندی وضعیتی (خواستهٔ کاربر — جایگزین فیلتر استان): فقط برنامه‌های
    // «در حال ثبت‌نام» یا فقط «به‌زودی»؛ همان جایی که فیلتر پیش‌رو اعمال می‌شود
    if (sort === "open") {
      items = items.filter((p) => p.status === "در حال ثبت‌نام");
    } else if (sort === "soon") {
      items = items.filter((p) => p.status === "به‌زودی");
    }
    // پین‌شده‌ها اول (به‌ترتیب انتخاب ادمین) — مرتب‌سازی پایدار، ترتیب قبلی بقیه حفظ می‌شود
    if (pinnedSlugs.length > 0) {
      items = [...items].sort(
        (a, b) => (rank.has(a.slug) ? rank.get(a.slug)! : Infinity) - (rank.has(b.slug) ? rank.get(b.slug)! : Infinity)
      );
    }
    listCache.set(cacheKey, { at: Date.now(), items, pinnedSlugs });
  }

  const total = items.length;
  const paged = limitParam ? items.slice(0, Number(limitParam)) : items.slice((page - 1) * pageSize, page * pageSize);

  return NextResponse.json({
    // ارتفاع اسمی قله از پروفایل قلهٔ هم‌نام (نه ترک GPS) — سند بند ۲
    // آواتارهای base64 پیش از ارسال حذف می‌شوند (توضیح بالا) — پس از
    // applyGuideLabels تا آواتارِ جایگزینشده از پروفایل عضو هم پاک شود.
    items: stripInlineGuideAvatars(await applyPeakAltitudes(await applyGuideLabels(paged as never[]))),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    pinnedSlugs,
  });
}
