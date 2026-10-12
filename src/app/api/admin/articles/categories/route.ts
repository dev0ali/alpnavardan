import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import {
  readArticleRegistry,
  writeArticleRegistry,
  ARTICLE_CATEGORY_DEFAULTS,
} from "@/lib/article-category-store";
import type { ManagedCategory } from "@/lib/category-registry";

export const dynamic = "force-dynamic";

/**
 * مدیریت دسته‌بندی‌های مقالات و صفحات — همان الگوی دسته‌های برنامه/گزارش:
 * رجیستری Setting («articleCategories») + دسته‌های واقعی روی محتواها، با آیکون lucide.
 * اولین فراخوانی رجیستری را با دسته‌های موجود روی مقالات seed می‌کند.
 *  GET                        → فهرست دسته‌ها با تعداد محتوا و آیکون
 *  POST {name, icon}          → ساخت دسته
 *  POST {name, renameTo, icon}→ تغییر نام (+ آیکون تازه) — محتواها منتقل می‌شوند
 *  PUT  {name, icon}          → فقط تغییر آیکون
 *  DELETE ?name=              → حذف؛ محتواها به «عمومی» می‌روند
 */

const DEFAULT_CATEGORY = "عمومی";
const MAX_NAME = 40;
const MAX_ICON = 40;

/** رجیستری را در صورت نبود seed می‌کند (defaults ∪ دسته‌های واقعی محتواها). */
async function ensureRegistry(): Promise<ManagedCategory[]> {
  const existing = await readArticleRegistry();
  if (existing.length > 0) return existing;
  const rows = await db.article.findMany({ distinct: ["category"], select: { category: true } });
  const derived = rows.map((r) => r.category).filter((c) => c && c.trim() !== "");
  const merged = new Map<string, ManagedCategory>();
  for (const c of [...ARTICLE_CATEGORY_DEFAULTS, ...derived.map((name) => ({ name, icon: "" }))]) {
    if (!merged.has(c.name)) merged.set(c.name, c);
  }
  const seeded = [...merged.values()];
  await writeArticleRegistry(seeded);
  return seeded;
}

/** دسته‌های موجود روی مقالات/صفحات. */
async function itemCategories(): Promise<string[]> {
  const rows = await db.article.findMany({ distinct: ["category"], select: { category: true } });
  return rows.map((r) => r.category).filter((c) => c && c.trim() !== "");
}

const cleanName = (raw: unknown) => String(raw ?? "").trim().slice(0, MAX_NAME);
const cleanIcon = (raw: unknown) => String(raw ?? "").trim().slice(0, MAX_ICON);

/* ── GET — categories with item counts + icons (registry ∪ item-derived) ── */

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const [registry, grouped] = await Promise.all([
      ensureRegistry(),
      db.article.groupBy({ by: ["category"], _count: { _all: true } }),
    ]);
    const counts = new Map<string, number>();
    for (const g of grouped) {
      const name = g.category && g.category.trim() !== "" ? g.category : DEFAULT_CATEGORY;
      counts.set(name, (counts.get(name) ?? 0) + g._count._all);
    }
    const iconOf = new Map(registry.map((c) => [c.name, c.icon]));
    const names = [...new Set([...registry.map((c) => c.name), ...counts.keys()])];
    const categories = names
      .sort((a, b) => a.localeCompare(b, "fa"))
      .map((name) => ({ name, icon: iconOf.get(name) ?? "", count: counts.get(name) ?? 0 }));
    return NextResponse.json({ ok: true, categories });
  } catch (e) {
    console.error("[admin-article-categories:GET]", e);
    return apiErr("خطا در خواندن دسته‌بندی‌ها.", 500);
  }
}

/* ── POST — { name, icon } create · { name, renameTo, icon } rename ── */

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  const name = cleanName(body.name);
  const renameTo = body.renameTo === undefined ? null : cleanName(body.renameTo);
  const icon = cleanIcon(body.icon);

  if (!name) return apiErr("نام دسته الزامی است.");
  if (renameTo !== null && !renameTo) return apiErr("نام تازهٔ دسته الزامی است.");
  if (name.includes("/") || (renameTo !== null && renameTo.includes("/")))
    return apiErr("نام دسته نباید شامل «/» باشد.");

  try {
    const [registry, derived] = await Promise.all([ensureRegistry(), itemCategories()]);

    if (renameTo !== null) {
      if (renameTo === name) return apiErr("نام تازه با نام فعلی یکسان است.");
      if (name === DEFAULT_CATEGORY) return apiErr("دستهٔ پیش‌فرض «عمومی» قابل تغییر نام نیست.");
      if (registry.some((c) => c.name === renameTo) || derived.includes(renameTo))
        return apiErr(`دسته‌ای با نام «${renameTo}» از قبل وجود دارد.`);

      const moved = await db.article.updateMany({
        where: { category: name },
        data: { category: renameTo },
      });
      await writeArticleRegistry(
        registry.map((c) => (c.name === name ? { name: renameTo, icon: icon || c.icon } : c))
      );
      await logAudit(
        "مدیر",
        "update",
        "دسته محتوا",
        name,
        `تغییر نام دسته به «${renameTo}» — ${moved.count} محتوا به‌روزرسانی شد`
      );
      return NextResponse.json({ ok: true, moved: moved.count });
    }

    if (registry.some((c) => c.name === name) || derived.includes(name))
      return apiErr(`دسته‌ای با نام «${name}» از قبل وجود دارد.`);
    await writeArticleRegistry([...registry, { name, icon }]);
    await logAudit("مدیر", "create", "دسته محتوا", name, "دستهٔ جدید ساخته شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-article-categories:POST]", e);
    return apiErr("خطا در ذخیره‌سازی دسته.", 500);
  }
}

/* ── PUT — { name, icon } فقط تغییر آیکون دستهٔ موجود ── */

export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");
  const name = cleanName(body.name);
  const icon = cleanIcon(body.icon);
  if (!name) return apiErr("نام دسته الزامی است.");

  try {
    const [registry, derived] = await Promise.all([ensureRegistry(), itemCategories()]);
    const exists = registry.some((c) => c.name === name) || derived.includes(name);
    if (!exists) return apiErr("دسته یافت نشد.", 404);
    const next = registry.some((c) => c.name === name)
      ? registry.map((c) => (c.name === name ? { ...c, icon } : c))
      : [...registry, { name, icon }];
    await writeArticleRegistry(next);
    await logAudit("مدیر", "update", "دسته محتوا", name, icon ? `آیکون دسته به «${icon}» تغییر یافت` : "آیکون دسته حذف شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-article-categories:PUT]", e);
    return apiErr("خطا در ذخیره‌سازی آیکون دسته.", 500);
  }
}

/* ── DELETE ?name= — drop category, reassign items to «عمومی» ── */

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const name = cleanName(req.nextUrl.searchParams.get("name"));
  if (!name) return apiErr("نام دسته الزامی است.");
  if (name === DEFAULT_CATEGORY) return apiErr("دستهٔ پیش‌فرض «عمومی» قابل حذف نیست.");

  try {
    const moved = await db.article.updateMany({
      where: { category: name },
      data: { category: DEFAULT_CATEGORY },
    });
    const registry = await ensureRegistry();
    await writeArticleRegistry(registry.filter((c) => c.name !== name));
    await logAudit(
      "مدیر",
      "delete",
      "دسته محتوا",
      name,
      `دسته حذف شد — ${moved.count} محتوا به «${DEFAULT_CATEGORY}» منتقل شد`
    );
    return NextResponse.json({ ok: true, moved: moved.count });
  } catch (e) {
    console.error("[admin-article-categories:DELETE]", e);
    return apiErr("خطا در حذف دسته.", 500);
  }
}
