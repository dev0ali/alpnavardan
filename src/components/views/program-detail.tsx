"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import {
  CalendarDays, Clock3, Mountain, MapPin, Check, X,
  Send, MessageCircle, FileCheck2, Copy, Landmark, Car, Plus, Trash2, Lock,
  Loader2, CircleCheck, BadgeCheck,
  TriangleAlert, BellRing, Tag, Hourglass,
  Route, TrendingUp, Users, Gauge, Map, Backpack,
  UtensilsCrossed, CircleHelp, ShieldAlert, Pencil,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge, CardSkeleton } from "@/components/site/ui-bits";
import { WeatherSection } from "@/components/site/weather-panel";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { AppLink as Link } from "@/components/site/app-link";
import { programFallbackImage } from "@/components/site/cards";
import { ReportGridCard } from "@/components/site/report-cards";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { RichHtml } from "@/components/site/rich-html";
import { ShareBox } from "@/components/site/share-box";
import { Countdown } from "@/components/site/countdown";
import { UnderHeroBox, type UnderHeroStat } from "@/components/site/under-hero";
import { SectionCard, SectionHead, SideCard } from "@/components/site/section-card";
import { PageHero } from "./view-helpers";
import { faNumber, faPrice, toFa, isValidPhone, isValidEmail, normalizeDigits, faDateParts, faWeekdayDate, faRangeLabel, isHardDifficulty, difficultyColor } from "@/lib/fa";
import { hasDeparturePassed, isProgramEnded, DEPARTURE_TIME_TBD, tripEndDayISO } from "@/lib/status";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { useSettings } from "@/lib/use-settings";
import { staticPageSlug } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import type { Program, Report } from "@/lib/types";
import { useSeoMeta } from "@/lib/use-seo-meta";
import { navigate } from "@/hooks/use-hash-route";
import { decodePathSegment, encodePathSegment } from "@/lib/slug";
import { type SeoData } from "@/lib/seo";

interface DetailPayload {
  program: Program;
  similar: Program[];
  seo?: SeoData | null;
}

/** آیا کاربر واردشده قبلاً در این برنامه ثبت‌نام فعال (غیرلغوشده) دارد؟ */
function useAlreadyBooked(slug: string): boolean {
  const { user } = useUi();
  const { data } = useQuery({
    queryKey: ["bookings", user?.phone],
    queryFn: () =>
      fetch(`/api/bookings?phone=${encodeURIComponent(user?.phone ?? "")}`).then(
        (r) => r.json() as Promise<{ items: { programSlug: string; status?: string }[] }>
      ),
    enabled: !!user,
  });
  return !!data?.items?.some((b) => b.programSlug === slug && b.status !== "لغوشده");
}

/** برچسب شب‌های اقامت در جدول عمومی (هم‌خوان با پنل ادمین) */
const NIGHT_LABELS_FA = ["شب اول", "شب دوم", "شب سوم", "شب چهارم", "شب پنجم", "شب ششم", "شب هفتم", "شب هشتم"];
function nightLabelFa(i: number): string {
  return NIGHT_LABELS_FA[i] ?? `شب ${toFa(i + 1)}`;
}
/** نمایش سازگار داده‌های قدیمی (سوییچ‌های صبحانه/ناهار/شام) در ستون خدمات */
function legacyMealServices(m: { breakfast?: boolean; lunch?: boolean; dinner?: boolean }): string {
  const parts: string[] = [];
  if (m.breakfast) parts.push("صبحانه");
  if (m.lunch) parts.push("ناهار");
  if (m.dinner) parts.push("شام");
  return parts.join("، ");
}

/* ── گزارش‌های سفرهای مرتبط (B4) — matched by peak name ── */
function RelatedReports({ peakName }: { peakName: string }) {
  const hasPeak = peakName.trim() !== "";
  const { data } = useQuery({
    queryKey: ["reports", "peak", peakName],
    queryFn: () =>
      fetch(`/api/reports?peak=${encodeURIComponent(peakName)}`).then((r) => r.json() as Promise<{ items: Report[] }>),
    enabled: hasPeak,
  });
  if (!hasPeak) return null;
  const items = (data?.items ?? []).slice(0, 3);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="related-reports">
      {/* آیکون قلم — هم‌رنگ و هم‌سبک آیکون‌های سایر تیترهای صفحه (خواستهٔ کاربر) */}
      <SectionHead id="related-reports" icon={Pencil} title="گزارش سفرهای مرتبط با این قله" />
      {/* همان کارت گزارش صفحهٔ فهرست گزارش‌ها (خواستهٔ کاربر) */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((r) => (
          <ReportGridCard key={r.slug} report={r} />
        ))}
      </div>
      <Link href="/reports" className="inline-flex items-center gap-1.5 text-sm font-bold text-forest-ink mt-4 hover:underline underline-offset-4">
        مشاهده همهٔ گزارش سفرها
        <span aria-hidden="true">←</span>
      </Link>
    </section>
  );
}

/* ── کارت فشردهٔ «برنامه‌های پیشنهادی» — کامپوننت مخصوص همین صفحه و جدا از
      کارت افقی مشترک تقویم/علاقه‌مندی‌ها (خواستهٔ کاربر: تغییر این کارت به آن‌ها
      سرایت نکند): نوار رنگی سختی + عکس + فقط چیپ وضعیت (بدون بج تاریخ) +
      عنوان با فونت کوچک‌تر — بدون ردیف مشخصات زیر عنوان. ── */

/** وضعیت → رنگ نقطهٔ چیپ وضعیت (متن خنثی برای کنتراست) */
const SUGGESTED_STATUS_DOT: Record<string, string> = {
  "در حال ثبت\u200cنام": "bg-ok",
  "تکمیل ظرفیت": "bg-bad",
  "در حال اجرا": "bg-lake",
  "پایان یافته": "bg-smoke",
  "لغو شده": "bg-bad",
};

function SuggestedProgramCard({ program: p }: { program: Program }) {
  const ended = (faDateParts(p.startISO)?.past ?? false) || isProgramEnded(p) || p.status === "پایان یافته";
  const color = difficultyColor(p.difficulty);
  return (
    <Link
      href={`/programs/${p.slug}`}
      className={cn(
        "group relative flex overflow-hidden rounded-xl border border-line bg-card transition-all duration-200 hover:border-forest/35 hover:shadow-card",
        ended && "opacity-70",
      )}
    >
      {/* نوار رنگی سختی در ابتدای کارت */}
      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 z-10 w-[3px]", color.dot)} />

      <div className="relative w-[68px] shrink-0 self-stretch overflow-hidden sm:w-28">
        <Image
          src={p.image || programFallbackImage(p.slug)}
          alt={p.title}
          fill
          sizes="112px"
          className={cn(
            "object-cover transition-transform duration-500 group-hover:scale-105",
            ended && "grayscale",
          )}
        />
        <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-l from-transparent to-black/15" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 p-2.5 sm:p-3">
        {/* فقط لیبل وضعیت — بج تاریخ حذف شده (خواستهٔ کاربر) */}
        {ended ? (
          <span className="inline-flex w-fit items-center gap-0.5 rounded-full border border-line bg-ink/[0.06] px-1.5 py-0.5 text-[9px] font-bold text-smoke">
            اتمام
          </span>
        ) : (
          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-line bg-card px-1.5 py-0.5 text-[9px] font-bold text-ink/70">
            <span className={cn("size-1.5 rounded-full", SUGGESTED_STATUS_DOT[p.status] ?? "bg-smoke")} />
            {p.status}
          </span>
        )}

        {/* عنوان — فونت کوچک‌تر از کارت مشترک (خواستهٔ کاربر)؛ ردیف مشخصات زیر عنوان حذف شده */}
        <h4 className="line-clamp-2 text-[12px] font-bold leading-snug transition-colors group-hover:text-forest-ink sm:text-[12.5px]">
          {p.title}
        </h4>
      </div>
    </Link>
  );
}

export function ProgramDetailView({ slug }: { slug: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["program", slug],
    queryFn: () => fetch(`/api/programs/${slug}`).then((r) => r.json() as Promise<DetailPayload>),
  });
  // سئوی صفحه — WebPage + Event (فقط با اطلاعات رویداد واقعی) در ناوبری درون‌برنامه‌ای
  const prog = data?.program;
  // اسلاگ زندهٔ برنامه — ورود از نشانی قدیمی (ریدایرکت‌شده) → canonical اصلاح می‌شود
  const seoPath = `/programs/${encodePathSegment(prog?.slug ?? slug)}`;
  useSeoMeta({
    type: "program",
    seo: data?.seo,
    title: prog?.title || slug,
    description: prog?.summary || "",
    image: prog?.image,
    path: seoPath,
    breadcrumbTrail: prog
      ? [
          { name: "خانه", url: "/" },
          { name: "برنامه‌ها", url: "/programs" },
          { name: prog.title, url: seoPath },
        ]
      : undefined,
    schema: prog
      ? {
          kind: "program",
          startDate: prog.startISO,
          endDate: prog.endISO || undefined,
          status: prog.status,
          province: prog.province,
          cityRegion: prog.cityRegion,
        }
      : undefined,
  });
  // نشانی قدیمی در نوار آدرس → جایگزینی بی‌صدا با نشانی نهایی
  useEffect(() => {
    if (prog && decodePathSegment(slug) !== prog.slug) navigate(seoPath, { replace: true });
  }, [prog, slug, seoPath]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-10">
        <div className="aspect-[21/8] rounded-2xl skeleton-fa" />
        <div className="mt-8"><CardSkeleton /></div>
      </div>
    );
  }
  if (isError || !data?.program) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-24 text-center">
        <h1 className="text-2xl text-forest-ink">برنامه یافت نشد</h1>
        <a href="/programs" className="text-forest-ink underline underline-offset-4 mt-4 inline-block">
          بازگشت به فهرست برنامه‌ها
        </a>
      </div>
    );
  }

  const p = data.program;
  return <ProgramDetailBody program={p} similar={data.similar} />;
}

/**
 * بدنهٔ صفحهٔ جزئیات پس از رسیدن داده — کوئری ترک همین‌جا انجام می‌شود تا
 * باکس زیر هیرو (طول مسیر/صعود) و بخش GPS از یک دادهٔ مشترک بخوانند.
 */
function ProgramDetailBody({ program: p, similar }: { program: Program; similar: Program[] }) {
  const { data: trackData } = useQuery({
    queryKey: ["track", p.trackSlug],
    queryFn: () =>
      fetch(`/api/tracks/${encodeURIComponent(p.trackSlug!)}`).then((r) =>
        r.ok ? (r.json() as Promise<{ track: TrackData }>) : null
      ),
    enabled: !!p.trackSlug,
    retry: false,
    staleTime: 60_000,
  });
  const track = trackData?.track;

  const showSchedule = p.status !== "به‌زودی" && p.status !== "لغو شده";
  /** قرص تاریخ زیر عنوان — بازهٔ خلاصهٔ شمسی از روی تاریخ‌های ISO (ستون‌های
   *  لیبلِ قدیمی ناهم‌فرمت‌اند). تاریخ برگشت خالی → از مدت سفر ساخته می‌شود؛
   *  یک‌روزه/هم‌ماه/ماهِ متفاوت هرکدام فرمت خودشان را دارند (خواستهٔ کاربر). */
  const dateRange = faRangeLabel(
    p.startISO,
    tripEndDayISO(p.startISO, p.endISO, p.durationDays) ?? p.endISO
  );
  const showCountdown =
    !!p.startISO &&
    !faDateParts(p.startISO)?.past &&
    p.status !== "به‌زودی" &&
    p.status !== "لغو شده" &&
    p.status !== "پایان یافته";

  /** خانه‌های باکس زیر هیرو — ارتفاع قله، مسیر، صعود و ظرفیت (مثل نمونه) */
  const stats: UnderHeroStat[] = [
    {
      icon: Mountain,
      value: p.maxAlt > 0 ? <StatValue value={faNumber(p.maxAlt)} unit="متر" /> : "—",
      label: "ارتفاع قله",
    },
    {
      icon: Route,
      value: track ? <StatValue value={faKm(track.distanceKm)} unit="کیلومتر" /> : "—",
      label: "طول مسیر",
    },
    {
      icon: TrendingUp,
      value: track ? <StatValue value={faNumber(track.elevationGain)} unit="متر" /> : "—",
      label: "صعود کل",
    },
    {
      icon: Users,
      value: <StatValue value={toFa(p.capacity)} unit="نفر" />,
      label: "ظرفیت گروه",
    },
  ];

  const location = [p.province, p.cityRegion || p.peakName].filter(Boolean).join(" · ");

  return (
    <div className="animate-in-fa">
      <PageHero
        pageKey="program"
        defaultTitle={p.title}
        defaultSubtitle={
          location ? (
            <span className="inline-flex items-center gap-2">
              <MapPin className="size-3.5 shrink-0 text-sun" aria-hidden="true" />
              {location}
            </span>
          ) : undefined
        }
        fallbackImage={p.image || programFallbackImage(p.slug)}
        breadcrumbItems={[HOME_CRUMB, { label: "برنامه‌ها", href: "/programs" }, { label: p.title }]}
        badges={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
              <Tag className="size-3.5" aria-hidden="true" />
              برنامه‌های صعود · {p.category}
            </span>
            <StatusBadge status={p.status} solid />
          </>
        }
        meta={
          <>
            {showSchedule && (dateRange || p.startDateLabel) ? (
              <span className={`${HERO_META_PILL} max-sm:hidden`}>
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {dateRange || `${p.startDateLabel} تا ${p.endDateLabel}`}
              </span>
            ) : null}
            <span className={HERO_META_PILL}>
              <Clock3 className="size-3.5" aria-hidden="true" />
              {toFa(p.durationDays)} روز / {toFa(p.nights)} شب
            </span>
            <span className={HERO_META_PILL}>
              <Gauge className="size-3.5" aria-hidden="true" />
              سختی: {p.difficulty}
            </span>
            {showCountdown ? (
              <Countdown
                iso={p.startISO}
                variant="inline"
                className="rounded-xl bg-sun px-3 py-1.5 text-[13px] text-ink-on-sun shadow-card [text-shadow:none]"
              />
            ) : null}
          </>
        }
      />

      {/* باکس یکپارچهٔ زیر هیرو — همان قطعهٔ مشترک صفحه‌های فهرست */}
      <UnderHeroBox liftClassName="-mt-10 md:-mt-12" stats={stats} />

      <div className="mx-auto max-w-[1200px] px-4 pb-14 md:px-6">
        <div className="mt-9 grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_340px] lg:gap-8">
          <Main program={p} track={track} />
          <Sidebar program={p} similar={similar} />
        </div>
        <div className="mt-10 space-y-10 border-t border-line pt-10 empty:hidden">
          <RelatedReports peakName={p.peakName} />
        </div>
      </div>
    </div>
  );
}

/** قرص شیشه‌ای اطلاعات هیرو — روی عکس */
const HERO_META_PILL =
  "inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 backdrop-blur-md";

/** مقدار + یکای کوچک‌تر در خانه‌های باکس زیر هیرو */
function StatValue({ value, unit }: { value: string; unit: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      {value}
      <span className="text-xs font-semibold text-smoke">{unit}</span>
    </span>
  );
}

/** فاصلهٔ مسیر با یک رقم اعشار فارسی (۱۹٫۶) */
function faKm(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

/** حذف ارتفاع انتهای عنوان روز از متن — ارتفاع در قرص کنار عنوان نمایش داده می‌شود */
function stripTitleAltitude(title: string): string {
  return title.replace(/\s*[\(（]\s*[۰-۹0-9٬,٫\s]+\s*متر\s*[\)）]\s*$/, "").trim() || title;
}

/* ── درخواست اطلاع از شروع ثبت‌نام (فقط وضعیت «به‌زودی») ── */
function NotifyWhenOpen({ program: p, compact = false }: { program: Program; compact?: boolean }) {
  const sessionUser = useAuth((s) => s.user);
  const { openLogin } = useUi();
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);

  // وضعیت فعلی درخواست کاربر برای این برنامه — ریست با تغییر کاربر/برنامه
  // حین رندر (الگوی رسمی React)؛ خودِ fetch در افکت می‌ماند (async = مجاز)
  const [lastNotifyKey, setLastNotifyKey] = useState<string | null>(null);
  const notifyKey = `${sessionUser?.id ?? ""}|${p.slug}`;
  if (notifyKey !== lastNotifyKey) {
    setLastNotifyKey(notifyKey);
    if (!sessionUser) setSubscribed(false);
  }

  useEffect(() => {
    if (!sessionUser) return;
    let alive = true;
    fetch(`/api/program-notify?slug=${encodeURIComponent(p.slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.ok) setSubscribed(Boolean(d.subscribed));
      })
      .catch(() => {
        /* آفلاین — مقدار پیش‌فرض */
      });
    return () => {
      alive = false;
    };
  }, [sessionUser?.id, p.slug]);

  const toggle = async (next: boolean) => {
    if (!sessionUser) {
      openLogin("login");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/program-notify", {
        method: next ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programSlug: p.slug, kind: "notify" }),
      });
      if (res.status === 401) {
        openLogin("login");
        return;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (data?.ok) {
        setSubscribed(next);
        toast.success(next ? "درخواست شما ثبت شد؛ به‌محض شروع ثبت‌نام اطلاع می‌دهیم." : "درخواست اطلاع‌رسانی لغو شد.");
      } else {
        toast.error(data?.error ?? "ثبت درخواست انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="notify-when-open" className={cn("rounded-xl border border-sun/40 bg-sun-tint/60", compact ? "p-3" : "mt-5 p-3.5")}>
      <p className="text-[13px] font-bold text-ink leading-6 flex items-start gap-2">
        <BellRing className="size-4 text-sun-deep mt-0.5 shrink-0" aria-hidden="true" />
        {subscribed
          ? "درخواست شما ثبت شد؛ به‌محض شروع ثبت‌نام به شما اطلاع داده خواهد شد."
          : "ثبت‌نام این برنامه هنوز آغاز نشده است."}
      </p>
      <Button
        type="button"
        variant={subscribed ? "outline" : "amber"}
        className={cn("mt-3 h-10 w-full gap-2 rounded-xl text-sm font-bold", subscribed && "text-bad hover:bg-bad-tint hover:text-bad")}
        disabled={loading}
        onClick={() => void toggle(!subscribed)}
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" aria-hidden="true" />}
        {subscribed ? "لغو درخواست" : "خبرم کن"}
      </Button>
    </div>
  );
}

/* ── ثبت در لیست انتظار (فقط وضعیت «تکمیل ظرفیت») — دکمه + پاپ‌آپ ساده ──
      نام و موبایل از پروفایل پیش‌پر می‌شوند ولی قابل ویرایش‌اند؛ نام نفرات و
      قیمت در پاپ‌آپ نیست (سند بند ۵). درخواست تکراری مجاز نیست. */
function WaitlistBox({ program: p }: { program: Program }) {
  const sessionUser = useAuth((s) => s.user);
  const { openLogin } = useUi();
  const [open, setOpen] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState("1");
  const [hasVehicle, setHasVehicle] = useState(false);
  const [note, setNote] = useState("");

  // وضعیت فعلی درخواست لیست انتظار کاربر — ریست با تغییر کاربر/برنامه
  const [lastKey, setLastKey] = useState<string | null>(null);
  const stateKey = `${sessionUser?.id ?? ""}|${p.slug}`;
  if (stateKey !== lastKey) {
    setLastKey(stateKey);
    if (!sessionUser) setWaitlisted(false);
  }

  useEffect(() => {
    if (!sessionUser) return;
    let alive = true;
    fetch(`/api/program-notify?slug=${encodeURIComponent(p.slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.ok) setWaitlisted(Boolean(d.waitlisted));
      })
      .catch(() => {
        /* آفلاین — مقدار پیش‌فرض */
      });
    return () => {
      alive = false;
    };
  }, [sessionUser?.id, p.slug]);

  // پیش‌پرکردن نام/موبایل از حساب واردشده هنگام باز شدن دیالوگ (الگوی رسمی React)
  const [lastPrefill, setLastPrefill] = useState<{ open: boolean; user: typeof sessionUser }>({ open: false, user: null });
  if (open !== lastPrefill.open || sessionUser !== lastPrefill.user) {
    setLastPrefill({ open, user: sessionUser });
    if (open && sessionUser) {
      setFullName((v) => v || (sessionUser.fullName || "").trim());
      setPhone((v) => v || sessionUser.phone || "");
    }
  }

  const cancel = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/program-notify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programSlug: p.slug, kind: "waitlist" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (data?.ok) {
        setWaitlisted(false);
        toast.success("درخواست لیست انتظار لغو شد.");
      } else {
        toast.error(data?.error ?? "لغو درخواست انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    const name = fullName.trim();
    if (name.length < 3) {
      toast.error("نام و نام خانوادگی الزامی است.");
      return;
    }
    if (!isValidPhone(phone)) {
      toast.error("شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است.");
      return;
    }
    const n = Number(guests);
    if (!(n >= 1 && n <= 8)) {
      toast.error("تعداد نفرات باید بین ۱ تا ۸ باشد.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/program-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programSlug: p.slug,
          kind: "waitlist",
          fullName: name,
          phone: normalizeDigits(phone),
          guests: n,
          hasVehicle,
          note: note.trim(),
        }),
      });
      if (res.status === 401) {
        setOpen(false);
        openLogin("login");
        return;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (data?.ok) {
        setWaitlisted(true);
        setOpen(false);
        toast.success("در لیست انتظار ثبت شدید؛ در صورت بازشدن ظرفیت اطلاع‌رسانی خواهد شد.");
      } else {
        toast.error(data?.error ?? "ثبت در لیست انتظار انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 space-y-3">
      <div className="rounded-xl bg-bad-tint py-3 text-center text-sm font-bold text-bad">
        ظرفیت این برنامه تکمیل است
      </div>
      {waitlisted ? (
        <div className="rounded-xl border border-sun/40 bg-sun-tint/60 p-3">
          <p className="text-[13px] font-bold text-ink leading-6 flex items-start gap-2">
            <CircleCheck className="size-4 text-ok mt-0.5 shrink-0" aria-hidden="true" />
            در لیست انتظار هستید؛ در صورت بازشدن ظرفیت اطلاع‌رسانی خواهد شد.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 h-10 w-full gap-2 rounded-xl text-sm font-bold text-bad hover:bg-bad-tint hover:text-bad"
            disabled={loading}
            onClick={() => void cancel()}
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            لغو درخواست
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="amber"
          className="h-11 w-full gap-2 rounded-xl text-sm font-bold"
          onClick={() => {
            if (!sessionUser) {
              openLogin("login");
              return;
            }
            setOpen(true);
          }}
        >
          <Hourglass className="size-4" aria-hidden="true" />
          ثبت در لیست انتظار
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[88vh] overflow-y-auto rounded-2xl bg-cream scrollbar-slim sm:max-w-[420px]">
          <DialogHeader className="text-right">
            <DialogTitle className="text-lg text-forest-ink">ثبت در لیست انتظار</DialogTitle>
            <DialogDescription className="text-sm leading-7">
              {p.title} — در صورت بازشدن ظرفیت به شما اطلاع داده می‌شود.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="wl-name">نام و نام خانوادگی</Label>
              <Input id="wl-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-11" placeholder="مثلاً سارا محمدی" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-phone">تلفن همراه</Label>
              <Input
                id="wl-phone"
                inputMode="numeric"
                dir="ltr"
                className="h-11 text-left"
                value={toFa(phone)}
                onChange={(e) => setPhone(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))}
                placeholder="۰۹۱۲…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-guests">تعداد نفرات</Label>
              <Input
                id="wl-guests"
                inputMode="numeric"
                className="h-11 tabular-fa"
                value={toFa(guests)}
                onChange={(e) =>
                  setGuests(
                    e.target.value
                      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
                      .replace(/[^0-9]/g, "")
                      .slice(0, 1)
                  )
                }
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint p-3.5">
              <span className="flex items-center gap-2 text-sm font-bold text-forest-ink">
                <Car className="size-4" aria-hidden="true" />
                آیا خودرو شخصی دارید؟
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs font-bold text-smoke">{hasVehicle ? "بله" : "خیر"}</span>
                <Switch checked={hasVehicle} onCheckedChange={setHasVehicle} aria-label="خودرو شخصی" />
              </span>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-note">توضیح (اختیاری)</Label>
              <Textarea id="wl-note" value={note} onChange={(e) => setNote(e.target.value)} className="h-20" placeholder="هر نکته‌ای که لازم است بدانیم…" />
            </div>
            <p className="text-center text-[11px] leading-5 text-smoke">
              اطلاع‌رسانی فقط خبری است و ظرفیتی برای شما رزرو نمی‌کند؛ ثبت‌نام به‌ترتیب درخواست انجام می‌شود.
            </p>
            <Button
              type="button"
              className="h-12 w-full bg-forest text-base hover:bg-forest-deep"
              disabled={loading}
              onClick={() => void submit()}
            >
              {loading ? <Loader2 className="size-5 animate-spin" /> : "ثبت در لیست انتظار"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* مسیر GPS و پروفایل ارتفاع — نقشه بدون قاب سفید اضافه، هم‌عرض بقیهٔ بخش‌ها (درخواست کاربر) */
function TrackSection({ track }: { track?: TrackData }) {
  if (!track) return null;
  return (
    <section aria-labelledby="route" className="min-w-0">
      <SectionHead id="route" icon={Map} title="مسیر GPS و پروفایل ارتفاع" />
      <TrackView track={track} />
    </section>
  );
}

function Main({ program: p, track }: { program: Program; track?: TrackData }) {
  const hasItinerary = p.itinerary.some((d) => d.title.trim() || d.desc.trim());
  const hasMeals = p.meals.some((m) => m.stay.trim() || (m.services ?? "").trim());
  const gear = p.gear ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-6 lg:gap-8">
      {/* درباره سفر — تیتر بیرون از باکس، متن ویرایشگر داخل کارت سفید */}
      <SectionCard titleId="about-trip" icon={Pencil} title="درباره سفر">
        <RichHtml
          html={p.description}
          className="space-y-5 text-right text-[15px] leading-9 text-ink/85"
          plainClassName="space-y-5 text-right text-[15px] leading-9 text-ink/85"
        />
      </SectionCard>

      {/* وضعیت آب و هوا — پنل واحد دوتبه (عمومی + دقیقِ اعضا) — همسان با صفحهٔ قله */}
      <WeatherSection
        peakName={p.peakName ?? ""}
        forecastUrl={p.forecastUrl}
        context={{ type: "program", slug: p.slug }}
        headingId="weather"
        hideOnPrint
      />

      {/* روزشمار برنامه — فقط وقتی حداقل یک روز محتوا دارد */}
      {hasItinerary ? (
        <SectionCard titleId="itinerary" icon={CalendarDays} title="روزشمار برنامه">
          <ol className="relative space-y-5 border-s-2 border-dashed border-forest/25 ps-8">
            {p.itinerary.map((d) => (
              <li key={d.day} className="relative">
                <span className="absolute -start-[46px] top-4 grid size-9 place-items-center rounded-full bg-sky-brand text-sm font-extrabold text-white ring-4 ring-card tabular-fa">
                  {toFa(d.day)}
                </span>
                <div className="rounded-2xl border border-line bg-sand/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold leading-7 text-ink">
                      <span className="text-smoke">روز {toFa(d.day)} — </span>
                      {stripTitleAltitude(d.title)}
                    </h3>
                    {/* ارتفاع صفر/ثبت‌نشده نمایش داده نمی‌شود */}
                    {Number(d.alt) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint px-2.5 py-1 text-xs font-semibold text-forest-ink tabular-fa">
                        <Mountain className="size-3" aria-hidden="true" />
                        {faNumber(d.alt)} متر
                      </span>
                    )}
                  </div>
                  {d.desc.trim() ? <p className="mt-2 text-sm leading-7 text-smoke">{d.desc}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </SectionCard>
      ) : null}

      {/* جدول اقامت و خدمات — جدول لبه‌به‌لبه بدون قاب سفید دور آن (درخواست کاربر) */}
      {hasMeals ? (
        <section aria-labelledby="meals" className="min-w-0">
          <SectionHead id="meals" icon={UtensilsCrossed} title="جدول اقامت و خدمات" />
          <div className="overflow-x-auto rounded-3xl border border-line bg-card shadow-card scrollbar-slim">
            <table className="w-full text-right text-sm">
              <thead className="bg-forest-tint text-forest-ink">
                <tr>
                  <th className="px-5 py-3.5 text-start font-bold">شب</th>
                  <th className="px-5 py-3.5 text-start font-bold">اقامت</th>
                  <th className="px-5 py-3.5 text-start font-bold">خدمات و وعده‌ها</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {p.meals.map((m, i) => (
                  <tr key={m.day} className="transition-colors hover:bg-sand/50">
                    <td className="whitespace-nowrap px-5 py-3.5 font-bold text-forest-ink">{nightLabelFa(i)}</td>
                    <td className="px-5 py-3.5 text-smoke">{m.stay}</td>
                    <td className="px-5 py-3.5 text-smoke">{(m.services ?? "").trim() || legacyMealServices(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* لوازم مورد نیاز — بدون لیبل‌های «تعداد قلم» (درخواست کاربر) */}
      {gear.length > 0 ? (
        <SectionCard titleId="gear" icon={Backpack} title="لوازم مورد نیاز">
          <GearChecklist groups={gear} />
        </SectionCard>
      ) : null}

      {/* مسیر GPS و پروفایل ارتفاع — فقط وقتی ترک مسیر اضافه شده باشد */}
      <TrackSection track={track} />

      {/* سرپرست و مسئولین — از لیست اعضای گروه */}
      {p.guide.name.trim() || (p.guide.crew?.length ?? 0) > 0 ? (
        <SectionCard titleId="crew" icon={Users} title="سرپرست و مسئولین">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {p.guide.name.trim() ? (
              <PersonCard
                name={p.guide.name}
                role={p.guide.role?.trim() || "سرپرست برنامه"}
                avatar={p.guide.avatar}
                lead
              />
            ) : null}
            {(p.guide.crew ?? []).map((c) => (
              <PersonCard
                key={c.id || c.name}
                name={c.name}
                role={c.label?.trim() || "مسئول برنامه"}
                avatar={c.avatar}
              />
            ))}
          </div>
        </SectionCard>
      ) : null}

      {/* سوالات متداول — آکاردئون بدون قاب سفید اضافه، هم‌عرض بقیهٔ بخش‌ها (درخواست کاربر) */}
      {p.faq.length > 0 ? (
        <section aria-labelledby="faq" className="min-w-0">
          <SectionHead id="faq" icon={CircleHelp} title="سوالات متداول" />
          <Accordion
            type="single"
            collapsible
            defaultValue="faq-0"
            className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card shadow-card"
          >
            {p.faq.map((f, i) => (
              <AccordionItem key={i} value={`faq-${i}`} className="border-0">
                <AccordionTrigger className="px-5 py-4 text-start text-[15px] font-bold text-ink hover:bg-sand/60 hover:text-forest-ink hover:no-underline">
                  {f.q}
                </AccordionTrigger>
                <AccordionContent className="px-5 pb-5 text-sm leading-8 text-smoke">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      ) : null}

      {/* توصیه‌ها و خط قرمزها */}
      <SectionCard titleId="costs" icon={ShieldAlert} title="توصیه‌ها و خط قرمزها">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-ok-tint p-6">
            <h3 className="mb-4 flex items-center gap-2 font-bold text-ok">
              <Check className="size-5" aria-hidden="true" />
              شامل برنامه
            </h3>
            <ul className="space-y-3">
              {p.includes.map((it) => (
                <li key={it} className="flex items-center gap-2 text-sm text-ink/80">
                  <Check className="size-4 shrink-0 text-ok" aria-hidden="true" />
                  {it}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-bad-tint p-6">
            <h3 className="mb-4 flex items-center gap-2 font-bold text-bad">
              <X className="size-5" aria-hidden="true" />
              خط قرمزها / شامل نیست
            </h3>
            <ul className="space-y-3">
              {p.excludes.map((it) => (
                <li key={it} className="flex items-center gap-2 text-sm text-ink/80">
                  <X className="size-4 shrink-0 text-bad" aria-hidden="true" />
                  {it}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

/** کارت یک نفر از سرپرست/مسئولین — آواتار دایره‌ای + نام + نقش */
function PersonCard({
  name,
  role,
  avatar,
  lead = false,
}: {
  name: string;
  role: string;
  avatar?: string;
  lead?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line p-4">
      {avatar ? (
        <img src={avatar} alt={name} className="size-12 shrink-0 rounded-full object-cover" loading="lazy" />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-full text-sm font-bold",
            lead ? "bg-sky-brand text-white ring-4 ring-forest-tint" : "bg-sand text-forest-ink"
          )}
        >
          {initialsOf(name)}
        </span>
      )}
      <div className="min-w-0">
        <div className="font-bold text-ink">{name}</div>
        <div className="mt-0.5 text-xs text-smoke">{role}</div>
      </div>
    </div>
  );
}

/** حروف اول نام برای آواتار متنی */
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join(" ");
}

function Sidebar({ program: p, similar }: { program: Program; similar: Program[] }) {
  const [open, setOpen] = useState(false);
  const { user, openLogin } = useUi();
  const filled = p.capacity > 0 ? Math.round((p.booked / p.capacity) * 100) : 0;
  const remaining = p.capacity - p.booked;
  const ended = isProgramEnded(p) || hasDeparturePassed(p.startISO);
  const running = !isProgramEnded(p) && p.status === "در حال اجرا";
  const upcoming = p.status === "به‌زودی";
  const isCancelled = p.status === "لغو شده";
  const isFinished = p.status === "پایان یافته";
  const noSchedule = upcoming || isCancelled || isFinished;
  // تاریخ‌ها: پایان‌یافته هم اعزام/بازگشت/ساعت را نشان می‌دهد؛ فقط به‌زودی و لغوشده پنهان‌اند
  const showSchedule = !upcoming && !isCancelled;
  const isFull = !noSchedule && (remaining <= 0 || p.status === "تکمیل ظرفیت");
  // قیمت فقط در وضعیت‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» نمایش داده می‌شود (سند بند ۱)
  const showPrice = p.status === "در حال ثبت‌نام" || p.status === "تکمیل ظرفیت";
  const alreadyBooked = useAlreadyBooked(p.slug);

  const pageUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareText = `${p.title} | گروه کوهنوردی آلپ نوردان تهران`;
  const startLabel = p.startISO ? faWeekdayDate(p.startISO.slice(0, 10)) : "";
  const endLabel = p.endISO ? faWeekdayDate(p.endISO) : "";

  return (
    <aside className="space-y-6 print:hidden lg:sticky lg:top-24">
      {/* جزئیات ثبت‌نام — قیمت‌ها، ظرفیت، دکمهٔ ثبت‌نام و زمان‌بندی سفر */}
      <SideCard aria-label="جزئیات ثبت‌نام">
        <h3 className="text-base font-extrabold text-forest-ink">جزئیات ثبت‌نام</h3>

        {showPrice ? (
          <dl className="mt-3 divide-y divide-line text-sm">
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-smoke">هزینهٔ شرکت در برنامه</dt>
              <dd className="font-extrabold text-forest-ink tabular-fa">
                {p.isFree ? (
                  "رایگان"
                ) : (
                  <>
                    {faNumber(p.price)} <span className="text-xs font-medium text-smoke">تومان</span>
                  </>
                )}
              </dd>
            </div>
          </dl>
        ) : null}

        {!noSchedule && !isFull && (
          <div className="mt-3 rounded-xl border border-line/70 bg-sand/40 p-3">
            <div className="mb-2 flex items-center justify-between gap-2 text-[12px]">
              <span className="text-smoke">
                ظرفیت: {toFa(p.booked)} از {toFa(p.capacity)} تکمیل شده
              </span>
              <span className={cn("font-bold", remaining <= 3 ? "text-bad" : "text-forest-ink")}>
                {remaining > 0 ? `${toFa(remaining)} جای مانده` : "تکمیل"}
              </span>
            </div>
            <Progress
              value={filled}
              className="h-2 bg-sand [&>div]:bg-sun"
              aria-label={`ظرفیت تکمیل‌شده ${toFa(filled)} درصد`}
            />
          </div>
        )}

        {upcoming ? (
          <div className="mt-4">
            <NotifyWhenOpen program={p} compact />
          </div>
        ) : isCancelled ? (
          <div className="mt-4 rounded-xl bg-bad-tint py-3 text-center text-sm font-bold text-bad">
            این برنامه لغو شده است و ثبت‌نام آن انجام نمی‌شود.
          </div>
        ) : isFinished ? (
          <div className="mt-4 rounded-xl bg-sand py-3 text-center text-sm font-bold text-smoke">
            این برنامه پایان یافته است.
          </div>
        ) : alreadyBooked ? (
          <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-ok-tint py-3 text-sm font-bold text-ok">
            <CircleCheck className="size-4" aria-hidden="true" />
            ثبت‌نام شما انجام شد
          </div>
        ) : isFull ? (
          <WaitlistBox program={p} />
        ) : ended ? (
          <div className="mt-4 rounded-xl bg-sand py-3 text-center text-sm font-bold text-smoke">
            {running
              ? "این برنامه در حال اجراست و ثبت‌نام آن بسته شده است."
              : "تاریخ این برنامه گذشته و ثبت‌نام آن بسته شده است."}
          </div>
        ) : (
          <Button
            variant="amber"
            className="mt-4 h-11 w-full rounded-xl text-sm font-bold"
            onClick={() => {
              if (!user) {
                openLogin("login");
                return;
              }
              setOpen(true);
            }}
          >
            ثبت‌نام در برنامه
          </Button>
        )}

        {showSchedule && !!p.regDeadlineLabel && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-smoke">
            <Clock3 className="size-3.5" aria-hidden="true" />
            مهلت ثبت‌نام: {p.regDeadlineLabel}
          </p>
        )}

        {/* تاریخ اعزام + بازگشت + ساعت حرکت */}
        {showSchedule && (startLabel || endLabel || p.departureTime) && (
          <dl className="mt-4 space-y-2 text-sm">
            {startLabel ? (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint px-4 py-2.5">
                <dt className="text-smoke">اعزام</dt>
                <dd className="font-bold text-forest-ink">{startLabel}</dd>
              </div>
            ) : null}
            {endLabel ? (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint px-4 py-2.5">
                <dt className="text-smoke">بازگشت</dt>
                <dd className="font-bold text-forest-ink">{endLabel}</dd>
              </div>
            ) : null}
            {p.departureTime ? (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint px-4 py-2.5">
                <dt className="text-smoke">ساعت حرکت</dt>
                <dd className="font-bold text-forest-ink tabular-fa">
                  {p.departureTime === DEPARTURE_TIME_TBD ? "در گروه اعلام می‌شود" : p.departureTime}
                </dd>
              </div>
            ) : null}
          </dl>
        )}
      </SideCard>

      {/* چک‌لیست مدارک — ایستا (کلیک چیزی را تغییر نمی‌دهد) */}
      <SideCard>
        <h3 className="flex items-center gap-2 text-base font-extrabold text-forest-ink">
          <FileCheck2 className="size-4 text-sky-brand" aria-hidden="true" />
          چک‌لیست مدارک
        </h3>
        <p className="mt-3 text-xs leading-6 text-smoke">
          همراه داشتن مدارک زیر هنگام مراجعه به دفتر الزامی است.
        </p>
        <ul className="mt-3 space-y-2">
          {["کارت ملی", "بیمه ورزشی معتبر", "گواهی سلامت", "گواهی گذراندن دوره کارآموزی"].map((d) => (
            <li
              key={d}
              className="flex select-none items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-sm text-ink"
              aria-label={`${d} — مدرک الزامی`}
            >
              <Check className="size-4 shrink-0 text-ok" aria-hidden="true" />
              {d}
            </li>
          ))}
        </ul>
      </SideCard>

      {/* اشتراک‌گذاری — باکس مشترک با صفحهٔ مقاله */}
      <ShareBox title={p.title} text={shareText} url={pageUrl} />

      {/* برنامه‌های پیشنهادی — فقط «در حال ثبت‌نام / تکمیل ظرفیت / به‌زودی»
          از سمت API می‌آیند. آیتم‌ها با کارت فشردهٔ اختصاصی همین صفحه رندر
          می‌شوند (SuggestedProgramCard) — جدا از کارت مشترک تقویم/علاقه‌مندی‌ها
          تا تغییر آن‌ها به هم سرایت نکند (خواستهٔ کاربر). */}
      {similar.length > 0 ? (
        <SideCard>
          <h3 className="mb-4 text-base font-extrabold text-forest-ink">برنامه‌های پیشنهادی</h3>
          <div className="space-y-3">
            {similar.map((s) => (
              <SuggestedProgramCard key={s.id} program={s} />
            ))}
          </div>
        </SideCard>
      ) : null}

      <BookingModal program={p} open={open} onOpenChange={setOpen} />
    </aside>
  );
}

const PAY_CARD = "6037-9917-5801-3027";
const PAY_CARD_DIGITS = "6037991758013027";
const PAY_CARD_NAME = "سید آرمین دریاباری";
const PAY_BANK = "بانک ملی";
const PAY_PHONE_DISPLAY = "۰۹۱۶۲۷۹۴۵۴";
const PAY_TG = "https://t.me/+98916279454";
const PAY_WA = "https://wa.me/98916279454";

type Companion = { firstName: string; lastName: string };

function BookingModal({ program: p, open, onOpenChange }: { program: Program; open: boolean; onOpenChange: (v: boolean) => void }) {
  const sessionUser = useAuth((s) => s.user);
  const { openLogin } = useUi();
  const qc = useQueryClient();
  const settings = useSettings();
  /** نشانی صفحهٔ قوانین گروه — لینک داخل جملهٔ تاییدیهٔ نهایی */
  const rulesHref = `/${staticPageSlug(settings, "terms")}`;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [hasVehicle, setHasVehicle] = useState(false);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  /** کلید یکتایی ثبت‌نام — یک‌بار برای هر «نیت ثبت‌نام» ساخته می‌شود؛
   *  تکرار/Retry با همان کلید به سرور می‌رود و ثبت‌نام دوباره نمی‌سازد.
   *  پس از موفقیت، کلید تازه‌سازی می‌شود تا ثبت‌نام بعدی نیت جدید باشد. */
  const bookingIdemKey = useRef("");
  const [done, setDone] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const remaining = p.capacity - p.booked;
  const ended = isProgramEnded(p) || hasDeparturePassed(p.startISO);
  const isFullModal = remaining <= 0 || p.status === "تکمیل ظرفیت";
  const guests = 1 + companions.length;
  /** سقف ثبت‌نام در دیالوگ: ۸ نفر یا ظرفیت باقی‌مانده — هر کدام کمتر */
  const maxPeople = Math.max(1, Math.min(8, remaining));
  const atCap = guests >= maxPeople;
  /** سطح دشواری بالا → جعبهٔ هشدار پیش از ثبت‌نام */
  const isHard = isHardDifficulty(p.difficulty);
  /** ایمیل حساب داخل باکس و قفل (فقط وقتی حساب ایمیل دارد) */
  const emailLocked = Boolean(sessionUser?.email?.trim());

  // پیش‌پرکردن فیلدها از حساب واردشده هنگام باز شدن دیالوگ —
  // (فیلدهای خالی — نام/نام خانوادگی قفل نیستند و ویرایش‌پذیرند)
  // تنظیم state حین رندر (الگوی رسمی React) به‌جای setState داخل افکت
  const [lastPrefill, setLastPrefill] = useState<{ open: boolean; user: typeof sessionUser }>({
    open: false,
    user: null,
  });
  if (open !== lastPrefill.open || sessionUser !== lastPrefill.user) {
    setLastPrefill({ open, user: sessionUser });
    const u = sessionUser;
    if (open && u) {
      const full = (u.fullName || "").trim().split(/\s+/).filter(Boolean);
      setFirstName((v) => v || u.firstName || full[0] || "");
      setLastName((v) => v || u.lastName || full.slice(1).join(" ") || "");
      setPhone((v) => v || u.phone || "");
      setEmail((v) => v || u.email || "");
    }
  }

  const addCompanion = () =>
    setCompanions((list) => (1 + list.length >= maxPeople ? list : [...list, { firstName: "", lastName: "" }]));
  const setCompanion = (i: number, patch: Partial<Companion>) =>
    setCompanions((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const removeCompanion = (i: number) => setCompanions((list) => list.filter((_, j) => j !== i));

  const copyCard = async () => {
    try {
      await navigator.clipboard.writeText(PAY_CARD_DIGITS);
      setCopiedCard(true);
      toast.success("شماره کارت کپی شد.");
      setTimeout(() => setCopiedCard(false), 2200);
    } catch {
      toast.error("کپی شماره کارت ممکن نشد.");
    }
  };

  /** اعتبارسنجی فرم — پیام فارسی اولین خطا. */
  const validate = (): string | null => {
    if (ended) return "ثبت‌نام این برنامه پایان یافته است.";
    if (isFullModal) return "ظرفیت این برنامه تکمیل است.";
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      return "نام و نام خانوادگی ثبت‌نام‌کننده الزامی است.";
    }
    if (!isValidPhone(phone)) return "شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است.";
    if (!isValidEmail(email)) return "ایمیل معتبر الزامی است.";
    if (companions.some((c) => c.firstName.trim().length < 2 || c.lastName.trim().length < 2)) {
      return "نام و نام خانوادگی همهٔ همراهان الزامی است.";
    }
    if (guests > remaining) return `ظرفیت باقی‌ماندهٔ این برنامه ${toFa(remaining)} نفر است.`;
    return null;
  };

  /** دکمهٔ ثبت‌نام → تاییدیهٔ قوانین گروه → ارسال نهایی. */
  const submit = async () => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    setLoading(true);
    try {
      if (!bookingIdemKey.current) bookingIdemKey.current = crypto.randomUUID();
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": bookingIdemKey.current },
        body: JSON.stringify({
          programSlug: p.slug,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: normalizeDigits(phone),
          email: email.trim(),
          companions: companions.map((c) => ({ firstName: c.firstName.trim(), lastName: c.lastName.trim() })),
          hasVehicle,
          note,
        }),
      });
      if (res.status === 401) {
        // نشست معتبر نیست — دیالوگ ثبت‌نام بسته و منوی ورود/ثبت‌نام باز می‌شود
        onOpenChange(false);
        openLogin("login");
        toast.error("برای ثبت‌نام ابتدا وارد حساب خود شوید.");
        return;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean; trackingCode?: string; message?: string; error?: string } | null;
      if (data?.ok && data.trackingCode) {
        setDone(data.trackingCode);
        bookingIdemKey.current = ""; // ثبت‌نام بعدی = نیت جدید
        void qc.invalidateQueries({ queryKey: ["bookings"] });
        toast.success(data.message ?? "ثبت‌نام شما با موفقیت انجام شد.");
      } else {
        toast.error(data?.error ?? "ثبت‌نام انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setTimeout(() => setDone(null), 300); }}>
      <DialogContent dir="rtl" className="sm:max-w-[460px] bg-cream rounded-2xl max-h-[88vh] overflow-y-auto scrollbar-slim">
        {done ? (
          /* D13 — پس از ثبت‌نام: کارت‌به‌کارت به جای QRcode */
          <div className="py-2">
            <div className="text-center">
              <BadgeCheck className="size-14 text-ok mx-auto" />
              <h2 className="text-xl font-bold text-forest-ink mt-3">ثبت‌نام شما انجام شد!</h2>
              <p className="text-[13px] text-smoke mt-1.5 leading-6">
                برای نهایی‌شدن ثبت‌نام، مبلغ زیر را کارت‌به‌کارت کنید و تصویر رسید را ارسال کنید.
              </p>
            </div>

            <div className="mt-4 rounded-2xl bg-card border border-line p-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-forest-ink">
                  <Landmark className="size-4" />
                  {PAY_BANK}
                </span>
                <span className="text-[11.5px] text-smoke">کارت به کارت</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-forest-tint border border-forest/20 px-3.5 py-3" dir="ltr">
                <span className="font-extrabold text-forest-ink text-lg tracking-wider tabular-nums" style={{ fontFamily: "Vazirmatn" }}>
                  {PAY_CARD}
                </span>
                <button
                  onClick={copyCard}
                  aria-label="کپی شماره کارت"
                  title="کپی شماره کارت"
                  className="size-9 shrink-0 grid place-items-center rounded-lg bg-card border border-line text-smoke hover:text-forest-ink hover:border-forest/40 transition-colors"
                >
                  {copiedCard ? <CircleCheck className="size-4.5 text-ok" /> : <Copy className="size-4.5" />}
                </button>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[13px]">
                <span className="text-smoke">به نام</span>
                <b className="text-ink">{PAY_CARD_NAME}</b>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[13px]">
                <span className="text-smoke">مبلغ قابل پرداخت</span>
                <b className="text-forest-ink">{p.isFree ? "رایگان" : faPrice(p.price * guests)}</b>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[13px]">
                <span className="text-smoke">کد پیگیری</span>
                <b className="text-ink tabular-fa">{toFa(done)}</b>
              </div>
            </div>

            <div className="mt-4 rounded-2xl bg-sun-tint border border-sun/40 p-4">
              <p className="text-[13px] leading-7 text-ink/85">
                پس از واریز، تصویر رسید را در تلگرام یا واتس‌اپ به شماره‌ی
                <b className="text-forest-ink tabular-fa"> {PAY_PHONE_DISPLAY} </b>
                ارسال کنید تا ثبت‌نام‌تان نهایی شود.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <a
                  href={PAY_TG}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-xl bg-lake-tint text-lake border border-lake/30 hover:bg-lake hover:text-white transition-colors flex items-center justify-center gap-2 text-sm font-bold"
                >
                  <Send className="size-4.5" />
                  ارسال در تلگرام
                </a>
                <a
                  href={PAY_WA}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-xl bg-ok-tint text-ok border border-ok/30 hover:bg-ok hover:text-white transition-colors flex items-center justify-center gap-2 text-sm font-bold"
                >
                  <MessageCircle className="size-4.5" />
                  ارسال در واتس‌اپ
                </a>
              </div>
            </div>

            <Button className="w-full h-11 mt-4 bg-forest hover:bg-forest-deep" onClick={() => onOpenChange(false)}>
              متوجه شدم
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader className="text-right">
              <DialogTitle className="text-lg text-forest-ink">ثبت‌نام در برنامه</DialogTitle>
              <DialogDescription className="text-sm leading-7">
                {p.title} — {faDateParts(p.startISO)?.yearLabel ?? p.startDateLabel}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="bk-first">نام</Label>
                  <Input id="bk-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="مثلاً سارا" className="h-11" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bk-last">نام خانوادگی</Label>
                  <Input id="bk-last" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="مثلاً محمدی" className="h-11" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="bk-phone">شماره موبایل</Label>
                  <Input id="bk-phone" inputMode="numeric" dir="ltr" className="text-left h-11" value={toFa(phone)} onChange={(e) => setPhone(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))} placeholder="۰۹۱۲…" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bk-email" className="flex items-center gap-1.5">
                    ایمیل
                    {emailLocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-smoke">
                        <Lock className="size-3" />
                        قفل
                      </span>
                    ) : null}
                  </Label>
                  <Input
                    id="bk-email"
                    type="email"
                    dir="ltr"
                    className="text-left h-11"
                    value={email}
                    readOnly={emailLocked}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              {/* اعضای همراه — به‌جای «تعداد نفرات»؛ سقف ۸ نفر */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>اعضای همراه</Label>
                  <span className="text-[11px] font-bold text-smoke tabular-fa">
                    {toFa(guests)} نفر از {toFa(maxPeople)}
                  </span>
                </div>
                {companions.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-bold text-forest-ink tabular-fa">
                      {toFa(i + 2)}
                    </span>
                    <Input
                      value={c.firstName}
                      onChange={(e) => setCompanion(i, { firstName: e.target.value })}
                      placeholder="نام"
                      aria-label={`نام همراه ${toFa(i + 2)}`}
                      className="h-9 flex-1 min-w-0"
                    />
                    <Input
                      value={c.lastName}
                      onChange={(e) => setCompanion(i, { lastName: e.target.value })}
                      placeholder="نام خانوادگی"
                      aria-label={`نام خانوادگی همراه ${toFa(i + 2)}`}
                      className="h-9 flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => removeCompanion(i)}
                      aria-label={`حذف همراه ${toFa(i + 2)}`}
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-bad/80 transition-colors hover:bg-bad-tint hover:text-bad"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-10 border-dashed gap-2"
                  onClick={addCompanion}
                  disabled={atCap}
                >
                  <Plus className="size-4" />
                  افزودن نفر جدید
                </Button>
                {atCap ? (
                  <p className="text-center text-[11px] text-smoke">به سقف ثبت‌نام ({toFa(maxPeople)} نفر) رسیدید.</p>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint p-3.5">
                <span className="flex items-center gap-2 text-sm font-bold text-forest-ink">
                  <Car className="size-4" />
                  آیا وسیله نقلیه به همراه می‌آورید؟
                </span>
                <Switch checked={hasVehicle} onCheckedChange={setHasVehicle} aria-label="وسیله نقلیه" />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bk-note">توضیحات (اختیاری)</Label>
                <Textarea id="bk-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="هر نکته‌ای که سرپرست باید بداند…" className="h-20" />
              </div>
              <div className="rounded-xl bg-forest-tint p-3.5 text-sm flex items-center justify-between">
                <span className="text-smoke">مبلغ قابل پرداخت ({toFa(guests)} نفر)</span>
                <b className="text-forest-ink">{p.isFree ? "رایگان" : faPrice(p.price * guests)}</b>
              </div>

              {isHard ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-bad/40 bg-bad/10 p-3.5">
                  <TriangleAlert className="mt-0.5 size-5 shrink-0 text-bad" />
                  <p className="text-[12.5px] leading-6 text-ink/85">
                    <b className="text-bad">هشدار — این برنامه {p.difficulty} است:</b>{" "}
                    نیازمند آمادگی جسمانی بالا و تجربه در کوهپیمایی می‌باشد؛ پیش از ثبت‌نام سطح آمادگی خود را بسنجید.
                  </p>
                </div>
              ) : null}

              <Button
                className="w-full h-12 bg-forest hover:bg-forest-deep text-base"
                onClick={() => {
                  const err = validate();
                  if (err) {
                    toast.error(err);
                    return;
                  }
                  setConfirmOpen(true);
                }}
                disabled={loading}
              >
                {loading ? <Loader2 className="size-5 animate-spin" /> : "تایید و ثبت‌نام"}
              </Button>
              <p className="text-[11px] text-smoke text-center leading-5">
                پرداخت پس از تماس کارشناسان و صدور پیش‌فاکتور انجام می‌شود.
              </p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>

    {/* تاییدیهٔ قوانین گروه — پیش از ثبت‌نام نهایی */}
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent dir="rtl" className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>پذیرش قوانین گروه</AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-7">
            ثبت‌نام شما به معنی پذیرفتن{" "}
            <a
              href={rulesHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-forest-ink underline underline-offset-4 hover:text-forest-ink-strong"
            >
              قوانین گروه
            </a>{" "}
            است. آیا می‌پذیرید؟
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>خیر</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setConfirmOpen(false);
              void submit();
            }}
            className="bg-forest hover:bg-forest-deep"
          >
            بله، می‌پذیرم
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

/* ── لوازم مورد نیاز — فهرست ایستا (بدون تیک و چک‌باکس) ── */
function GearChecklist({ groups }: { groups: { group: string; items: string[] }[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {groups.map((g) => (
        <div key={g.group} className="rounded-2xl border border-line p-5">
          <h3 className="mb-3 font-bold text-forest-ink">{g.group}</h3>
          <ul className="space-y-2">
            {g.items.map((it) => (
              <li key={it} className="flex items-center gap-2 text-sm text-smoke">
                <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-sun" />
                {it}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
