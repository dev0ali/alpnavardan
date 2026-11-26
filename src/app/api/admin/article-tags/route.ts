import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { ARTICLE_TAGS_KEY } from "@/lib/category-registry";

export const dynamic = "force-dynamic";

const MAX_TAG = 40;

async function readSavedTags(): Promise<string[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: ARTICLE_TAGS_KEY } });
    if (!row) return [];
    const arr = JSON.parse(row.value);
    return Array.isArray(arr) ? arr.map((t) => String(t).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

async function writeSavedTags(tags: string[]): Promise<void> {
  const clean = [...new Set(tags.map((t) => t.trim()).filter(Boolean))];
  await db.setting.upsert({
    where: { key: ARTICLE_TAGS_KEY },
    create: { key: ARTICLE_TAGS_KEY, value: JSON.stringify(clean) },
    update: { value: JSON.stringify(clean) },
  });
}

async function collectArticleTagCounts(): Promise<Map<string, number>> {
  const rows = await db.article.findMany({ select: { tags: true } });
  const counts = new Map<string, number>();
  for (const row of rows) {
    try {
      const list = JSON.parse(String(row.tags || "[]"));
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        const tag = String(raw ?? "").trim();
        if (!tag) continue;
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    } catch {
      /* ignore invalid JSON */
    }
  }
  return counts;
}

/** GET /api/admin/article-tags — فهرست همهٔ برچسب‌های موجود (استفاده‌شده در مقالات + ذخیره‌شده) */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  try {
    const [saved, counts] = await Promise.all([readSavedTags(), collectArticleTagCounts()]);
    const allNames = [...new Set([...saved, ...counts.keys()])].sort((a, b) => a.localeCompare(b, "fa"));
    const tags = allNames.map((name) => ({ name, count: counts.get(name) ?? 0 }));
    return NextResponse.json({ ok: true, tags });
  } catch (e) {
    console.error("[admin-article-tags:GET]", e);
    return apiErr("خطا در خواندن برچسب‌ها.", 500);
  }
}

/** POST /api/admin/article-tags — ساخت برچسب تازه در کتابخانهٔ برچسب مقالات */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const name = String(body?.name ?? "").trim().replace(/,/g, "").slice(0, MAX_TAG);
  if (!name) return apiErr("نام برچسب الزامی است.");
  try {
    const [saved, counts] = await Promise.all([readSavedTags(), collectArticleTagCounts()]);
    if (!saved.includes(name) && !counts.has(name)) {
      await writeSavedTags([...saved, name]);
      await logAudit("مدیر", "create", "برچسب مقاله", name, "برچسب جدید ساخته شد");
    }
    return NextResponse.json({ ok: true, name });
  } catch (e) {
    console.error("[admin-article-tags:POST]", e);
    return apiErr("خطا در ذخیرهٔ برچسب.", 500);
  }
}

/** DELETE /api/admin/article-tags?name=... — حذف برچسب از رجیستری (و در صورت درخواست، از مقالات) */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const name = String(req.nextUrl.searchParams.get("name") ?? "").trim();
  if (!name) return apiErr("نام برچسب الزامی است.");
  try {
    const saved = await readSavedTags();
    await writeSavedTags(saved.filter((t) => t !== name));
    const articles = await db.article.findMany({ select: { slug: true, tags: true } });
    for (const art of articles) {
      try {
        const list = JSON.parse(String(art.tags || "[]"));
        if (!Array.isArray(list)) continue;
        const filtered = list.map((t) => String(t).trim()).filter((t) => t && t !== name);
        if (filtered.length !== list.length) {
          await db.article.update({ where: { slug: art.slug }, data: { tags: JSON.stringify(filtered) } });
        }
      } catch {
        /* ignore */
      }
    }
    await logAudit("مدیر", "delete", "برچسب مقاله", name, "برچسب حذف شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-article-tags:DELETE]", e);
    return apiErr("خطا در حذف برچسب.", 500);
  }
}
