"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import { Footprints, Mountain, MountainSnow, Clock, CalendarDays, MapPin, Tent, FileText, Images, Map, Share2, Send, Loader2, Star } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { InitialsAvatar, DifficultyBadge } from "@/components/site/ui-bits";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { Lightbox } from "@/components/site/lightbox";
import { RichHtml } from "@/components/site/rich-html";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { faNumber, faDateParts, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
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
    <section id="map" className="mt-12 scroll-mt-24" aria-labelledby="report-track">
      <h2 id="report-track" className="mb-5 text-2xl font-extrabold text-forest-ink">مسیریابی نقشه</h2>
      <TrackView track={data.track} size="compact" />
    </section>
  );
}

/* ── امتیازدهی به گزارش — همان الگوی امتیاز برنامه‌ها؛ gated با requireAuth ── */
function ReportRating({ slug, avg: avgProp }: { slug: string; avg: number }) {
  const { user, authHydrated, requireAuth } = useUi();
  const qc = useQueryClient();
  const [hover, setHover] = useState(0);
  const [pending, setPending] = useState<number | null>(null);

  const cacheKey = ["ratings", "report", slug, user?.name ?? null] as const;
  const { data } = useQuery({
    queryKey: cacheKey,
    queryFn: () =>
      fetch(`/api/ratings?kind=report&slug=${encodeURIComponent(slug)}`).then(
        (r) => r.json() as Promise<{ avg: number; count: number; myRating: number }>
      ),
    enabled: authHydrated,
    staleTime: 30_000,
  });

  const avg = data?.avg ?? avgProp;
  const count = data?.count ?? 0;
  const myRating = data?.myRating ?? 0;

  const rate = (e: React.MouseEvent, value: number) => {
    if (!requireAuth(e, "امتیاز به گزارش")) return;
    setPending(value); // optimistic fill
    // هویت رأی‌دهنده از نشست سرور خوانده می‌شود — بدنه user ندارد
    fetch("/api/ratings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "report", slug, value }),
    })
      .then((r) => r.json() as Promise<{ ok: boolean; avg: number; count: number; myRating: number; error?: string }>)
      .then((d) => {
        if (d.ok) {
          toast.success("امتیاز شما ثبت شد.");
          qc.setQueryData(cacheKey, { avg: d.avg, count: d.count, myRating: d.myRating });
          // میانگین روی کارت‌های گزارش (خانه/آرشیو/مرتبط) هم به‌روز شود
          qc.invalidateQueries({ queryKey: ["reports"] });
        } else {
          toast.error(d.error ?? "ثبت امتیاز انجام نشد.");
        }
      })
      .catch(() => toast.error("ارتباط با سرور برقرار نشد."))
      .finally(() => setPending(null));
  };

  const baseline = (pending ?? myRating) || Math.round(avg);
  const display = hover || baseline;

  return (
    <div className="bg-card rounded-2xl border border-line shadow-card p-5" aria-label="امتیاز به گزارش">
      <h3 className="font-bold text-forest-ink mb-3 flex items-center gap-2">
        <Star className="size-5" aria-hidden="true" />
        به این گزارش امتیاز بدهید
      </h3>
      <div className="flex items-center gap-0.5" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            onMouseEnter={() => setHover(v)}
            onFocus={() => setHover(v)}
            onBlur={() => setHover(0)}
            onClick={(e) => rate(e, v)}
            aria-label={`ثبت امتیاز ${toFa(v)} از ۵`}
            className="p-0.5 rounded transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-forest"
          >
            <Star
              aria-hidden="true"
              className={cn("size-7 transition-colors", v <= display ? "fill-sun text-sun" : "fill-line/50 text-line")}
            />
          </button>
        ))}
      </div>
      <p className="text-[13px] text-smoke mt-3 leading-6">
        میانگین امتیاز <b className="text-ink tabular-fa">{faNumber(avg)}</b> از ۵ ({toFa(count)} رأی)
        {myRating > 0 && <span className="block text-[12px] mt-0.5">امتیاز شما: {toFa(myRating)}</span>}
      </p>
    </div>
  );
}

/* ── باکس «جزئیات برنامه» — مثل باکس «هزینه ثبت‌نام» صفحهٔ برنامه ── */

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
    <div className="bg-card rounded-2xl border border-line shadow-card p-5" aria-label="جزئیات برنامه">
      <h3 className="text-lg font-bold text-forest-ink">جزئیات برنامه</h3>
      {/* متن و جداکنندهٔ بین سطرها — مثل نوارِ زیرِ هدر («گزارش سفر | گالری تصاویر | …») */}
      <div className="mt-3.5 divide-y divide-line text-xs text-smoke">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 py-2">
            <span className="text-smoke">{row.label}</span>
            <span className="font-medium text-smoke text-left">{row.value}</span>
          </div>
        ))}
        {rows.length === 0 && <p className="text-smoke text-xs py-2">جزئیاتی برای این گزارش ثبت نشده است.</p>}
      </div>
    </div>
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
      <div className="mx-auto max-w-[1200px] px-4 py-16 space-y-4">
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
        <a href="/reports" className="text-forest-ink underline underline-offset-4 mt-4 inline-block">بازگشت به گزارش‌ها</a>
      </div>
    );
  }

  const r = data.report;
  // عکس و نقش گروهیِ نویسنده از پروفایل اعضا می‌آید (تازه‌تر از مقدار ذخیره‌شده در گزارش)
  const authorAvatar = r.authorAvatar ?? "";
  const authorRole = r.authorTeamRole || r.authorRole;
  // لوکیشن سرصفحه: استان، شهر/منطقه؛ گزارش‌های قدیمیِ بدون لوکیشن → نام برنامه/قلهٔ مرتبط (مثل کارت‌ها)
  const location = [r.province, r.cityRegion].filter(Boolean).join("، ") || r.programTitle;
  const isNature = (r.type ?? "").includes("طبیعت");
  // مدت سفر از فیلدهای روز/شب (مثل برنامه‌ها)؛ گزارش‌های قدیمی → برچسب قبلی
  const durationFull =
    r.durationDays > 0
      ? r.nights > 0
        ? `${toFa(r.durationDays)} روز و ${toFa(r.nights)} شب`
        : `${toFa(r.durationDays)} روز`
      : r.durationLabel || "—";
  const durationShort = r.durationDays > 0 ? `${toFa(r.durationDays)} روز` : r.durationLabel || "—";

  // اشتراک‌گذاری گزارش — Web Share، وگرنه کپی پیوند
  const share = async () => {
    const url = window.location.href;
    try {
      if (typeof navigator !== "undefined" && "share" in navigator) {
        await navigator.share({ title: r.title, text: r.subtitle || r.title, url });
        return;
      }
    } catch (e) {
      if ((e as { name?: string } | null)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("پیوند گزارش کپی شد.");
    } catch {
      toast.error("کپی پیوند انجام نشد.");
    }
  };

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
      {/* breadcrumb بالای هیرو — عین نمونه */}
      <PageBreadcrumb items={[HOME_CRUMB, { label: "گزارش‌ها", href: "/reports" }, { label: r.title }]} />

      {/* HERO — کاور گزارش تمام‌عرض با لایهٔ تیرهٔ یکدست (نه گرادیانت) تا لوکیشن محو نشود.
          ارتفاع هیرو مثل هدرِ صفحهٔ برنامه: ۲۶۴px */}
      <section className="relative min-h-[264px] overflow-hidden bg-forest-deep">
        {r.cover ? (
          <Image src={r.cover} alt={r.title} fill priority className="object-cover object-[center_48%]" sizes="100vw" />
        ) : null}
        <div className="absolute inset-0 bg-ink/60" aria-hidden="true" />
        <div className="relative mx-auto flex min-h-[264px] w-full max-w-[1200px] flex-col justify-end px-4 md:px-6 pb-6 md:pb-8 pt-4">
          {/* بج‌ها: سختی | مدت | دسته‌بندی */}
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={r.difficulty} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold h-6 text-[#1a1a1a]">
              <Clock className="size-3.5" aria-hidden="true" />
              {durationFull}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold h-6 text-[#1a1a1a]">
              {isNature ? (
                <Tent className="size-3.5" aria-hidden="true" />
              ) : (
                <Mountain className="size-3.5" aria-hidden="true" />
              )}
              {r.type ?? "کوهنوردی"}
            </span>
          </div>
          <h1 className="mt-2 text-[30px] md:text-[44px] font-extrabold leading-[1.3] text-white drop-shadow-md">
            {r.title}
          </h1>
          {r.subtitle ? (
            /* زیرعنوان گزارش — کمی پررنگ‌تر از متن‌های ۹۰٪ (لوکیشن/فراداده‌ها)
               تا خاکستریِ کم‌رنگ دیده نشود؛ برای همهٔ صفحات گزارش‌ها یکسان است */
            <p className="mt-1 text-sm md:text-[15px] leading-8 text-white/95">{r.subtitle}</p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-white/90">
              {/* لوکیشن کنار تاریخ و مدت سفر */}
              {location && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="size-4 text-sun" aria-hidden="true" />
                  {location}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-4 text-sun" aria-hidden="true" />
                {r.dateLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4 text-sun" aria-hidden="true" />
                {durationFull}
              </span>
            </div>
            <button
              onClick={share}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 h-9 text-[13px] font-bold text-white hover:bg-white/20 transition-colors"
            >
              <Share2 className="size-4" aria-hidden="true" />
              اشتراک‌گذاری
            </button>
          </div>
        </div>
      </section>

      {/* نوار سفید زیر هیرو — عین نمونه؛ گالری/نقشه فقط وقتی هست که داده داشته باشند */}
      <nav aria-label="بخش‌های گزارش" className="border-b border-line bg-card">
        <div className="mx-auto flex h-[60px] md:h-[68px] max-w-[1200px] items-center gap-6 md:gap-8 overflow-x-auto px-4 md:px-6 text-xs whitespace-nowrap">
          <a href="#story" className="inline-flex items-center gap-2 text-smoke hover:text-forest-ink transition-colors">
            <FileText className="size-4" aria-hidden="true" />
            گزارش سفر
          </a>
          {r.images.length > 0 && (
            <a href="#gallery" className="inline-flex items-center gap-2 text-smoke hover:text-forest-ink transition-colors">
              <Images className="size-4" aria-hidden="true" />
              گالری تصاویر
            </a>
          )}
          {r.trackSlug ? (
            <a href="#map" className="inline-flex items-center gap-2 text-smoke hover:text-forest-ink transition-colors">
              <Map className="size-4" aria-hidden="true" />
              مسیریابی نقشه
            </a>
          ) : null}
        </div>
      </nav>

      {/* Body — دو ستون: روایت (مثل عرض متن در صفحهٔ برنامه) + ستون شناورِ جزئیات */}
      <div id="story" className="mx-auto max-w-[1200px] px-4 md:px-6 mt-10 scroll-mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 items-start">
          {/* ── ستون اصلی: روایت، آمار، گالری، نقشه، دیدگاه‌ها ── */}
          <div className="min-w-0">
            <div className="bg-card rounded-2xl border border-line p-5 flex items-center gap-3 mb-8">
              {/* عکس پروفایل کاربر (اگر در پروفایل اعضا ثبت شده باشد) — وگرنه حروف اول نام */}
              {authorAvatar ? (
                <img
                  src={authorAvatar}
                  alt={`عکس پروفایل ${r.author}`}
                  className="size-[52px] rounded-full object-cover ring-3 ring-forest/30 ring-offset-2 ring-offset-cream shrink-0"
                />
              ) : (
                <InitialsAvatar name={r.author} size={52} ring />
              )}
              <div className="text-right">
                <div className="text-xs text-smoke">نویسنده:</div>
                <div className="font-bold">{r.author}</div>
                {authorRole && <div className="text-xs text-forest-ink">{authorRole}</div>}
              </div>
            </div>

            <RichHtml
              html={r.content}
              className="text-right text-[13px] md:text-sm leading-[2.5] text-smoke"
              plainClassName="space-y-5 text-right text-[13px] md:text-sm leading-[2.5] text-smoke"
            />

            {/* آمار کلیدی — عین نمونه: آخر روایت، قبل گالری */}
            <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { Icon: MountainSnow, v: r.stats.altitude || "—", label: "ارتفاع قله" },
                { Icon: Footprints, v: r.stats.distance || "—", label: "مسافت پیمایش" },
                { Icon: Clock, v: durationShort, label: "مدت برنامه" },
                { Icon: Mountain, v: r.difficulty, label: "درجه سختی" },
              ].map(({ Icon, v, label }) => (
                <div key={label} className="bg-card rounded-2xl border border-line shadow-card p-5 text-center">
                  <Icon className="size-6 text-forest-ink mx-auto" aria-hidden="true" />
                  <div className="font-display font-extrabold text-2xl text-forest-ink mt-2 pt-1">{v}</div>
                  <div className="text-sm text-smoke mt-1">{label}</div>
                </div>
              ))}
            </div>

            {r.images.length > 0 && (
              <>
                <h2 id="gallery" className="text-2xl font-extrabold text-forest-ink mt-12 mb-5 scroll-mt-24">گالری تصاویر</h2>
                <div className="masonry-fa">
                  {r.images.map((url, i) => (
                    <button
                      key={i}
                      onClick={() => setLightbox(i)}
                      className="relative w-full rounded-xl overflow-hidden group"
                      style={{ height: 200 + ((i * 67) % 140) }}
                      aria-label={`بزرگ‌نمایی تصویر ${toFa(i + 1)}`}
                    >
                      <Image src={url} alt={`${r.title} ${toFa(i + 1)}`} fill sizes="(max-width:768px) 50vw, 260px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* مسیر ثبت‌شده گزارش — Track واقعی GPX/KML مرتبط با این گزارش */}
            {r.trackSlug ? <ReportRealTrack trackSlug={r.trackSlug} /> : null}

            {/* Comments */}
            <div className="mt-12">
              <h2 className="text-2xl font-extrabold text-forest-ink mb-5">دیدگاه‌ها ({toFa(data.comments.length)})</h2>
              <div className="space-y-3 mb-6">
                {data.comments.length === 0 && (
                  <p className="text-smoke text-sm bg-card border border-dashed border-line rounded-xl p-5 text-center">
                    هنوز دیدگاهی ثبت نشده؛ نخستین نفر باشید.
                  </p>
                )}
                {data.comments.map((c) => (
                  <div key={c.id} className="bg-card rounded-xl border border-line p-4 flex gap-3">
                    <InitialsAvatar name={c.name} size={40} src={c.avatar} />
                    <div className="flex-1">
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
                      <p className="text-sm leading-7 mt-1 text-ink/85">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="bg-card rounded-2xl border border-line p-5">
                <h3 className="font-bold mb-3">دیدگاه خود را بنویسید...</h3>
                {user ? (
                  <div className="grid sm:grid-cols-[260px_1fr] gap-3">
                    <div className="flex items-center gap-2">
                      {/* عکس پروفایل کنار نام کاربر — عین کارت دیدگاه‌ها */}
                      <InitialsAvatar name={user.name} size={40} src={session?.avatar} />
                      <Input value={name || user.name} onChange={(e) => setName(e.target.value)} placeholder="نام شما" className="h-11 bg-sand/60 flex-1 min-w-0" aria-label="نام شما" aria-disabled="true" readOnly tabIndex={-1} />
                    </div>
                    <div className="flex gap-2">
                      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="متن دیدگاه…" className="min-h-11 h-11 py-2.5 resize-none" aria-label="متن دیدگاه" />
                      <Button onClick={(e) => submitComment(e)} disabled={sending} className="h-11 px-5 bg-forest hover:bg-forest-deep shrink-0" aria-label="ارسال دیدگاه">
                        {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={(e) => requireAuth(e, "ثبت دیدگاه")}
                    className="w-full rounded-xl border border-dashed border-forest/35 bg-forest-tint/50 hover:bg-forest-tint transition-colors p-4 text-center text-sm font-bold text-forest-ink"
                  >
                    برای ثبت دیدگاه، ابتدا وارد حساب خود شوید
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ── ستون شناور: «جزئیات برنامه» + امتیازدهی ── */}
          <aside className="space-y-6 lg:sticky lg:top-36 print:hidden">
            <ProgramDetails report={r} details={data.details ?? null} />
            {/* امتیاز به این گزارش — auth-gated interactive rating */}
            <ReportRating slug={r.slug} avg={r.rating} />
          </aside>
        </div>
      </div>

      {/* Related — خارج از سکشنِ بالا */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 mt-12">
        <h2 className="text-2xl font-extrabold text-forest-ink mb-5">گزارش‌های مرتبط</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {data.related.map((rel) => (
            <a key={rel.id} href={`/reports/${rel.slug}`} className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all hover:-translate-y-1">
              <div className="relative aspect-[16/9] overflow-hidden">
                <Image src={rel.cover} alt={rel.title} fill sizes="380px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
              </div>
              <div className="p-4">
                <h3 className="font-bold text-[15px] leading-7 line-clamp-2 group-hover:text-forest-ink transition-colors">{rel.title}</h3>
                <p className="text-xs text-smoke mt-2">{rel.author} · {rel.dateLabel}</p>
              </div>
            </a>
          ))}
        </div>
      </div>

      <Lightbox photos={lightboxPhotos} index={lightbox} onClose={() => setLightbox(null)} onIndexChange={setLightbox} />
    </div>
  );
}
