#!/usr/bin/env python3
"""Rewrite ReportGridCard in report-cards.tsx to match the trail-degree-adventure-cards sample (CRLF-safe)."""

path = '/home/z/my-project/src/components/site/report-cards.tsx'
with open(path, 'rb') as f:
    content = f.read().decode('utf-8')

nl = '\r\n'
def L(s): return nl.join(s.split('\n'))

# ── 1) imports block ──
old_imports = L('''import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { ArrowLeft, CalendarDays, Clock3, Leaf, MapPin, Mountain, Pin, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { difficultyColor } from "@/lib/fa";
import type { Report } from "@/lib/types";''')

new_imports = L('''import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { BookmarkButton, CategoryMetaCell, tripCategoryMeta } from "@/components/site/cards";
import { ArrowLeft, CalendarDays, Clock3, Gauge, MapPin, Mountain, Pin, type LucideIcon } from "lucide-react";
import { isHardDifficulty } from "@/lib/fa";
import { useTripCategories } from "@/lib/use-trip-categories";
import type { Report } from "@/lib/types";''')

assert content.count(old_imports) == 1, 'imports'
content = content.replace(old_imports, new_imports)

# ── 2) ReportGridCard body (from its comment header to end of file) ──
marker = '/* ── کارت شبکه‌ای فهرست ──'
idx = content.find(marker)
assert idx > 0, 'grid card marker not found'
content = content[:idx]

new_grid_card = L('''/* ── کارت شبکه‌ای فهرست ──────────────────────────────────────
   عین رفرنس trail-degree-adventure-cards (کارت گزارش):
   تصویر ۱۶:۹ روی باکس خاکستری + سایهٔ ملایم بالای عکس، چیپ شیشه‌ای دسته
   (دایرهٔ آیکون سبز + نام دسته) بالا-راست، نشان بوکمارک روی لبهٔ پایین عکس،
   لوکیشن، تیتر یک‌سطر، چکیدهٔ دو سطر، گرید مشخصات ۲×۲ (تاریخ، مدت،
   ارتفاع/دسته، درجه سختی) و ردیف پایانی «به قلم» + دکمهٔ مطالعه گزارش.
   درجهٔ سختی مثل کارت برنامه‌ها: متن هم‌رنگ بقیهٔ مشخصات، فقط آیکونِ
   دشوار/دشوار-فنی قرمز می‌شود. */
export function ReportGridCard({ report }: { report: Report }) {
  const meta = reportMeta(report);
  const tripCategories = useTripCategories();
  const catMeta = tripCategoryMeta(meta.type, tripCategories);
  /* درجهٔ سختی سخت (دشوار/دشوار-فنی) → فقط آیکون قرمز در گرید مشخصات (مثل کارت برنامه‌ها) */
  const hardDiff = isHardDifficulty(meta.difficulty);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
      <div className="relative shrink-0">
        {/* ── تصویر ۱۶:۹ — لینک صفحهٔ گزارش؛ باکس خاکستری تا لحظهٔ لود ── */}
        <Link
          href={`/reports/${report.slug}`}
          aria-label={`مشاهده گزارش ${report.title}`}
          className="img-sweep relative block aspect-[16/9] w-full overflow-hidden bg-muted"
        >
          {report.cover ? (
            <Image
              src={report.cover}
              alt={report.title}
              fill
              sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 380px"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
            />
          ) : (
            <span className="absolute inset-0 bg-sand" aria-hidden="true" />
          )}
          {/* لایهٔ سایهٔ ملایم بالای عکس — پشت چیپ دسته (عین رفرنس) */}
          <span aria-hidden="true" className="image-top-shade pointer-events-none absolute inset-x-0 top-0 h-1/2" />
        </Link>
        {/* چیپ دسته بالا-راست — قرص شیشه‌ای تیره + دایرهٔ آیکون سبز (عین رفرنس):
            کوهنوردی → قله، طبیعت‌گردی → برگ، سایر → آیکون رجیستری دسته‌ها */}
        <span className="status-chip status-report absolute right-3 top-3">
          <span className="status-icon">
            {catMeta.Icon ? (
              <catMeta.Icon className="relative size-3" strokeWidth={2.75} aria-hidden="true" />
            ) : (
              <Mountain className="relative size-3" strokeWidth={2.75} aria-hidden="true" />
            )}
          </span>
          {meta.type}
        </span>
        {/* نشان بوکمارک — روی لبهٔ پایین عکس، فقط برای اعضای واردشده */}
        <BookmarkButton slug={report.slug} kind="report" />
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* لوکیشن — استان · منطقه */}
        <div className="mb-1.5 flex items-center gap-1.5 text-xs text-smoke">
          <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{meta.location}</span>
        </div>

        <h3 className="line-clamp-1 text-[15px] font-bold text-ink transition-colors group-hover:text-forest-ink">
          <Link href={`/reports/${report.slug}`}>{report.title}</Link>
        </h3>

        <p className="mt-1 line-clamp-2 text-xs leading-5 text-smoke">{meta.excerpt}</p>

        {/* مشخصات — گرید ۲×۲ با جداکنندهٔ افقی (عین رفرنس):
            تاریخ، مدت، ارتفاع/دسته و درجه سختی */}
        <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line py-2.5 text-xs text-smoke">
          <span className="inline-flex items-center gap-1.5 truncate">
            <CalendarDays className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{meta.dateLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock3 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{meta.durationLabel}</span>
          </span>
          <CategoryMetaCell
            name={meta.type}
            nature={catMeta.nature}
            Icon={catMeta.Icon}
            altitude={meta.altitude}
          />
          {/* درجه سختی — متن عادی هم‌رنگ بقیه؛ فقط آیکون دشوار/دشوار-فنی قرمز */}
          <span className="inline-flex items-center gap-1.5 truncate">
            <Gauge
              className={("size-3.5 shrink-0 ") + (hardDiff ? "text-bad" : "text-primary")}
              aria-hidden="true"
            />
            <span className="truncate">{meta.difficulty || "متوسط"}</span>
          </span>
        </div>

        {/* ردیف پایانی — «به قلم» نویسنده + دکمهٔ مطالعه گزارش (عین رفرنس) */}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
          <div className="min-w-0">
            <span className="block text-[10px] text-smoke">به قلم</span>
            <span className="block truncate text-[13px] font-bold text-forest-ink">{report.author}</span>
          </div>
          <Link
            href={`/reports/${report.slug}`}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 text-[13px] font-bold text-primary transition-all hover:bg-primary/10"
          >
            مطالعه گزارش
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
''')

content = content + new_grid_card
with open(path, 'wb') as f:
    f.write(content.encode('utf-8'))
print('ReportGridCard rebuilt')
