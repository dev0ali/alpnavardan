"use client";

/**
 * صفحهٔ جزئیات گزارش سفر — چیدمان بر پایهٔ سایت مرجع.
 *
 * ساختار (از بالا به پایین):
 *  1) هیروی سینمایی (پوستهٔ هیروی خودِ سایت) با فونت‌ها و چیدمان لیبل‌های هیروی
 *     مشترک (مانند جزئیات برنامه — ولی کامپوننت جدا): مسیر صفحه در بالا، بج
 *     «گزارش سفرها · دسته‌بندی» بالای عنوان، زیرعنوان و قرص‌های فراداده (تاریخ
 *     اجرا، مدت روز/شب، سختی، لوکیشن) زیر عنوان؛
 *  2) کارت شناور: نوار آمار (۴ کاشی) + نوار نویسنده و پیوندهای بخش‌ها؛
 *  3) بدنهٔ دوستونه — روایت (باکس سفید)، گالری، مسیر GPS، باکس نویسنده و بازخورد
 *     (کنار هم)، دیدگاه‌ها | ستون کناری: جزئیات برنامه و اشتراک‌گذاری؛
 *  4) گزارش‌های مرتبط — کارت‌های تمام‌عرض عکس‌محور.
 */

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock,
  Clock3,
  FileText,
  Footprints,
  Gauge,
  Images,
  Loader2,
  Map,
  MapPin,
  Maximize2,
  MessageCircle,
  MessagesSquare,
  MountainSnow,
  Send,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Breadcrumb, InitialsAvatar } from "@/components/site/ui-bits";
import { AppLink as Link } from "@/components/site/app-link";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { Lightbox } from "@/components/site/lightbox";
import { RichHtml } from "@/components/site/rich-html";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { ShareBox } from "@/components/site/share-box";
import { FeedbackBox } from "@/components/site/feedback-box";
import { AuthorCard } from "@/components/site/author-card";
import { ArticleSectionTitle } from "@/components/site/article-story";
import { ReportStatTile } from "@/components/site/report-cards";
import { cn } from "@/lib/utils";
import { faDateParts, faRangeLabel, toFa } from "@/lib/fa";
import { tripEndDayISO } from "@/lib/status";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { OwnCommentActions, useEditWindowTicker } from "@/components/site/comment-actions";
import { useReading } from "@/lib/reading";
import type { Report, CommentItem, GalleryPhoto, ReportDetails } from "@/lib/types";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { type SeoData } from "@/lib/seo";

interface Payload {
  report: Report;
  details: ReportDetails | null;
  comments: CommentItem[];
  related: Report[];
}

/** «مسیر ثبت‌شده گزارش» — real Track file linked from the admin; skipped silently on 404.
 *  Constrained size (max-w-900, fixed map height) — the track used to render oversized. */
function ReportRealTrack({ trackSlug }: { trackSlug: string }) {
  const { data, isError } = useQuery({
    queryKey: ["track", trackSlug],
    queryFn: () => fetch(`/api/tracks/${encodeURIComponent(trackSlug)}`).then((r) => (r.ok ? (r.json() as Promise<{ track: TrackData }>) : null)),
    retry: false,
    staleTime: 60_000,
  });
  if (isError || !data?.track) return null;
  return (
    <section id="map" className="scroll-mt-24">
      <ArticleSectionTitle id="report-map" icon={Map} meta="مسیر GPS ثبت‌شدهٔ همین سفر">
        مسیریابی نقشه
      </ArticleSectionTitle>
      <TrackView track={data.track} size="compact" />
    </section>
  );
}

/* ── هیروی گزارش ─────────────────────────────────────────────
   پوستهٔ هیروی خود سایت (page-hero + محو‌شونده + سایهٔ متن) با فونت‌ها و
   چیدمان لیبل‌های «هیروی مشترک» (مانند جزئیات برنامه) — ولی کامپوننت
   مستقل می‌ماند تا بعداً یکدست شود:
    - بج «گزارش سفرها · دسته‌بندی» بالای عنوان (شکل بج جزئیات برنامه)
    - عنوان و زیرعنوان با همان اندازهٔ فونت هیروی مشترک
    - قرص‌های شیشه‌ای فراداده زیر عنوان: تاریخ اجرای سفر (بازهٔ شمسی
      خلاصه، همان فرمت جزئیات برنامه)، مدت (روز/شب)، درجه سختی و لوکیشن
   بلوک محتوا با justify-end به انتهای هیرو چسبیده تا باکس شناورِ زیر
   هیرو با فاصله‌ای ثابت و کم، به لیبل‌های زیر عنوان نزدیک بماند. */

/** قرص شیشه‌ای فرادادهٔ هیرو — همان استایل قرص‌های هیروی مشترک (جزئیات برنامه) */
const HERO_META_PILL =
  "inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 backdrop-blur-md";

function ReportHero({
  report,
  location,
  durationFull,
}: {
  report: Report;
  location: string;
  durationFull: string;
}) {
  // تاریخ اجرای سفر — همان بازهٔ خلاصهٔ شمسی جزئیات برنامه (faRangeLabel)؛
  // تاریخ بازگشت خالی → از مدت سفر ساخته می‌شود؛ گزارش قدیمی بدون ISO → لیبل خودش
  const dateRange = faRangeLabel(
    report.dateISO ?? "",
    tripEndDayISO(report.dateISO ?? "", report.endISO, report.durationDays) ?? report.endISO ?? ""
  );
  return (
    <section className="page-hero relative h-[620px] overflow-hidden md:h-[680px]">
      {report.cover ? (
        <Image
          src={report.cover}
          alt={report.title}
          fill
          priority
          className="scale-105 object-cover blur-[1px]"
          sizes="100vw"
        />
      ) : (
        <span className="absolute inset-0 bg-forest-dark" aria-hidden="true" />
      )}

      {/* لایهٔ ملایم سایه در سمت متن (راست) — زیر لایهٔ محو شدگی می‌نشیند
          تا متنِ روی عکس روشن هم خوانا بماند. */}
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(to left, rgba(6,18,34,0.55), transparent 65%)" }}
        aria-hidden="true"
      />

      {/* محو شدگی — تیره در بالا، روشن در میانه و حل شدنِ کاملِ
          تصویر در پس‌زمینه در ۲۵٪ پایانی (به‌جای «کات شدن» تصویر). */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(8,23,42,0.55) 0%, rgba(8,23,42,0.15) 40%, rgba(248,250,252,0.6) 78%, var(--cream) 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex h-full max-w-[1200px] flex-col px-4 md:px-6">
        {/* مسیر صفحه — همان جایگاه و فاصلهٔ هیروی مشترک (روی عکس، بالا) */}
        <div className="pt-5">
          <Breadcrumb
            items={[HOME_CRUMB, { label: "گزارش‌ها", href: "/reports" }, { label: report.title }]}
            tone="dark"
          />
        </div>

        {/* بلوک محتوا — چسبیده به انتهای هیرو (justify-end): فاصلهٔ ثابت و کم
            تا باکس شناور زیر هیرو، مستقل از ارتفاع عنوان/زیرعنوان.
            padding پایین = میزان بالا آمدن باکس (112/176px) + فاصلهٔ مطلوب. */}
        <div className="atlas-hero-text flex max-w-2xl flex-1 flex-col justify-end pb-[164px] text-right text-white md:pb-[236px]">
          {/* بج بالای عنوان — «گزارش سفرها · دسته‌بندی» (شکل بج جزئیات برنامه) */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
              <BookOpen className="size-3.5" aria-hidden="true" />
              گزارش سفرها · {report.type ?? "کوهنوردی"}
            </span>
          </div>

          <h1 className="font-display text-[28px] font-black leading-tight text-white drop-shadow-sm md:text-[40px]">
            {report.title}
          </h1>

          {report.subtitle ? (
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-white/90 md:text-base">
              {report.subtitle}
            </p>
          ) : null}

          {/* فراداده — قرص‌های شیشه‌ای مانند جزئیات برنامه:
              تاریخ اجرا | مدت (روز/شب) | سختی | لوکیشن */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
            {dateRange || report.dateLabel ? (
              <span className={HERO_META_PILL}>
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {dateRange || report.dateLabel}
              </span>
            ) : null}
            <span className={HERO_META_PILL}>
              <Clock3 className="size-3.5" aria-hidden="true" />
              {report.durationDays > 0
                ? `${toFa(report.durationDays)} روز / ${toFa(report.nights)} شب`
                : durationFull}
            </span>
            <span className={HERO_META_PILL}>
              <Gauge className="size-3.5" aria-hidden="true" />
              سختی: {report.difficulty || "—"}
            </span>
            {location ? (
              <span className={HERO_META_PILL}>
                <MapPin className="size-3.5" aria-hidden="true" />
                {location}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── باکس «جزئیات برنامه» — دقیقاً مثل سایت مرجع ──────────── */

/** «۴٬۸۵۰ متر» → ۴۸۵۰ ; خالی یا صفر → null (آیتم از نمایش حذف می‌شود) */
function statNumber(v: string | undefined): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const digits = s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[^\d.-]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

/** ISO + چند روز → ISO (برای تاریخ بازگشت) */
function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function ProgramDetails({ report: r, details }: { report: Report; details: ReportDetails | null }) {
  const s = r.stats ?? ({} as Report["stats"]);
  // «وضعیت آب و هوا» از باکس جزئیات حذف شد — ایران آب‌وهوای زندهٔ سفر (Open-Meteo) خارج از این باکس است

  // تاریخ بازگشت = تاریخ حرکت + (مدت برنامه − ۱) روز — مثل محاسبهٔ برنامه‌ها
  const returnISO = r.durationDays > 0 && r.dateISO ? addDaysIso(r.dateISO, r.durationDays - 1) : "";
  const returnLabel = returnISO ? (faDateParts(returnISO)?.yearLabel ?? "") : "";

  const rows: { label: string; value: string }[] = [];
  if (r.dateLabel) rows.push({ label: "تاریخ حرکت", value: r.dateLabel });
  // تاریخ بازگشت ثبت‌شده (تب «زمانبندی گزارش») — گزارش قدیمی: تخمین از مدت سفر
  const returnRow = r.endISO ? (faDateParts(r.endISO)?.yearLabel ?? "") : returnLabel;
  if (returnRow) rows.push({ label: "تاریخ بازگشت", value: returnRow });

  const people = s.people?.trim() ?? "";
  // تعداد اعضای گروه — عدد فارسی + پسوند «نفر» (داده‌های قدیمی مثل «۸ نفر» دست‌نخورده می‌مانند)
  if (people && statNumber(people) !== 0) {
    const isNumber = statNumber(people) !== null;
    const label = isNumber
      ? people.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).trim()
      : "";
    rows.push({ label: "تعداد اعضای گروه", value: isNumber ? `${toFa(label)} نفر` : people });
  }

  const distance = s.distance?.trim() ?? "";
  if (distance && statNumber(distance) !== 0) rows.push({ label: "مسافت پیمایش (رفت و برگشت)", value: distance });

  // ارتفاع‌ها: اگر صفر یا خالی باشند از آیتم‌های نمایشی حذف می‌شوند
  const startAlt = s.startAltitude?.trim() ?? "";
  if (startAlt && statNumber(startAlt) !== 0) rows.push({ label: "ارتفاع شروع", value: startAlt });

  const summitAlt = s.altitude?.trim() ?? "";
  if (summitAlt && statNumber(summitAlt) !== 0) rows.push({ label: "ارتفاع قله", value: summitAlt });

  // داده‌های تازهٔ خود گزارش (تب زمانبندی/جزئیات پنل) — با داده‌های قدیمی سازگار است
  const ownGuide = (r.guide?.name ?? "").trim();
  const summitTime = s.summitTime?.trim() ?? "";
  const water = (r.waterSource ?? "").trim();
  if (summitTime) rows.push({ label: "زمان رسیدن به قله", value: summitTime });
  if (details?.guideName || ownGuide) rows.push({ label: "سرپرست سفر", value: ownGuide || details!.guideName });
  if (details?.startLocation) rows.push({ label: "محل شروع حرکت", value: details.startLocation });
  if (details?.startTime) rows.push({ label: "ساعت شروع پیمایش", value: details.startTime });
  if (details?.endTime) rows.push({ label: "ساعت اتمام برنامه", value: details.endTime });
  // منبع آب در مسیر — اولویت با فیلد خودِ گزارش؛ سپس تشخیص از waypoints مسیر
  rows.push({ label: "منبع آب در مسیر", value: water || details?.spring || "نامشخص" });
  if (r.weather?.trim()) rows.push({ label: "شرایط جوی صعود", value: r.weather });

  return (
    <div className="rounded-3xl border border-line bg-card p-6 shadow-card" aria-label="جزئیات برنامه">
      <h3 className="mb-4 flex items-center gap-2 font-extrabold text-forest-ink">
        <ClipboardList className="size-5 shrink-0 text-sky-brand" aria-hidden="true" />
        جزئیات برنامه
      </h3>
      <dl className="divide-y divide-line text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-smoke">{row.label}</dt>
            <dd className="text-left font-semibold text-forest-ink">{row.value}</dd>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="py-2.5 text-xs text-smoke">جزئیاتی برای این گزارش ثبت نشده است.</p>
        )}
      </dl>
    </div>
  );
}

/* ── گالری تصاویر — کاشی‌های ناهمسان ──────────────────────────
   الگوی چیدمان «۴ تایی» است: هر دور چهار تصویر، شبکهٔ چهارستونی را بدون
   جای خالی پر می‌کند — با هر تعداد عکس (کم یا زیاد) پایدار می‌ماند. */
const GALLERY_SPANS = [
  "col-span-2 row-span-2", // تصویر اول — قهرمانِ گالری
  "md:col-span-2", // تصویر دوم — نوار پهن
  "", // تصویر سوم
  "", // تصویر چهارم
];

function ReportGallery({
  images,
  title,
  onOpen,
}: {
  images: string[];
  title: string;
  onOpen: (index: number) => void;
}) {
  return (
    <section id="gallery" className="scroll-mt-24">
      <ArticleSectionTitle id="report-gallery" icon={Images} meta={`${toFa(images.length)} تصویر از این سفر`}>
        گالری تصاویر
      </ArticleSectionTitle>
      <div className="grid auto-rows-[110px] grid-cols-2 gap-3 sm:auto-rows-[140px] md:auto-rows-[180px] md:grid-cols-4">
        {images.map((url, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onOpen(i)}
            className={cn(
              "group relative overflow-hidden rounded-2xl border border-line bg-sand shadow-card transition-shadow duration-300 hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
              GALLERY_SPANS[i % GALLERY_SPANS.length]
            )}
            aria-label={`بزرگ‌نمایی تصویر ${toFa(i + 1)}`}
          >
            <Image
              src={url}
              alt={`${title} — تصویر ${toFa(i + 1)}`}
              fill
              sizes="(max-width:640px) 50vw, (max-width:1024px) 33vw, 320px"
              className="object-cover transition-transform duration-700 group-hover:scale-110"
            />
            {/* لایهٔ آبی — فقط در نگاه‌کردن ظاهر می‌شود */}
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-lake/0 transition-colors duration-300 group-hover:bg-lake/20"
            />
            {/* نشان بزرگ‌نمایی — در نگاه‌کردن ظاهر می‌شود */}
            <span className="absolute bottom-2.5 left-2.5 grid size-8 place-items-center rounded-full bg-white/85 text-forest-ink opacity-0 transition-opacity duration-300 group-hover:opacity-100">
              <Maximize2 className="size-4" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ── گزارش‌های مرتبط — کارت‌های تمام‌عرض عکس‌محور ───────────── */
function RelatedReports({ items }: { items: Report[] }) {
  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-16 md:px-6" aria-label="گزارش‌های مرتبط">
      <ArticleSectionTitle id="related-reports" icon={FileText}>گزارش‌های مرتبط</ArticleSectionTitle>
      <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3">
        {items.map((rel) => (
          <Link
            key={rel.id}
            href={`/reports/${rel.slug}`}
            className="group relative block h-80 overflow-hidden rounded-3xl shadow-card"
          >
            {rel.cover ? (
              <Image
                src={rel.cover}
                alt={rel.title}
                fill
                sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 380px"
                className="object-cover transition duration-700 group-hover:scale-110"
              />
            ) : (
              <span className="absolute inset-0 bg-forest-dark" aria-hidden="true" />
            )}
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-forest via-forest/30 to-transparent"
            />
            <span className="absolute inset-x-0 bottom-0 p-6">
              <span className="block text-lg font-extrabold leading-8 text-white">{rel.title}</span>
              <span className="mt-1 block text-sm text-white/75">
                {rel.author}
                {rel.dateLabel ? ` · ${rel.dateLabel}` : ""}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ReportDetailView({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["report", slug],
    queryFn: () => fetch(`/api/reports/${slug}`).then((r) => r.json() as Promise<Payload>),
  });
  // سئوی صفحه — مدل مشترک مقالات (contentType=report) + اسکیمای Article
  const rep = data?.report;
  // اسلاگ زندهٔ گزارش — ورود از نشانی قدیمی (ریدایرکت‌شده) → canonical اصلاح می‌شود
  const seoPath = `/reports/${encodePathSegment(rep?.slug ?? slug)}`;
  useSeoMeta({
    type: "report",
    seo: (data as { seo?: SeoData | null } | undefined)?.seo,
    title: rep?.title || slug,
    description: rep?.subtitle || rep?.excerpt || "",
    image: rep?.cover,
    path: seoPath,
    breadcrumbTrail: rep
      ? [
          { name: "خانه", url: "/" },
          { name: "گزارش سفرها", url: "/reports" },
          { name: rep.title, url: seoPath },
        ]
      : undefined,
    schema: rep ? { kind: "article", datePublished: rep.dateISO || undefined, authorName: rep.author } : undefined,
  });
  // نشانی قدیمی در نوار آدرس → جایگزینی بی‌صدا با نشانی نهایی
  useEffect(() => {
    if (rep && decodePathSegment(slug) !== rep.slug) navigate(seoPath, { replace: true });
  }, [rep, slug, seoPath]);
  const recordReportRead = useReading((s) => s.recordReport);
  const user = useUi((s) => s.user);
  const session = useAuth((st) => st.user);
  useEditWindowTicker();
  const requireAuth = useUi((s) => s.requireAuth);

  // Track the read for the «راوی ارتفاعات» achievement (slug only, once per visit).
  useEffect(() => {
    if (data?.report) recordReportRead(data.report.slug);
  }, [data, recordReportRead]);

  const [lightbox, setLightbox] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-4 px-4 py-16">
        <div className="h-8 w-2/3 rounded skeleton-fa" />
        <div className="aspect-[16/7] rounded-2xl skeleton-fa" />
        <div className="h-40 rounded-2xl skeleton-fa" />
      </div>
    );
  }
  if (!data?.report) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-24 text-center">
        <h1 className="text-2xl text-forest-ink">گزارش یافت نشد</h1>
        <a href="/reports" className="mt-4 inline-block text-forest-ink underline underline-offset-4">
          بازگشت به گزارش‌ها
        </a>
      </div>
    );
  }

  const r = data.report;
  // عکس و نقش گروهیِ نویسنده از پروفایل اعضا می‌آید (تازه‌تر از مقدار ذخیره‌شده در گزارش)
  const authorAvatar = r.authorAvatar ?? "";
  const authorRole = r.authorTeamRole || r.authorRole;
  // لوکیشن سرصفحه: استان، شهر/منطقه؛ گزارش‌های قدیمیِ بدون لوکیشن → نام برنامه/قلهٔ مرتبط (مثل کارت‌ها)
  const location = [r.province, r.cityRegion].filter(Boolean).join("، ") || r.programTitle;
  // مدت سفر از فیلدهای روز/شب (مثل برنامه‌ها)؛ گزارش‌های قدیمی → برچسب قبلی
  const durationFull =
    r.durationDays > 0
      ? r.nights > 0
        ? `${toFa(r.durationDays)} روز و ${toFa(r.nights)} شب`
        : `${toFa(r.durationDays)} روز`
      : r.durationLabel || "—";
  const durationShort = r.durationDays > 0 ? `${toFa(r.durationDays)} روز` : r.durationLabel || "—";

  const submitComment = async (e?: React.MouseEvent) => {
    if (e && !requireAuth(e, "ثبت دیدگاه")) return;
    // نام مؤثر — فیلد نام برای کاربر لاگین‌شده فقط‌خواندنی است و نام حساب را
    // نمایش می‌دهد؛ state فقط وقتی پر می‌شود که کاربر چیزی تایپ کرده باشد.
    const finalName = name.trim() || user?.name?.trim() || "";
    if (!finalName || body.trim().length < 5) {
      toast.error("نام و متن دیدگاه (حداقل ۵ نویسه) را وارد کنید.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch(`/api/reports/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: finalName, body }),
      });
      const out = await res.json();
      if (out.ok) {
        toast.success("دیدگاه شما ثبت شد؛ پس از تایید مدیر نمایش داده می‌شود.");
        setName("");
        setBody("");
        qc.invalidateQueries({ queryKey: ["report", slug] });
      } else {
        toast.error(out.error ?? "ثبت دیدگاه انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setSending(false);
    }
  };

  const lightboxPhotos: GalleryPhoto[] = r.images.map((url, i) => ({
    id: `lb-${i}`,
    url,
    title: `${r.title} — تصویر ${toFa(i + 1)}`,
    dateLabel: r.dateLabel,
    location: r.programTitle,
    peak: r.programTitle,
    photographer: r.author,
    category: "",
    tall: false,
  }));

  return (
    <div className="animate-in-fa">
      {/* ── هیرو ── */}
      <ReportHero report={r} location={location} durationFull={durationFull} />

      {/* ── کارت شناور: آمار + نویسنده و پیوندهای بخش‌ها ── */}
      <div className="relative z-20 mx-auto -mt-28 max-w-[1200px] px-4 md:-mt-44 md:px-6">
        <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-float">
          <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
            <ReportStatTile icon={MountainSnow} value={r.stats.altitude || "—"} label="ارتفاع قله" />
            <ReportStatTile icon={Footprints} value={r.stats.distance || "—"} label="مسافت پیمایش" />
            <ReportStatTile icon={Clock} value={durationShort} label="مدت برنامه" />
            <ReportStatTile icon={Gauge} value={r.difficulty || "—"} label="درجه سختی" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sand/50 px-5 py-4">
            {/* نویسنده — عکس و نام واقعیِ عضو سایت */}
            <div className="flex min-w-0 items-center gap-3">
              <InitialsAvatar name={r.author} size={40} src={authorAvatar} />
              <div className="min-w-0 text-sm">
                <div className="text-xs text-smoke">نویسنده</div>
                <div className="truncate font-bold text-forest-ink">{r.author}</div>
              </div>
            </div>

            {/* پیوندهای بخش‌های همین گزارش */}
            <nav className="flex flex-wrap gap-2" aria-label="بخش‌های گزارش">
              <a
                href="#story"
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-sm font-medium text-forest-ink transition-colors hover:border-lake hover:text-lake"
              >
                <FileText className="size-4" aria-hidden="true" />
                گزارش سفر
              </a>
              {r.images.length > 0 ? (
                <a
                  href="#gallery"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-sm font-medium text-forest-ink transition-colors hover:border-lake hover:text-lake"
                >
                  <Images className="size-4" aria-hidden="true" />
                  گالری تصاویر
                </a>
              ) : null}
              {r.trackSlug ? (
                <a
                  href="#map"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-sm font-medium text-forest-ink transition-colors hover:border-lake hover:text-lake"
                >
                  <Map className="size-4" aria-hidden="true" />
                  مسیریابی نقشه
                </a>
              ) : null}
            </nav>
          </div>
        </div>
      </div>

      {/* ── بدنه: روایت + ستون کناری ── */}
      <div className="mx-auto max-w-[1200px] px-4 py-10 md:px-6 md:py-14">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* ستون اصلی */}
          <div className="min-w-0 space-y-12">
            {/* باکس سفیدِ روایت — تیتر بیرون از باکس، متن داخل کارت */}
            <section id="story" className="scroll-mt-24">
              <ArticleSectionTitle id="report-story" icon={FileText}>
                گزارش سفر
              </ArticleSectionTitle>
              <article className="w-full rounded-3xl border border-line bg-card p-6 shadow-card md:p-10">
                <div className="article-story-scope">
                  <RichHtml
                    html={r.content}
                    className="text-[15px] leading-8 text-ink/90"
                    plainClassName="space-y-5 text-[15px] leading-8 text-ink/90"
                  />
                </div>
              </article>
            </section>

            {/* گالری تصاویر */}
            {r.images.length > 0 ? (
              <ReportGallery images={r.images} title={r.title} onOpen={setLightbox} />
            ) : null}

            {/* مسیر ثبت‌شدهٔ گزارش — Track واقعی GPX/KML مرتبط با این گزارش */}
            {r.trackSlug ? <ReportRealTrack trackSlug={r.trackSlug} /> : null}

            {/* نویسنده + بازخورد — کنار هم */}
            <div className="grid gap-6 md:grid-cols-2">
              <AuthorCard name={r.author} role={authorRole} avatar={authorAvatar} />
              <FeedbackBox key={r.slug} kind="report" slug={r.slug} title="آیا این گزارش مفید بود؟" />
            </div>

            {/* دیدگاه‌ها */}
            <section id="comments" className="scroll-mt-24 space-y-4">
              <ArticleSectionTitle id="report-comments" icon={MessagesSquare} meta={`${toFa(data.comments.length)} دیدگاه ثبت‌شده`}>
                دیدگاه‌ها
              </ArticleSectionTitle>
              <div className="space-y-3">
                {data.comments.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-line bg-card p-6 text-center text-sm text-smoke">
                    هنوز دیدگاهی ثبت نشده؛ نخستین نفر باشید.
                  </p>
                )}
                {data.comments.map((c) => (
                  <div key={c.id} className="flex gap-3 rounded-2xl border border-line bg-card p-4 shadow-card">
                    <InitialsAvatar name={c.name} size={40} src={c.avatar} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <b className="text-sm">{c.name}</b>
                        <span className="text-xs text-smoke">{c.dateLabel}</span>
                        <OwnCommentActions
                          comment={c}
                          className="ms-auto"
                          onEdited={(id, body, dateLabel) =>
                            qc.setQueryData<Payload>(["report", slug], (old) =>
                              old
                                ? { ...old, comments: old.comments.map((x) => (x.id === id ? { ...x, body, dateLabel } : x)) }
                                : old
                            )
                          }
                          onDeleted={(id) =>
                            qc.setQueryData<Payload>(["report", slug], (old) =>
                              old ? { ...old, comments: old.comments.filter((x) => x.id !== id) } : old
                            )
                          }
                        />
                      </div>
                      <p className="mt-1 text-sm leading-7 text-ink/85">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
                <h3 className="mb-3 flex items-center gap-2 font-bold text-forest-ink">
                  <MessageCircle className="size-4.5 shrink-0 text-sky-brand" aria-hidden="true" />
                  دیدگاه خود را بنویسید...
                </h3>
                {user ? (
                  <div className="grid gap-3 sm:grid-cols-[260px_1fr]">
                    <div className="flex items-center gap-2">
                      {/* عکس پروفایل کنار نام کاربر — عین کارت دیدگاه‌ها */}
                      <InitialsAvatar name={user.name} size={40} src={session?.avatar} />
                      <Input
                        value={name || user.name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="نام شما"
                        className="h-11 min-w-0 flex-1 bg-sand/60"
                        aria-label="نام شما"
                        aria-disabled="true"
                        readOnly
                        tabIndex={-1}
                      />
                    </div>
                    <div className="flex items-start gap-2">
                      <Textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="متن دیدگاه…"
                        className="min-h-11 resize-none overflow-y-auto py-2.5"
                        aria-label="متن دیدگاه"
                      />
                      <Button
                        onClick={(e) => submitComment(e)}
                        disabled={sending}
                        className="h-11 shrink-0 bg-forest px-5 hover:bg-forest-deep"
                        aria-label="ارسال دیدگاه"
                      >
                        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={(e) => requireAuth(e, "ثبت دیدگاه")}
                    className="w-full cursor-pointer rounded-xl border border-dashed border-forest/35 bg-forest-tint/50 p-4 text-center text-sm font-bold text-forest-ink transition-colors hover:bg-forest-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                  >
                    برای ثبت دیدگاه، ابتدا وارد حساب خود شوید
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* ── ستون کناری: جزئیات برنامه + اشتراک‌گذاری ── */}
          <aside className="space-y-6 lg:sticky lg:top-36 print:hidden">
            <ProgramDetails report={r} details={data.details ?? null} />
            <ShareBox
              title={r.title}
              text={`${r.title} | گروه کوهنوردی آلپ نوردان تهران`}
            />
          </aside>
        </div>
      </div>

      {/* ── گزارش‌های مرتبط ── */}
      <RelatedReports items={data.related} />

      <Lightbox photos={lightboxPhotos} index={lightbox} onClose={() => setLightbox(null)} onIndexChange={setLightbox} />
    </div>
  );
}
