import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { readSharedRegistry, writeSharedRegistry } from "@/lib/category-store";
import type { ManagedCategory } from "@/lib/category-registry";

export const dynamic = "force-dynamic";

/**
 * مدیریت دسته‌بندی‌های برنامه‌ها/گزارش‌ها — عیناً الگوی دسته‌های مقاله:
 * رجیستری Setting + انتقال رکوردها هنگام تغییر نام/حذف.
 *  GET                    → فهرست دسته‌ها با شمارنده و آیکون
 *  POST {name, icon}      → ساخت دسته
 *  POST {name, renameTo, icon} → تغییر نام (+ آیکون تازه) — رکوردها منتقل می‌شوند
 *  PUT  {name, icon}      → فقط تغییر آیکون
 *  DELETE ?name=          → حذف؛ رکوردها به پیش‌فرض منتقل می‌شوند
 */

const KINDS = { programs: true, reports: true } as const;
const PROGRAM_DEFAULT_CATEGORY = "کوهنوردی";
const REPORT_DEFAULT_CATEGORY = "کوهنوردی";
const MAX_NAME = 40;
const MAX_ICON = 40;

function config(kind: string) {
  const isProgram = kind === "programs";
  return {
    isProgram,
    itemField: (isProgram ? "category" : "type") as "category" | "type",
    defaultCategory: isProgram ? PROGRAM_DEFAULT_CATEGORY : REPORT_DEFAULT_CATEGORY,
    tableName: isProgram ? "program" : "report",
    auditLabel: isProgram ? "دسته برنامه" : "دسته گزارش",
  };
}

async function readRegistry(): Promise<ManagedCategory[]> {
  return readSharedRegistry();
}

async function writeRegistry(cats: ManagedCategory[]): Promise<void> {
  return writeSharedRegistry(cats);
}

/** دسته‌های واقعی روی رکوردها. */
async function itemCategories(kind: ReturnType<typeof config>): Promise<string[]> {
  const rows = kind.isProgram
    ? await db.program.findMany({ distinct: ["category"], select: { category: true } })
    : await db.report.findMany({ distinct: ["type"], select: { type: true } });
  return rows
    .map((r) => String(kind.isProgram ? r.category : r.type ?? ""))
    .filter((c) => c && c.trim() !== "");
}

const cleanName = (raw: unknown) => String(raw ?? "").trim().slice(0, MAX_NAME);
const cleanIcon = (raw: unknown) => String(raw ?? "").trim().slice(0, MAX_ICON);

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const denied = await guard(req);
  if (denied) return denied;
  const { kind } = await params;
  if (!(kind in KINDS)) return apiErr("نوع دسته‌بندی نامعتبر است.", 404);
  const cfg = config(kind);

  try {
    const [registry, derived] = await Promise.all([readRegistry(), itemCategories(cfg)]);
    const names = [...new Set([...registry.map((c) => c.name), ...derived])];
    const iconOf = new Map(registry.map((c) => [c.name, c.icon]));
    const counts = new Map<string, number>();
    if (cfg.isProgram) {
      const grouped = await db.program.groupBy({ by: ["category"], _count: { _all: true } });
      for (const g of grouped) {
        if (g.category && g.category.trim() !== "") counts.set(g.category, g._count._all);
      }
    } else {
      const grouped = await db.report.groupBy({ by: ["type"], _count: { _all: true } });
      for (const g of grouped) {
        if (g.type && g.type.trim() !== "") counts.set(g.type, g._count._all);
      }
    }
    // رکوردهای بدون دسته → به دستهٔ پیش‌فرض حساب می‌شوند
    const orphan = counts.get("") ?? 0;
    const categories = names
      .sort((a, b) => a.localeCompare(b, "fa"))
      .map((name) => ({
        name,
        icon: iconOf.get(name) ?? "",
        count: (counts.get(name) ?? 0) + (name === cfg.defaultCategory ? orphan : 0),
      }));
    return NextResponse.json({ ok: true, categories });
  } catch (e) {
    console.error("[admin-categories:GET]", e);
    return apiErr("خطا در خواندن دسته‌بندی‌ها.", 500);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const denied = await guard(req);
  if (denied) return denied;
  const { kind } = await params;
  if (!(kind in KINDS)) return apiErr("نوع دسته‌بندی نامعتبر است.", 404);
  const cfg = config(kind);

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
    const [registry, derived] = await Promise.all([readRegistry(), itemCategories(cfg)]);

    if (renameTo !== null) {
      if (renameTo === name) return apiErr("نام تازه با نام فعلی یکسان است.");
      if (name === PROGRAM_DEFAULT_CATEGORY || name === REPORT_DEFAULT_CATEGORY)
        return apiErr(`دستهٔ پیش‌فرض «${name}» قابل تغییر نام نیست.`);
      if (registry.some((c) => c.name === renameTo) || derived.includes(renameTo))
        return apiErr(`دسته‌ای با نام «${renameTo}» از قبل وجود دارد.`);

      // رجیستری مشترک است — تغییر نام روی هر دو جدول (برنامه‌ها و گزارش‌ها) اعمال می‌شود
      const [movedPrograms, movedReports] = await Promise.all([
        db.program.updateMany({ where: { category: name }, data: { category: renameTo } }),
        db.report.updateMany({ where: { type: name }, data: { type: renameTo } }),
      ]);
      const moved = movedPrograms.count + movedReports.count;
      await writeRegistry(
        registry.map((c) => (c.name === name ? { name: renameTo, icon: icon || c.icon } : c))
      );
      await logAudit(
        "مدیر",
        "update",
        cfg.auditLabel,
        name,
        `تغییر نام دسته به «${renameTo}» — ${moved} رکورد به‌روزرسانی شد`
      );
      return NextResponse.json({ ok: true, moved });
    }

    if (registry.some((c) => c.name === name) || derived.includes(name))
      return apiErr(`دسته‌ای با نام «${name}» از قبل وجود دارد.`);
    await writeRegistry([...registry, { name, icon }]);
    await logAudit("مدیر", "create", cfg.auditLabel, name, "دستهٔ جدید ساخته شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-categories:POST]", e);
    return apiErr("خطا در ذخیره‌سازی دسته.", 500);
  }
}

/** PUT — فقط تغییر آیکون (یا شناسهٔ معتبر بودن آیکون) دستهٔ موجود. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const denied = await guard(req);
  if (denied) return denied;
  const { kind } = await params;
  if (!(kind in KINDS)) return apiErr("نوع دسته‌بندی نامعتبر است.", 404);
  const cfg = config(kind);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");
  const name = cleanName(body.name);
  const icon = cleanIcon(body.icon);
  if (!name) return apiErr("نام دسته الزامی است.");

  try {
    const [registry, derived] = await Promise.all([readRegistry(), itemCategories(cfg)]);
    const exists = registry.some((c) => c.name === name) || derived.includes(name);
    if (!exists) return apiErr("دسته یافت نشد.", 404);
    const next = registry.some((c) => c.name === name)
      ? registry.map((c) => (c.name === name ? { ...c, icon } : c))
      : [...registry, { name, icon }];
    await writeRegistry(next);
    await logAudit("مدیر", "update", cfg.auditLabel, name, icon ? `آیکون دسته به «${icon}» تغییر یافت` : "آیکون دسته حذف شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-categories:PUT]", e);
    return apiErr("خطا در ذخیره‌سازی آیکون دسته.", 500);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const denied = await guard(req);
  if (denied) return denied;
  const { kind } = await params;
  if (!(kind in KINDS)) return apiErr("نوع دسته‌بندی نامعتبر است.", 404);
  const cfg = config(kind);

  const name = cleanName(req.nextUrl.searchParams.get("name"));
  if (!name) return apiErr("نام دسته الزامی است.");
  if (name === PROGRAM_DEFAULT_CATEGORY || name === REPORT_DEFAULT_CATEGORY)
    return apiErr(`دستهٔ پیش‌فرض «${name}» قابل حذف نیست.`);

  try {
    // رجیستری مشترک است — رکوردهای هر دو جدول به پیش‌فرض همان نوع منتقل می‌شوند
    const [movedPrograms, movedReports] = await Promise.all([
      db.program.updateMany({ where: { category: name }, data: { category: PROGRAM_DEFAULT_CATEGORY } }),
      db.report.updateMany({ where: { type: name }, data: { type: REPORT_DEFAULT_CATEGORY } }),
    ]);
    const moved = movedPrograms.count + movedReports.count;
    const registry = await readRegistry();
    await writeRegistry(registry.filter((c) => c.name !== name));
    await logAudit(
      "مدیر",
      "delete",
      cfg.auditLabel,
      name,
      `دسته حذف شد — ${moved} رکورد به دستهٔ پیش‌فرض منتقل شد`
    );
    return NextResponse.json({ ok: true, moved });
  } catch (e) {
    console.error("[admin-categories:DELETE]", e);
    return apiErr("خطا در حذف دسته.", 500);
  }
}
