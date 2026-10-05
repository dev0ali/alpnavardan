import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * مدیریت دسته‌بندی‌های مقالات و صفحات — همان الگوی دسته‌های رسانه:
 * رجیستری Setting («articleCategories») + دسته‌های واقعی روی محتواها.
 * اولین فراخوانی رجیستری را با دسته‌های موجود روی مقالات seed می‌کند.
 *  GET                    → فهرست دسته‌ها با تعداد محتوا
 *  POST {name}            → ساخت دسته
 *  POST {name, renameTo}  → تغییر نام (محتواها همانتقال می‌شوند)
 *  DELETE ?name=          → حذف؛ محتواها به «عمومی» می‌روند
 */

const DEFAULT_CATEGORY = "عمومی";
const REGISTRY_KEY = "articleCategories";
const DEFAULTS = ["عمومی"];
const MAX_NAME = 40;

async function readRegistry(): Promise<string[] | null> {
  try {
    const row = await db.setting.findUnique({ where: { key: REGISTRY_KEY } });
    if (!row) return null;
    const arr = JSON.parse(row.value);
    return Array.isArray(arr) ? arr.map((n) => String(n).trim()).filter(Boolean) : [];
  } catch {
    return null;
  }
}

async function writeRegistry(names: string[]): Promise<void> {
  const value = JSON.stringify([...new Set(names)]);
  await db.setting.upsert({
    where: { key: REGISTRY_KEY },
    create: { key: REGISTRY_KEY, value },
    update: { value },
  });
}

/** دسته‌های موجود روی مقالات/صفحات. */
async function itemCategories(): Promise<string[]> {
  const rows = await db.article.findMany({ distinct: ["category"], select: { category: true } });
  return rows.map((r) => r.category).filter((c) => c && c.trim() !== "");
}

/** رجیستری را در صورت نبود seed می‌کند (defaults ∪ دسته‌های واقعی محتواها). */
async function ensureRegistry(): Promise<string[]> {
  const existing = await readRegistry();
  if (existing !== null) return existing;
  const seeded = [...new Set([...DEFAULTS, ...(await itemCategories())])];
  await writeRegistry(seeded);
  return seeded;
}

const cleanName = (raw: unknown) => String(raw ?? "").trim().slice(0, MAX_NAME);

/* ── GET — categories with item counts (registry ∪ item-derived) ── */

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
    const names = [...new Set([...registry, ...counts.keys()])];
    const categories = names
      .sort((a, b) => a.localeCompare(b, "fa"))
      .map((name) => ({ name, count: counts.get(name) ?? 0 }));
    return NextResponse.json({ ok: true, categories });
  } catch (e) {
    console.error("[admin-article-categories:GET]", e);
    return apiErr("خطا در خواندن دسته‌بندی‌ها.", 500);
  }
}

/* ── POST — { name } create · { name, renameTo } rename ── */

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  const name = cleanName(body.name);
  const renameTo = body.renameTo === undefined ? null : cleanName(body.renameTo);

  if (!name) return apiErr("نام دسته الزامی است.");
  if (renameTo !== null && !renameTo) return apiErr("نام تازهٔ دسته الزامی است.");
  if (name.includes("/") || (renameTo !== null && renameTo.includes("/")))
    return apiErr("نام دسته نباید شامل «/» باشد.");

  try {
    const [registry, derived] = await Promise.all([ensureRegistry(), itemCategories()]);

    if (renameTo !== null) {
      if (renameTo === name) return apiErr("نام تازه با نام فعلی یکسان است.");
      if (name === DEFAULT_CATEGORY) return apiErr("دستهٔ پیش‌فرض «عمومی» قابل تغییر نام نیست.");
      if (registry.includes(renameTo) || derived.includes(renameTo))
        return apiErr(`دسته‌ای با نام «${renameTo}» از قبل وجود دارد.`);

      const moved = await db.article.updateMany({
        where: { category: name },
        data: { category: renameTo },
      });
      await writeRegistry([...registry.filter((n) => n !== name), renameTo]);
      await logAudit(
        "مدیر",
        "update",
        "دسته محتوا",
        name,
        `تغییر نام دسته به «${renameTo}» — ${moved.count} محتوا به‌روزرسانی شد`
      );
      return NextResponse.json({ ok: true, moved: moved.count });
    }

    if (registry.includes(name) || derived.includes(name))
      return apiErr(`دسته‌ای با نام «${name}» از قبل وجود دارد.`);
    await writeRegistry([...registry, name]);
    await logAudit("مدیر", "create", "دسته محتوا", name, "دستهٔ جدید ساخته شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-article-categories:POST]", e);
    return apiErr("خطا در ذخیره‌سازی دسته.", 500);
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
    await writeRegistry(registry.filter((n) => n !== name));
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
