import { db } from "@/lib/db";
import { safeDecodeSegment } from "@/lib/visit-labels";
import type { PathTitles } from "@/lib/visit-labels";
import { peakUrlName } from "@/lib/slug";

/**
 * visit-titles — عنوان‌های فارسی مسیرهای محتوایی از دیتابیس (سمت سرور).
 *
 * برای ردیف‌های «نمایش‌داده‌شده» فقط یک کوئری دسته‌ای به ازای هر نوع محتوا
 * زده می‌شود (بدون N+1): همهٔ slugهای programs/reports/articles و همهٔ
 * نام‌های decode‌شدهٔ peaks یک‌جا جمع و با IN واکشی می‌شوند.
 *
 * نگاشت مسیرها:
 *  - programs/<slug> → Program.title
 *  - reports/<slug>  → Report.title
 *  - articles/<slug> → Article.title
 *  - peaks/<name>    → Peak.name (قله‌ها با نام فارسی در URL آدرس می‌شوند)
 * اگر عنوانی پیدا نشود، labelForPath همان مسیر decode‌شده را نشان می‌دهد.
 */
export async function attachVisitPathTitles(paths: string[]): Promise<PathTitles> {
  const titles: PathTitles = new Map();
  const byType = { programs: new Set<string>(), reports: new Set<string>(), articles: new Set<string>(), peaks: new Set<string>() };

  for (const p of paths) {
    const [seg0, seg1raw] = p.split("/");
    if (!seg1raw) continue;
    if (seg0 === "programs" || seg0 === "reports" || seg0 === "articles") {
      byType[seg0].add(seg1raw);
    } else if (seg0 === "peaks") {
      const name = safeDecodeSegment(seg1raw);
      if (name) byType.peaks.add(name);
    }
  }

  const jobs: Promise<void>[] = [];

  if (byType.programs.size) {
    jobs.push(
      db.program
        .findMany({ where: { slug: { in: [...byType.programs] } }, select: { slug: true, title: true } })
        .then((rows) => rows.forEach((r) => titles.set(`programs/${r.slug}`, r.title)))
    );
  }
  if (byType.reports.size) {
    jobs.push(
      db.report
        .findMany({ where: { slug: { in: [...byType.reports] } }, select: { slug: true, title: true } })
        .then((rows) => rows.forEach((r) => titles.set(`reports/${r.slug}`, r.title)))
    );
  }
  if (byType.articles.size) {
    jobs.push(
      db.article
        .findMany({ where: { slug: { in: [...byType.articles] } }, select: { slug: true, title: true } })
        .then((rows) => rows.forEach((r) => titles.set(`articles/${r.slug}`, r.title)))
    );
  }
  if (byType.peaks.size) {
    jobs.push(
      db.peak
        .findMany({ where: { name: { in: [...byType.peaks] } }, select: { name: true } })
        .then((rows) =>
          rows.forEach((r) => {
            // هر دو فرم مسیر در دیتابیس دیده شده: encoded و decoded —
            // هر دو کلید ثبت می‌شوند تا labelForPath در هر حالت عنوان پیدا کند
            titles.set(`peaks/${encodeURIComponent(r.name)}`, r.name);
            titles.set(`peaks/${r.name}`, r.name);
            // فرم استاندارد کنونی (peakUrlName: فاصله/نیم‌فاصله → خط تیره) هم
            // ثبت می‌شود — لینک‌های جدید همه با همین فرم ساخته می‌شوند
            titles.set(`peaks/${encodeURIComponent(peakUrlName(r.name))}`, r.name);
            titles.set(`peaks/${peakUrlName(r.name)}`, r.name);
          })
        )
    );
  }

  await Promise.all(jobs);
  return titles;
}
