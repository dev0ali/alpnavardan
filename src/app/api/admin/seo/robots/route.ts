import { NextRequest, NextResponse } from "next/server";
import { guardAdmin, apiErr } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";
import { buildRobotsTxt, defaultRobotsTxt, validateRobotsTxt } from "@/lib/sitemap-build";

export const dynamic = "force-dynamic";

/**
 * مدیریت robots.txt (تنظیمات سایت ← SEO ← Robots.txt) — فقط مدیر.
 * GET: محتوای فعلی (سفارشی یا پیش‌فرض) + نسخهٔ نهایی + اعتبارسنجی
 * PUT: ذخیرهٔ محتوای سفارشی
 * DELETE: بازگشت به پیش‌فرض خودکار
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const s = await getSettings();
  const custom = s.robotsTxt.trim();
  const finalContent = buildRobotsTxt(s.robotsTxt, s.domain);
  return NextResponse.json({
    ok: true,
    custom,
    isCustom: !!custom,
    finalContent,
    defaultContent: defaultRobotsTxt(s.domain),
    robotsUrl: `https://${s.domain.trim() || "alpnavardan.ir"}/robots.txt`,
    validation: validateRobotsTxt(finalContent),
  });
}

export async function PUT(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { content?: unknown } | null;
  if (!body || typeof body.content !== "string") return apiErr("بدنه درخواست نامعتبر است.");
  const content = body.content.slice(0, 20_000);
  const { errors } = validateRobotsTxt(content.trim() ? content : "");
  // خطای ساختاری سخت → ذخیره نمی‌شود تا فایل خراب روی سایت نروید
  if (content.trim() && errors.length > 0) {
    return NextResponse.json({ ok: false, error: `فایل ذخیره نشد — ${errors[0]}`, validation: { errors, warnings: [] } }, { status: 400 });
  }
  await saveSettings({ robotsTxt: content });
  await logAudit("مدیر", "update", "robots.txt", "seo", content.trim() ? "ویرایش محتوای سفارشی" : "بازگشت به پیش‌فرض");
  const s = await getSettings();
  return NextResponse.json({
    ok: true,
    custom: s.robotsTxt,
    isCustom: !!s.robotsTxt.trim(),
    finalContent: buildRobotsTxt(s.robotsTxt, s.domain),
    defaultContent: defaultRobotsTxt(s.domain),
    robotsUrl: `https://${s.domain.trim() || "alpnavardan.ir"}/robots.txt`,
    validation: validateRobotsTxt(buildRobotsTxt(s.robotsTxt, s.domain)),
  });
}

/** بازگشت به پیش‌فرض — کلید تنظیمات خالی می‌شود و فایل خودکار ساخته می‌شود. */
export async function DELETE(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  await saveSettings({ robotsTxt: "" });
  await logAudit("مدیر", "update", "robots.txt", "seo", "بازگشت به تنظیمات پیش‌فرض");
  const s = await getSettings();
  return NextResponse.json({
    ok: true,
    custom: "",
    isCustom: false,
    finalContent: buildRobotsTxt("", s.domain),
    defaultContent: defaultRobotsTxt(s.domain),
    robotsUrl: `https://${s.domain.trim() || "alpnavardan.ir"}/robots.txt`,
    validation: validateRobotsTxt(buildRobotsTxt("", s.domain)),
  });
}
