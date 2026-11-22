import { NextRequest } from "next/server";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { recordSlugChange, clearSlugRedirects, takeSlugAddress } from "@/lib/slug-redirect";

export const dynamic = "force-dynamic";

const SPEC: FieldSpec = {
  slug: "string",
  title: "string",
  excerpt: "string",
  content: "string",
  cover: "string",
  imageFocus: "string",
  author: "string",
  authorRole: "string",
  readTime: "int",
  publishedLabel: "string",
  publishedISO: "string",
  tags: "json",
  kind: "string",
  published: "bool",
};

const transformOut = (row: Record<string, unknown>) => ({
  ...row,
  id: row.slug, // Article PK is the slug — expose as id for the generic admin UI
  tags: parseJson(row.tags, [] as unknown[]),
});

/**
 * شمارش بازخورد مقاله («آیا این مقاله برای شما مفید بود؟») — برای ستون «بازخورد»
 * جدول مقالات پنل. رأی هر بازدیدکننده یک‌بار شمرده می‌شود (کلید یکتای
 * مقاله+بازدیدکننده در جدول ArticleFeedback).
 */
async function withFeedbackCounts(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return rows;
  const grouped = await db.articleFeedback.groupBy({
    by: ["articleSlug", "value"],
    _count: { _all: true },
  });
  const up = new Map<string, number>();
  const down = new Map<string, number>();
  for (const g of grouped) {
    const slug = String(g.articleSlug);
    if (g.value > 0) up.set(slug, (up.get(slug) ?? 0) + g._count._all);
    else down.set(slug, (down.get(slug) ?? 0) + g._count._all);
  }
  return rows.map((row) => {
    const slug = String(row.slug ?? "");
    return {
      ...row,
      feedbackUp: up.get(slug) ?? 0,
      feedbackDown: down.get(slug) ?? 0,
    };
  });
}

const handlers = crudHandlers({
  model: "article",
  auditLabel: "محتوا",
  spec: SPEC,
  orderBy: { publishedISO: "desc" },
  // slug is the @id — PUT/DELETE address rows by slug
  idWhere: (slug) => ({ slug }),
  createDefaults: {
    views: 0,
    readTime: 5,
    kind: "مقاله",
    publishedISO: "",
    publishedLabel: "",
    excerpt: "",
    content: "",
    cover: "",
    imageFocus: "",
    author: "",
    authorRole: "",
    tags: "[]",
    published: true,
  },
  transformOut,
  enrich: withFeedbackCounts,
  validate: (data) =>
    !String(data.slug ?? "").trim() || !String(data.title ?? "").trim()
      ? "عنوان و اسلاگ مقاله الزامی است."
      : null,
  duplicateMsg: "اسلاگ تکراری است — برای این مقاله نشانی دیگری انتخاب کنید.",
  // رکورد سئو همراه مقاله — با حذف مقاله پاک می‌شود و با تغییر اسلاگ همراهش می‌ماند
  afterDelete: async (slug) => {
    await db.seoMeta.deleteMany({ where: { contentType: "article", contentId: slug } });
    await clearSlugRedirects("article", slug);
    // بازخوردهای مقاله هم با خودِ مقاله پاک می‌شوند
    await db.articleFeedback.deleteMany({ where: { articleSlug: slug } });
  },
  afterUpdate: async (oldSlug, item) => {
    const slug = String(item.slug ?? "");
    if (slug && slug !== oldSlug) {
      // همهٔ داده‌های وابسته به اسلاگ همراه مقاله جابه‌جا می‌شوند — هر مرحله
      // مستقل است تا خطای یکی بقیه را متوقف نکند (best-effort)
      await Promise.allSettled([
        // رکورد سئو همراه مقاله
        db.seoMeta.updateMany({ where: { contentType: "article", contentId: oldSlug }, data: { contentId: slug } }),
        // دیدگاه‌های مقاله
        db.comment.updateMany({ where: { articleSlug: oldSlug }, data: { articleSlug: slug } }),
        // امتیازهای ثبت‌شدهٔ مقاله
        db.rating.updateMany({ where: { kind: "article", slug: oldSlug }, data: { slug } }),
        // بازخورد خوانندگان روی مقاله
        db.articleFeedback.updateMany({ where: { articleSlug: oldSlug }, data: { articleSlug: slug } }),
        // مقالهٔ پین‌شدهٔ بالای صفحهٔ مقالات — نشانی‌اش در تنظیمات ذخیره می‌شود
        db.setting.updateMany({ where: { key: "articleHeader", value: oldSlug }, data: { value: slug } }),
      ]);
      // ریدایرکت دائمی نشانی قدیمی → جدید (بدون زنجیره) — نشانی قدیمی هرگز ۴۰۴ نمی‌شود
      await recordSlugChange("article", oldSlug, slug);
    }
  },
  // محتوای جدید نشانی را تصاحب می‌کند — ریدایرکت مانده از قبلِ همین نشانی برداشته می‌شود
  afterCreate: async (item) => {
    await takeSlugAddress("article", String(item.slug ?? ""));
  },
});

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.GET();
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.POST(req);
}

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.PUT(req);
}

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  return handlers.DELETE(req);
}
