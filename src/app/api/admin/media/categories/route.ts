import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { readGalleryCategoryRegistry, writeGalleryCategoryRegistry } from "@/lib/category-store";

export const dynamic = "force-dynamic";

/**
 * مدیریت دسته‌بندی‌های کتابخانه رسانه — هم‌تراز با رجیستری «mediaCategories»
 * که هر دو فرمت قدیمی (رشته) و جدید ({ name, icon }) را پشتیبانی می‌کند.
 *  GET                    → فهرست دسته‌ها با تعداد تصاویر و آیکون
 *  POST {name}            → ساخت دسته
 *  POST {name, renameTo}  → تغییر نام (تصاویر منتقل می‌شوند)
 *  DELETE ?name=          → حذف؛ تصاویر به «سایر» می‌روند
 */

const DEFAULT_CATEGORY = "سایر";
const MAX_NAME = 40;

/** دسته‌های موجود روی تصاویر. */
async function itemCategories(): Promise<string[]> {
  const rows = await db.galleryImage.findMany({ distinct: ["category"], select: { category: true } });
  return rows.map((r) => r.category).filter((c) => c && c.trim() !== "");
}

const cleanName = (raw: unknown) => String(raw ?? "").trim().slice(0, MAX_NAME);

/* ── GET — categories with item counts (registry ∪ item-derived) ── */

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const [registry, grouped] = await Promise.all([
      readGalleryCategoryRegistry(),
      db.galleryImage.groupBy({ by: ["category"], _count: { _all: true } }),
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
    console.error("[admin-media-categories:GET]", e);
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
    const [registry, derived] = await Promise.all([readGalleryCategoryRegistry(), itemCategories()]);

    if (renameTo !== null) {
      if (renameTo === name) return apiErr("نام تازه با نام فعلی یکسان است.");
      if (name === DEFAULT_CATEGORY) return apiErr("دستهٔ پیش‌فرض «سایر» قابل تغییر نام نیست.");
      if (registry.some((c) => c.name === renameTo) || derived.includes(renameTo))
        return apiErr(`دسته‌ای با نام «${renameTo}» از قبل وجود دارد.`);

      const moved = await db.galleryImage.updateMany({
        where: { category: name },
        data: { category: renameTo },
      });
      await writeGalleryCategoryRegistry(
        registry.some((c) => c.name === name)
          ? registry.map((c) => (c.name === name ? { name: renameTo, icon: c.icon } : c))
          : [...registry, { name: renameTo, icon: "" }]
      );
      await logAudit(
        "مدیر",
        "update",
        "دسته رسانه",
        name,
        `تغییر نام دسته به «${renameTo}» — ${moved.count} تصویر به‌روزرسانی شد`
      );
      return NextResponse.json({ ok: true, moved: moved.count });
    }

    if (registry.some((c) => c.name === name) || derived.includes(name))
      return apiErr(`دسته‌ای با نام «${name}» از قبل وجود دارد.`);
    await writeGalleryCategoryRegistry([...registry, { name, icon: "" }]);
    await logAudit("مدیر", "create", "دسته رسانه", name, "دستهٔ جدید ساخته شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-media-categories:POST]", e);
    return apiErr("خطا در ذخیره‌سازی دسته.", 500);
  }
}

/* ── DELETE ?name= — drop category, reassign items to «سایر» ── */

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const name = cleanName(req.nextUrl.searchParams.get("name"));
  if (!name) return apiErr("نام دسته الزامی است.");
  if (name === DEFAULT_CATEGORY) return apiErr("دستهٔ پیش‌فرض «سایر» قابل حذف نیست.");

  try {
    const moved = await db.galleryImage.updateMany({
      where: { category: name },
      data: { category: DEFAULT_CATEGORY },
    });
    const registry = await readGalleryCategoryRegistry();
    await writeGalleryCategoryRegistry(registry.filter((c) => c.name !== name));
    await logAudit(
      "مدیر",
      "delete",
      "دسته رسانه",
      name,
      `دسته حذف شد — ${moved.count} تصویر به «${DEFAULT_CATEGORY}» منتقل شد`
    );
    return NextResponse.json({ ok: true, moved: moved.count });
  } catch (e) {
    console.error("[admin-media-categories:DELETE]", e);
    return apiErr("خطا در حذف دسته.", 500);
  }
}
