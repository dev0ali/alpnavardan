import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readSharedRegistry } from "@/lib/category-store";
import {
  SHARED_CATEGORY_DEFAULTS,
  type ManagedCategory,
} from "@/lib/category-registry";

export const dynamic = "force-dynamic";

/**
 * GET /api/categories/[kind] — فهرست عمومی دسته‌بندی‌های «programs» یا «reports».
 * پاسخ: ذخیره‌شده‌های رجیستری پنل ∪ دسته‌های واقعی روی رکوردها، با شمارندهٔ رکورد
 * و نام آیکون lucide (خالی = بدون آیکون). مورد «همه» توسط UI اضافه می‌شود.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const isProgram = kind === "programs";
  const isReport = kind === "reports";
  if (!isProgram && !isReport) {
    return NextResponse.json({ error: "نوع دسته‌بندی نامعتبر است" }, { status: 404 });
  }

  /* رجیستری یکپارچه — برنامه‌ها و گزارش‌ها دقیقاً یک فهرست مشترک دارند */
  const defaults = SHARED_CATEGORY_DEFAULTS;

  let registry: ManagedCategory[];
  try {
    registry = await readSharedRegistry();
  } catch {
    registry = [];
  }

  const counted = new Map<string, number>();
  try {
    if (isProgram) {
      const grouped = await db.program.groupBy({ by: ["category"], _count: { _all: true } });
      for (const g of grouped) {
        if (g.category && g.category.trim() !== "") counted.set(g.category, g._count._all);
      }
    } else {
      const grouped = await db.report.groupBy({ by: ["type"], _count: { _all: true } });
      for (const g of grouped) {
        if (g.type && g.type.trim() !== "") counted.set(g.type, g._count._all);
      }
    }
  } catch {
    /* counts are cosmetic */
  }

  // رجیستری اول، بعد دسته‌های واقعی خارج از رجیستری (بدون آیکون) — مرتب فارسی
  const merged = new Map<string, ManagedCategory>();
  for (const cat of [...registry, ...defaults]) {
    if (!merged.has(cat.name)) merged.set(cat.name, cat);
  }
  for (const name of counted.keys()) {
    if (!merged.has(name)) merged.set(name, { name, icon: "" });
  }

  const categories = [...merged.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "fa"))
    .map((cat) => ({ ...cat, count: counted.get(cat.name) ?? 0 }));

  return NextResponse.json({ categories });
}
