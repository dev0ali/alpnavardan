import { NextRequest } from "next/server";
import { crudHandlers, guard, parseJson, type FieldSpec } from "@/lib/admin-helpers";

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
