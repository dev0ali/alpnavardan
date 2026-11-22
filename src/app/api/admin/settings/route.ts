import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr, dbError } from "@/lib/admin-helpers";
import { db } from "@/lib/db";
import { getSettings, saveSettings } from "@/lib/settings";
import { logAudit } from "@/lib/audit";
import { parseCustomPages, RESERVED_TOP_SLUGS, staticPageSlug, applyPageHeroPatch, normalizePageHeroPatch, type SiteSettings } from "@/lib/site-settings";
import { sanitizeSlugUniversal } from "@/lib/slug";
import { recordSlugChange, clearSlugRedirects } from "@/lib/slug-redirect";

/** Admin read/write for Site Identity settings. */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const settings = await getSettings();
  // تاریخ آخرین ذخیرهٔ واقعی صفحات ایستا — برای «آخرین بروزرسانی» فرم صفحات
  const [about, terms, privacy, contact] = await Promise.all([
    db.setting.findUnique({ where: { key: "pageAbout" }, select: { updatedAt: true } }),
    db.setting.findUnique({ where: { key: "pageTerms" }, select: { updatedAt: true } }),
    db.setting.findUnique({ where: { key: "pagePrivacy" }, select: { updatedAt: true } }),
    db.setting.findUnique({ where: { key: "pageContact" }, select: { updatedAt: true } }),
  ]);
  return NextResponse.json({
    ok: true,
    settings,
    pageUpdatedAt: {
      pageAbout: about?.updatedAt?.toISOString() ?? null,
      pageTerms: terms?.updatedAt?.toISOString() ?? null,
      pagePrivacy: privacy?.updatedAt?.toISOString() ?? null,
      pageContact: contact?.updatedAt?.toISOString() ?? null,
    },
  });
}

/* ── استاندارد اسلاگ صفحات (ایستا + دستی) — اعتبارسنجی سمت سرور ──
 * قواعد: فارسی/لاتین + عدد + خط تیره؛ یکتا در کل سطح سایت؛ بدون تداخل با
 * مسیرهای رزروشدهٔ بخش‌های اصلی. اسلاگ معتبرِ قدیمی لاتین همیشه پاس می‌شود. */

const STATIC_SLUG_KEYS = [
  { key: "pageAboutSlug", seed: "about" },
  { key: "pageTermsSlug", seed: "terms" },
  { key: "pagePrivacySlug", seed: "privacy" },
] as const;

interface CustomPageRaw {
  id?: unknown;
  title?: unknown;
  slug?: unknown;
}

/**
 * نرمال‌سازی + اعتبارسنجی اسلاگ صفحات داخل بدنهٔ PUT:
 * فقط کلیدهای موجود در بدنه بررسی می‌شوند؛ بقیه از وضعیت ذخیره‌شده می‌آیند.
 */
async function validatePageSlugs(body: Record<string, unknown>, saved: SiteSettings): Promise<string | null> {
  const reserved = new Set<string>(RESERVED_TOP_SLUGS);

  /* اسلاگ فعال هر صفحهٔ ایستا — از بدنه (در حال تغییر) یا وضعیت فعلی */
  const staticEffective = new Map<string, string>(); // seed → اسلاگ مؤثر
  for (const { key, seed } of STATIC_SLUG_KEYS) {
    const inBody = body[key];
    let value: string;
    if (typeof inBody === "string") {
      value = sanitizeSlugUniversal(String(inBody).trim());
      body[key] = value; // نرمال‌سازی خودکار — خالی = اسلاگ پیش‌فرض seed
      if (value) {
        if (reserved.has(value)) {
          return `نشانی «/${value}» برای بخش‌های اصلی سایت رزرو شده است.`;
        }
      }
    } else {
      value = staticPageSlug(saved, seed);
    }
    staticEffective.set(seed, value || seed);
  }

  /* یکتایی سه صفحهٔ ایستا میان خودشان */
  const staticValues = [...staticEffective.values()];
  if (new Set(staticValues).size !== staticValues.length) {
    return "نشانی صفحات ایستا نباید تکراری باشد — برای هر صفحه نشانی جداگانه انتخاب کنید.";
  }

  /* صفحات دستی — از بدنه (در حال ذخیره) یا وضعیت فعلی */
  let customs: CustomPageRaw[];
  if (typeof body.customPages === "string") {
    try {
      const parsed = JSON.parse(body.customPages);
      if (!Array.isArray(parsed)) return "ساختار فهرست صفحات دستی نامعتبر است.";
      customs = parsed as CustomPageRaw[];
    } catch {
      return "ساختار فهرست صفحات دستی نامعتبر است.";
    }
  } else {
    customs = parseCustomPages(saved.customPages).map((p) => ({ ...p }));
  }

  /* نرمال‌سازی خودکار اسلاگ هر صفحهٔ دستی — فرم استاندارد پیش از ذخیره */
  if (typeof body.customPages === "string") {
    for (const pg of customs) {
      if (typeof pg.slug === "string") pg.slug = sanitizeSlugUniversal(pg.slug);
    }
    body.customPages = JSON.stringify(customs);
  }
  const taken = new Set<string>(staticValues);
  for (const pg of customs) {
    const id = typeof pg.id === "string" ? pg.id : "";
    const title = typeof pg.title === "string" ? pg.title.trim() : "";
    const slug = typeof pg.slug === "string" ? pg.slug.trim() : "";
    if (!id || !title) continue; // آیتم ناقص — parseCustomPages در ذخیره نادیده‌اش می‌گیرد
    if (!slug) return `نشانی صفحهٔ «${title}» الزامی است.`;
    if (sanitizeSlugUniversal(slug) !== slug) {
      return `نشانی صفحهٔ «${title}» فقط می‌تواند شامل حروف فارسی/لاتین، عدد و خط تیره باشد.`;
    }
    if (reserved.has(slug)) return `نشانی «/${slug}» برای بخش‌های اصلی سایت رزرو شده است.`;
    if (taken.has(slug)) return `نشانی «/${slug}» برای دو صفحه استفاده شده است — نشانی هر صفحه باید یکتا باشد.`;
    taken.add(slug);
  }
  return null;
}

/** ثبت ریدایرکت‌های تغییر اسلاگ صفحات — ایستا و دستی (ضد زنجیره). */
async function recordPageSlugChanges(saved: SiteSettings, result: SiteSettings): Promise<void> {
  /* صفحات ایستا */
  for (const { seed } of STATIC_SLUG_KEYS) {
    const before = staticPageSlug(saved, seed);
    const after = staticPageSlug(result, seed);
    if (before !== after) await recordSlugChange("page", before, after);
  }
  /* صفحات دستی — تغییر اسلاگ = ریدایرکت؛ حذف صفحه = پاک‌سازی ریدایرکت‌هایش */
  const beforePages = parseCustomPages(saved.customPages);
  const afterPages = parseCustomPages(result.customPages);
  const afterIds = new Set(afterPages.map((p) => p.id));
  for (const pg of beforePages) {
    if (!afterIds.has(pg.id)) await clearSlugRedirects("page", pg.slug);
  }
  const beforeById = new Map(beforePages.map((p) => [p.id, p.slug]));
  for (const pg of afterPages) {
    const old = beforeById.get(pg.id);
    if (old && old !== pg.slug) await recordSlugChange("page", old, pg.slug);
  }
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return apiErr("بدنه درخواست نامعتبر است.");
  try {
    const saved = await getSettings();
    // اعتبارسنجی استاندارد اسلاگ صفحات — قبل از هر ذخیره‌ای
    const slugErr = await validatePageSlugs(body, saved);
    if (slugErr) return apiErr(slugErr);

    /* وصلهٔ امن هیروی یک صفحه — فرم‌های «صفحات» به‌جای کل نگاشت pageHeroes
     * فقط فیلدهای تصویر صفحهٔ خودشان را می‌فرستند؛ سرور با مقدار ذخیره‌شده
     * ادغام می‌کند تا هیروی صفحات دیگر و فیلدهای متنی (سفارشی‌سازی سایت)
     * هرگز با state کهنهٔ کلاینت پاک نشود. */
    if ("pageHeroPatch" in body) {
      let patchRaw: unknown = body.pageHeroPatch;
      if (typeof patchRaw === "string") {
        try {
          patchRaw = JSON.parse(patchRaw);
        } catch {
          return apiErr("ساختار وصلهٔ هیرو صفحه نامعتبر است.");
        }
      }
      const patch = normalizePageHeroPatch(patchRaw);
      if (!patch) return apiErr("ساختار وصلهٔ هیرو صفحه نامعتبر است.");
      body.pageHeroes = applyPageHeroPatch(saved.pageHeroes, patch);
      delete body.pageHeroPatch;
    }

    const result = await saveSettings(body);
    // ریدایرکت دائمی نشانی‌های قدیمیِ تغییرکرده — نشانی قدیمی هرگز ۴۰۴ نمی‌شود
    await recordPageSlugChanges(saved, result);
    const changed = Object.keys(body).filter(
      (k) => k in result && body[k] !== (saved as unknown as Record<string, string>)[k]
    );
    await logAudit("مدیر", "update", "تنظیمات", "site-identity", `ویرایش: ${changed.join("، ") || "بدون تغییر"}`);
    return NextResponse.json({ ok: true, settings: result });
  } catch (e) {
    return dbError(e);
  }
}
