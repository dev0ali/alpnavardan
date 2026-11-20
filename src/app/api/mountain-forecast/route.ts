import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { effectiveWeatherProvider, parseWeatherDisplay } from "@/lib/site-settings";
import { getSessionUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { getForecast } from "@/lib/mountain-forecast";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";

export const dynamic = "force-dynamic";

/**
 * GET /api/mountain-forecast?type=peak|program&slug=… — پیش‌بینی دقیق ۶ روزهٔ
 * mountain-forecast (مخصوص اعضای سایت).
 *
 * امنیت و آیین کار با منبع:
 * - نشست معتبر الزامی است مگر اینکه سرویس‌دهندهٔ میهمان mountain-forecast باشد
 * - لینک از رکورد قله/برنامه خوانده می‌شود؛ برای برنامه در نبود لینک اختصاصی،
 *   لینک قلهٔ هم‌نام ارث می‌برد.
 * - لینک خالی = ۴۰۴ (UI هم بدون لینک، اصلاً تب دقیق را نمی‌سازد).
 * - کرال فقط همین‌جا و فقط پس از انقضای کش انجام می‌شود — بدون هیچ کرونی.
 *   بازهٔ کش (ساعت) همان آپشن پنلِ زیر لینک منبع است و از رکوردی خوانده
 *   می‌شود که لینک از آن آمده (پیش‌فرض ۶ ساعت).
 * - محدودساز نرخ درون‌حافظه‌ای روی دو بُعد عضو (۲۰/دقیقه) و IP (۶۰/دقیقه) —
 *   سرریز = ۴۲۹ با Retry-After، پیش از هر خواندنی از دیتابیس.
 * - پایش: getForecastStats() در lib شمارنده‌های crawls/fetches/hits/merged/
 *   errors/budgetRej را نگه می‌دارد و به ازای هر کرال یک خط «[mf-forecast]»
 *   در لاگ سرور می‌نویسد — پس از هر Deploy از صفر شروع می‌شود.
 */
export async function GET(req: NextRequest) {
  // گیت دسترسی «هواشناسی دقیق کوهستان» — مرجع واحد تنظیمات:
  // میهمان فقط وقتی مجاز است که سرویس‌دهندهٔ میهمان mountain-forecast باشد.
  const user = await getSessionUser(req);
  const wdRow = await db.setting.findUnique({ where: { key: "weatherDisplay" } });
  const wxCfg = parseWeatherDisplay(wdRow?.value);
  if (!user && effectiveWeatherProvider(wxCfg, false) !== "mountain-forecast") {
    return NextResponse.json({ ok: false, error: "auth-required" }, { status: 401 });
  }
  if (user && user.isActive === false) {
    return NextResponse.json({ ok: false, error: "حساب کاربری شما غیرفعال شده است." }, { status: 403 });
  }

  // زمان‌سنج برای لاگ فراخوانی‌ها (خواستهٔ کاربر: لاگ فراخوانی‌های آب‌وهوا در سرور ذخیره شود)
  const weatherLogStartedAt = Date.now();
  /** ثبت یک فراخوانی آب‌وهوا در جدول WeatherLog — هرگز پاسخ را نمی‌شکند. */
  const logWeather = (status: string, url: string, peak: string, detail = "") => {
    void db.weatherLog
      .create({
        data: {
          url: url.slice(0, 400),
          peak: peak.slice(0, 120),
          status: status.slice(0, 40),
          durationMs: Date.now() - weatherLogStartedAt,
          detail: detail.slice(0, 400),
          requestedBy: (user?.fullName ?? "مهمان").slice(0, 80),
        },
      })
      .catch((e: unknown) => console.error("[weather-log]", e));
  };

  // محدودساز نرخ — اعضا روی دو بُعد (عضو + IP)؛ میهمانِ حالت عمومی فقط IP
  // (سخت‌گیرانه‌تر: ۲۰ در دقیقه)؛ سرریز یعنی ۴۲۹ و هیچ درخواستی به منبع هم نمی‌رود
  const rlIp = rateLimit(`mf:ip:${getClientIp(req)}`, user ? 60 : 20, 60_000);
  const rlUser = user ? rateLimit(`mf:user:${user.id}`, 20, 60_000) : { ok: true as const, retryAfterSec: 0 };
  if (!rlUser.ok || !rlIp.ok) {
    const retryAfter = Math.max(rlUser.ok ? 0 : rlUser.retryAfterSec, rlIp.ok ? 0 : rlIp.retryAfterSec);
    return NextResponse.json(
      { ok: false, error: "درخواست‌های آب‌وهوا بیش از حد مجاز است؛ چند دقیقه بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, retryAfter)) } }
    );
  }

  const type = req.nextUrl.searchParams.get("type") ?? "peak";
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").trim();
  if (!slug) {
    logWeather("invalid", "", "", "شناسهٔ خالی");
    return NextResponse.json({ ok: false, error: "شناسه الزامی است." }, { status: 400 });
  }

  let url = "";
  let cacheHours: number | undefined;
  if (type === "peak") {
    const peak = await db.peak.findFirst({ where: { name: slug }, select: { forecastUrl: true, forecastCacheHours: true } });
    url = peak?.forecastUrl?.trim() ?? "";
    cacheHours = peak?.forecastCacheHours;
  } else if (type === "program") {
    const program = await db.program.findUnique({
      where: { slug },
      select: { forecastUrl: true, forecastCacheHours: true, peakName: true },
    });
    if (!program) {
      return NextResponse.json({ ok: false, error: "برنامه یافت نشد." }, { status: 404 });
    }
    url = program.forecastUrl?.trim() ?? "";
    cacheHours = program.forecastCacheHours;
    if (!url && program.peakName.trim()) {
      const peak = await db.peak.findFirst({
        where: { name: program.peakName.trim() },
        select: { forecastUrl: true, forecastCacheHours: true },
      });
      url = peak?.forecastUrl?.trim() ?? "";
      // لینک از قله ارث می‌برد — تنظیم کشِ همان رکورد ملاک است
      cacheHours = peak?.forecastCacheHours;
    }
  } else {
    return NextResponse.json({ ok: false, error: "نوع نامعتبر است." }, { status: 400 });
  }

  if (!url) {
    logWeather("no-url", "", slug, type === "program" ? "برنامه/قله بدون لینک پیش‌بینی" : "قله بدون لینک پیش‌بینی");
    return NextResponse.json({ ok: false, error: "no-forecast-url" }, { status: 404 });
  }
  if (!isValidMountainForecastUrl(url)) {
    logWeather("invalid", url, slug, "لینک ثبت‌شدهٔ mountain-forecast نامعتبر است");
    return NextResponse.json({ ok: false, error: "لینک ثبت‌شدهٔ mountain-forecast نامعتبر است." }, { status: 400 });
  }

  // ترجمهٔ خلاصه‌ها با ترجمه‌گر تنظیمات سایت (تب «هواشناسی» پنل — فعلاً Lara
  // Translate با ID/Secret همان تب) در لحظهٔ کرال انجام می‌شود — صفر درخواست اضافه به منبع.
  const result = await getForecast(url, cacheHours);
  if (!result.ok) {
    logWeather("error", url, slug, result.error ?? "کرال ناموفق بود");
    return NextResponse.json({ ok: false, error: result.error ?? "scrape-failed" }, { status: 502 });
  }
  // تازه‌سازی ناموفق ولی «آخرین دادهٔ خوب» موجود است → داده سرو می‌شود (کهنه)
  logWeather(
    result.stale ? "stale" : result.cached ? "cache" : "ok",
    url,
    slug,
    result.stale
      ? "تازه‌سازی ناموفق — آخرین دادهٔ سالم سرو شد"
      : result.cached
        ? "پاسخ از کش"
        : "کرال موفق از منبع"
  );
  return NextResponse.json(
    { ok: true, forecast: result.data },
    // مرورگر هم ۱۵ دقیقه همان پاسخ را بدون درخواست مجدد استفاده کند
    { headers: { "Cache-Control": "private, max-age=900" } }
  );
}
