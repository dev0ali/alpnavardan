import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guard, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * مدیریت پوشه‌های کتابخانه رسانه — سلسله‌مراتب عمومی با مسیرهای «/».
 * پوشه‌ها رشته‌های تخت روی GalleryImage.folder هستند؛ «قله‌ها/دماوند/شمالی»
 * یعنی زیرپوشهٔ تودرتو. پوشه‌های خالی در رجیستری Setting («mediaFolders»)
 * زنده نگه داشته می‌شوند تا پیش از اختصاص اولین تصویر دیده شوند.
 *  GET                      → فهرست پوشه‌ها با تعداد و بندانگشتی‌ها
 *  POST {name}              → ساخت پوشه (والدها خودکار ثبت می‌شوند)
 *  POST {name, renameTo}    → تغییر نام پوشه + تمام زیرشاخه‌ها و تصاویر
 *  DELETE ?name=            → حذف پوشه و زیرشاخه‌ها؛ تصاویر به «عمومی»
 * تنها «عمومی» محافظت‌شده است؛ هر پوشهٔ دیگری (از جمله والدِ دارای فرزند)
 * قابل تغییر نام و حذف است.
 */

const DEFAULT_FOLDER = "عمومی";
const REGISTRY_KEY = "mediaFolders";
const MAX_LEN = 120;
const MAX_SEGMENT = 60;

/* ── Registry helpers (empty-folder persistence over the Setting table) ── */

async function readRegistry(): Promise<string[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: REGISTRY_KEY } });
    if (!row) return [];
    const arr = JSON.parse(row.value);
    if (!Array.isArray(arr)) return [];
    // نسخه‌های قدیمی رجیستری را به‌صورت آبجکت ({name,count,thumbs}) می‌نوشتند —
    // هر دو شکل (رشته و آبجکت) خوانده می‌شود و مقدار خراب به «[object Object]» تبدیل نمی‌شود.
    return arr
      .map((n) => {
        if (typeof n === "string") return n.trim();
        if (n && typeof n === "object" && typeof (n as { name?: unknown }).name === "string")
          return String((n as { name?: unknown }).name).trim();
        return "";
      })
      .filter(Boolean);
  } catch {
    return [];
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

/** Counts + thumbnails per folder derived from actual items. */
async function itemStats(): Promise<Map<string, { count: number; thumbs: string[] }>> {
  const rows = await db.galleryImage.findMany({
    select: { folder: true, url: true, id: true },
    orderBy: { id: "desc" },
  });
  const map = new Map<string, { count: number; thumbs: string[] }>();
  for (const r of rows) {
    const name = r.folder && r.folder.trim() !== "" ? r.folder : DEFAULT_FOLDER;
    const cur = map.get(name) ?? { count: 0, thumbs: [] };
    cur.count += 1;
    if (cur.thumbs.length < 4) cur.thumbs.push(r.url);
    map.set(name, cur);
  }
  return map;
}

/** All folder names that exist in items (non-empty folders). */
async function itemFolders(): Promise<string[]> {
  const rows = await db.galleryImage.findMany({ distinct: ["folder"], select: { folder: true } });
  return rows.map((r) => r.folder).filter((f) => f && f.trim() !== "");
}

/** Normalize a folder path: trim, drop empty segments, cap lengths. */
function cleanPath(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/[\\/]+/g, "/")
    .split("/")
    .map((s) => s.trim().slice(0, MAX_SEGMENT))
    .filter(Boolean)
    .join("/")
    .slice(0, MAX_LEN);
}

/** Ancestors of a path: «a/b/c» → [«a», «a/b»]. */
function ancestorsOf(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"));
}

const isDescendant = (path: string, root: string) => path.startsWith(`${root}/`);

/* ── GET — folders with counts + sample thumbnails ── */

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  try {
    const [stats, registry] = await Promise.all([itemStats(), readRegistry()]);
    const names = new Set<string>([DEFAULT_FOLDER, ...stats.keys(), ...registry]);

    // والد ↔ فرزند برای پرکردن بندانگشتیِ پوشه‌هایی که خودشان تصویر مستقیم ندارند
    const byParent = new Map<string, string[]>();
    for (const name of names) {
      const parent = ancestorsOf(name).at(-1);
      if (parent) byParent.set(parent, [...(byParent.get(parent) ?? []), name]);
    }
    const thumbsOf = (name: string): string[] => {
      const own = stats.get(name)?.thumbs ?? [];
      if (own.length >= 4) return own;
      const out = [...own];
      for (const child of byParent.get(name) ?? []) {
        for (const u of thumbsOf(child)) {
          if (out.length >= 4) break;
          if (!out.includes(u)) out.push(u);
        }
        if (out.length >= 4) break;
      }
      return out;
    };

    const folders = [...names]
      .sort((a, b) => a.localeCompare(b, "fa"))
      .map((name) => {
        const s = stats.get(name);
        return { name, count: s?.count ?? 0, thumbs: thumbsOf(name) };
      });
    return NextResponse.json({ ok: true, folders });
  } catch (e) {
    console.error("[admin-media-folders:GET]", e);
    return apiErr("خطا در خواندن فهرست پوشه‌ها.", 500);
  }
}

/* ── POST — { name } create · { name, renameTo } rename subtree ── */

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  const name = cleanPath(body.name);
  const renameTo = body.renameTo === undefined ? null : cleanPath(body.renameTo);

  if (!name) return apiErr("نام پوشه الزامی است.");
  if (renameTo !== null && !renameTo) return apiErr("نام تازهٔ پوشه الزامی است.");

  try {
    /* تغییر نام پوشه + کل زیرشاخه‌ها (تصاویر و رجیستری) */
    if (renameTo !== null) {
      if (renameTo === name) return apiErr("نام تازه با نام فعلی یکسان است.");
      if (name === DEFAULT_FOLDER) return apiErr("پوشهٔ پیش‌فرض «عمومی» قابل تغییر نام نیست.");
      if (isDescendant(renameTo, name))
        return apiErr("پوشه نمی‌تواند داخل خودش جابه‌جا شود.");

      const [derived, registry] = await Promise.all([itemFolders(), readRegistry()]);
      const existing = new Set([...derived, ...registry]);
      // مقصد نباید با پوشهٔ موجودی تداخل داشته باشد؛ والدهای فعلیِ خود پوشه مجازند
      // (تغییر نام «a/b» → «a/c» نباید بخاطر وجود والد «a» خطا بدهد)
      const nameAncestors = new Set(ancestorsOf(name));
      for (const candidate of [renameTo, ...ancestorsOf(renameTo)]) {
        if (candidate === name || nameAncestors.has(candidate)) continue;
        if (existing.has(candidate)) return apiErr(`پوشه‌ای با نام «${candidate}» از قبل وجود دارد.`);
      }

      const affected = [...existing].filter((n) => n === name || isDescendant(n, name));
      const remap = (n: string) => (n === name ? renameTo : renameTo + n.slice(name.length));

      // تصاویر: هر مقدار folder مشخص با یک updateMany جابه‌جا می‌شود
      let moved = 0;
      const folderValues = new Set<string>();
      for (const n of affected) {
        const rows = await db.galleryImage.findMany({ where: { folder: n }, select: { id: true } });
        if (rows.length > 0) folderValues.add(n);
      }
      for (const oldName of folderValues) {
        const res = await db.galleryImage.updateMany({
          where: { folder: oldName },
          data: { folder: remap(oldName) },
        });
        moved += res.count;
      }

      // رجیستری: مبدا/زیرشاخه‌ها حذف، مقصد + والدهای آن افزوده می‌شوند
      const nextRegistry = [
        ...registry.filter((n) => !affected.includes(n)),
        ...affected.map(remap),
        ...ancestorsOf(renameTo),
      ];
      await writeRegistry(nextRegistry);

      await logAudit(
        "مدیر",
        "update",
        "پوشه رسانه",
        name,
        `تغییر نام به «${renameTo}» — ${moved} تصویر و ${affected.length} پوشه جابه‌جا شد`
      );
      return NextResponse.json({ ok: true, moved });
    }

    /* ساخت پوشه — والدها خودکار ثبت می‌شوند */
    const [derived, registry] = await Promise.all([itemFolders(), readRegistry()]);
    if (derived.includes(name) || registry.includes(name))
      return apiErr(`پوشه‌ای با نام «${name}» از قبل وجود دارد.`);

    await writeRegistry([...registry, name, ...ancestorsOf(name)]);
    await logAudit("مدیر", "create", "پوشه رسانه", name, "پوشهٔ جدید ساخته شد");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin-media-folders:POST]", e);
    return apiErr("خطا در ذخیره‌سازی پوشه.", 500);
  }
}

/* ── DELETE ?name= — remove subtree, reassign its items to «عمومی» ── */

export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const name = cleanPath(req.nextUrl.searchParams.get("name"));
  if (!name) return apiErr("نام پوشه الزامی است.");
  if (name === DEFAULT_FOLDER) return apiErr("پوشهٔ پیش‌فرض «عمومی» قابل حذف نیست.");

  try {
    const [derived, registry] = await Promise.all([itemFolders(), readRegistry()]);
    const affected = [...new Set([...derived, ...registry])].filter(
      (n) => n === name || isDescendant(n, name)
    );

    // تصاویر کل زیردرخت به «عمومی» منتقل می‌شوند (حذف نمی‌شوند)
    let moved = 0;
    for (const n of affected) {
      const res = await db.galleryImage.updateMany({
        where: { folder: n },
        data: { folder: DEFAULT_FOLDER },
      });
      moved += res.count;
    }
    if (registry.length > 0) {
      await writeRegistry(registry.filter((n) => !affected.includes(n)));
    }

    await logAudit(
      "مدیر",
      "delete",
      "پوشه رسانه",
      name,
      `پوشه و ${affected.length - 1} زیرپوشه حذف شد — ${moved} تصویر به «${DEFAULT_FOLDER}» منتقل شد`
    );
    return NextResponse.json({ ok: true, moved });
  } catch (e) {
    console.error("[admin-media-folders:DELETE]", e);
    return apiErr("خطا در حذف پوشه.", 500);
  }
}
