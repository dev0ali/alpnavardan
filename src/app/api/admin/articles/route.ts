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
  category: "string",
  level: "string",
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
    category: "",
    level: "مبتدی",
    author: "",
    authorRole: "",
    tags: "[]",
    published: true,
  },
  transformOut,
  validate: (data) =>
    !String(data.slug ?? "").trim() || !String(data.title ?? "").trim()
      ? "عنوان و اسلاگ مقاله الزامی است."
      : null,
  duplicateMsg: "اسلاگ تکراری است — برای این مقاله نشانی دیگری انتخاب کنید.",
  // رکورد سئو همراه مقاله — با حذف مقاله پاک می‌شود و با تغییر اسلاگ همراهش می‌ماند
  afterDelete: async (slug) => {
    await db.seoMeta.deleteMany({ where: { contentType: "article", contentId: slug } });
    await clearSlugRedirects("article", slug);
  },
  afterUpdate: async (oldSlug, item) => {
    const slug = String(item.slug ?? "");
    if (slug && slug !== oldSlug) {
      await db.seoMeta.updateMany({ where: { contentType: "article", contentId: oldSlug }, data: { contentId: slug } });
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
