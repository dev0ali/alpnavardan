import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * مدیریت پوشه‌ها/آلبوم‌های کتابخانه رسانه (5-d، سلسله‌مراتب قله‌ها در 6-b).
 * پوشه‌ها از روی GalleryImage.folder استخراج می‌شوند؛ پوشه‌های خالی هم در
 * رجیستری Setting با کلید «mediaFolders» نگه‌داری می‌شوند تا پیش از اختصاص
 * اولین تصویر در فیلترها و انتخابگر رسانه دیده شوند.
 * سلسله‌مراتب قله‌ها (6-b): پوشه‌های با پیشوند «قله‌ها/» به‌عنوان زیرپوشهٔ
 * هر قله (مثل «قله‌ها/دماوند») زیر گروه والد «قله‌ها» گروه‌بندی می‌شوند —
 * ساختار دیتابیس همان رشتهٔ تخت باقی می‌ماند و فقط یک قرارداد نام‌گذاری است.
 *  GET                   → فهرست پوشه‌ها با تعداد آیتم‌ها + tree گروه «قله‌ها»
 *  POST {name,renameTo?} → ساخت پوشه یا تغییر نام پوشه (updateMany)
 *  DELETE ?name=         → حذف پوشه و انتقال آیتم‌ها به «عمومی» (updateMany)
 */

const DEFAULT_FOLDER = "عمومی";
const PEAKS_ROOT = "قله‌ها";
const REGISTRY_KEY = "mediaFolders";
const MAX_NAME = 60;

/* ── Registry helpers (empty-folder persistence over the Setting table) ── */

async function readRegistry(): Promise<string[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: REGISTRY_KEY } });
    if (!row) return [];
    const arr = JSON.parse(row.value);
    return Array.isArray(arr) ? arr.map((n) => String(n).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

async function writeRegistry(names: string[]): Promise<void> {
  const value = JSON.stringify(names);
  await db.setting.upsert({
    where: { key: REGISTRY_KEY },
    create: { key: REGISTRY_KEY, value },
    update: { value },
  });
}

/** Existing folder names derived from actual items (non-empty folders). */
async function itemFolders(): Promise<string[]> {
  const rows = await db.galleryImage.findMany({
    distinct: ["folder"],
    select: { folder: true },
    orderBy: { folder: "asc" },
  });
  return rows.map((r) => r.folder).filter((f) => f && f.trim() !== "");
}

const cleanName = (raw: unknown): string => String(raw ?? "").trim().slice(0, MAX_NAME);

interface FolderNode {
  name: string;
  count: number;
  children: { name: string; count: number }[];
}

/** گروه سلسله‌مراتبی «قله‌ها» از روی پوشه‌های تخت با پیشوند «قله‌ها/» */
function buildPeaksTree(folders: { name: string; count: number }[]): FolderNode[] {
  const parent = folders.find((f) => f.name === PEAKS_ROOT);
  const children = folders
    .filter((f) => f.name.startsWith(`${PEAKS_ROOT}/`))
    .map((f) => ({ name: f.name, count: f.count }));
  if (!parent && children.length === 0) return [];
  const ownCount = parent?.count ?? 0;
  return [
    {
      name: PEAKS_ROOT,
      count: ownCount + children.reduce((s, c) => s + c.count, 0),
      children,
    },
  ];
}

/* ── GET — folders with item counts (registry ∪ item-derived) ── */

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const [grouped, registry] = await Promise.all([
      db.galleryImage.groupBy({ by: ["folder"], _count: { _all: true } }),
      readRegistry(),
    ]);

    const counts = new Map<string, number>();
    for (const g of grouped) {
      const name = g.folder && g.folder.trim() !== "" ? g.folder : DEFAULT_FOLDER;
      counts.set(name, (counts.get(name) ?? 0) + g._count._all);
    }
    for (const n of registry) if (!counts.has(n)) counts.set(n, 0);

    const folders = [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, "fa"));

    // شکل قدیمی { folders } حفظ شده (سازگاری با انتخابگر/بخش‌ها) + درخت «قله‌ها»
    return NextResponse.json({ ok: true, folders, tree: buildPeaksTree(folders) });
  } catch (e) {
    console.error("[admin-media-folders:GET]", e);
    return apiErr("خطا در خواندن فهرست پوشه‌ها.", 500);
  }
}

/* ── POST — { name, renameTo? } create folder / rename folder across items ── */

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  const name = cleanName(body.name);
  const renameToRaw = body.renameTo === undefined ? null : cleanName(body.renameTo);

  if (!name) return apiErr("نام پوشه الزامی است.");
  if (renameToRaw !== null && !renameToRaw) return apiErr("نام تازهٔ پوشه الزامی است.");

  try {
    /* تغییر نام پوشه — همهٔ آیتم‌ها با updateMany جابه‌جا می‌شوند */
    if (renameToRaw !== null) {
      const renameTo = renameToRaw;
      if (renameTo === name) return apiErr("نام تازه با نام فعلی یکسان است.");
      if (name === DEFAULT_FOLDER)
        return apiErr("پوشهٔ پیش‌فرض «عمومی» قابل تغییر نام نیست.");
      if (name === PEAKS_ROOT)
        return apiErr("پوشهٔ والد «قله‌ها» قابل تغییر نام نیست — زیرپوشه‌های «قله‌ها/نام قله» قابل تغییر نام‌اند.");

      const [derived, registry] = await Promise.all([itemFolders(), readRegistry()]);
      if (renameTo === DEFAULT_FOLDER || derived.includes(renameTo) || registry.includes(renameTo))
        return apiErr(`پوشه‌ای با نام «${renameTo}» از قبل وجود دارد.`);

      const moved = await db.galleryImage.updateMany({
        where: { folder: name },
        data: { folder: renameTo },
      });
      // اگر پوشه در رجیستری (خالی) ثبت بود، نامش در رجیستری هم عوض می‌شود
      if (registry.includes(name)) {
        await writeRegistry([...registry.filter((n) => n !== name), renameTo]);
      }
      await logAudit(
        "مدیر",
        "update",
        "پوشه رسانه",
        name,
        `تغییر نام پوشه به «${renameTo}» — ${moved.count} تصویر جابه‌جا شد`
      );
      return NextResponse.json({ ok: true, moved: moved.count });
    }

    /* ساخت پوشه — در رجیستری ثبت می‌شود تا خالی هم در فیلترها دیده شود */
    const [derived, registry] = await Promise.all([itemFolders(), readRegistry()]);
    if (derived.includes(name) || registry.includes(name))
      return apiErr(`پوشه‌ای با نام «${name}» از قبل وجود دارد.`);

    // سلسله‌مراتب قله‌ها: با ساخت «قله‌ها/NAME»، والد «قله‌ها» هم تضمین می‌شود
    const withParents =
      name.startsWith(`${PEAKS_ROOT}/`) && !registry.includes(PEAKS_ROOT)
        ? [...registry, PEAKS_ROOT, name]
        : [...registry, name];
    await writeRegistry(withParents);
    await logAudit("مدیر", "create", "پوشه رسانه", name, "پوشهٔ جدید ساخته شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-media-folders:POST]", e);
    return apiErr("خطا در ذخیره‌سازی پوشه.", 500);
  }
}

/* ── DELETE ?name= — drop folder, reassign its items to «عمومی» ── */

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const name = cleanName(req.nextUrl.searchParams.get("name"));
  if (!name) return apiErr("نام پوشه الزامی است.");
  if (name === DEFAULT_FOLDER) return apiErr("پوشهٔ پیش‌فرض «عمومی» قابل حذف نیست.");
  if (name === PEAKS_ROOT)
    return apiErr("پوشهٔ والد «قله‌ها» قابل حذف نیست — فقط زیرپوشه‌های «قله‌ها/نام قله» قابل حذف‌اند.");

  try {
    const moved = await db.galleryImage.updateMany({
      where: { folder: name },
      data: { folder: DEFAULT_FOLDER },
    });
    const registry = await readRegistry();
    if (registry.includes(name)) await writeRegistry(registry.filter((n) => n !== name));
    await logAudit(
      "مدیر",
      "delete",
      "پوشه رسانه",
      name,
      `پوشه حذف شد — ${moved.count} تصویر به «${DEFAULT_FOLDER}» منتقل شد`
    );
    return NextResponse.json({ ok: true, moved: moved.count });
  } catch (e) {
    console.error("[admin-media-folders:DELETE]", e);
    return apiErr("خطا در حذف پوشه.", 500);
  }
}
