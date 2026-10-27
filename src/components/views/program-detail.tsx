"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import {
  CalendarDays, Clock3, Mountain, MapPin, Check, Minus, X, Star, History,
  Share2, Send, MessageCircle, Link2, FileCheck2, Copy, Landmark, Car, Plus, Trash2, Lock,
  Loader2, CircleCheck, BadgeCheck, Printer, PackageCheck,
  Sunrise, Sunset, TriangleAlert, Sun, CloudSun, CloudFog, Wind, Cloud, CloudRain, CloudSnow, CloudLightning, Snowflake, Undo2, BellRing, Tag,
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
import { Checkbox } from "@/components/ui/checkbox";
import { DifficultyBadge, StatusBadge, Stars, InitialsAvatar, CardSkeleton } from "@/components/site/ui-bits";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { AppLink as Link } from "@/components/site/app-link";
import { programFallbackImage, ProgramCard, ProgramMiniCard } from "@/components/site/cards";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { RichHtml } from "@/components/site/rich-html";
import { Countdown } from "@/components/site/countdown";
import { faNumber, faPrice, toFa, isValidPhone, isValidEmail, normalizeDigits, faDateParts, faWeekdayDate } from "@/lib/fa";
import { canRegister, hasDeparturePassed, isProgramEnded, DEPARTURE_TIME_TBD } from "@/lib/status";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { useSettings } from "@/lib/use-settings";
import { staticPageSlug } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import type { Program, Report } from "@/lib/types";

interface DetailPayload {
  program: Program;
  similar: Program[];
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
      <h2 id="related-reports" className="text-2xl text-forest-ink mb-4">گزارش سفرهای مرتبط با این قله</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((r) => (
          <Link key={r.slug} href={`/reports/${r.slug}`} className="group bg-card rounded-xl border border-line overflow-hidden shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all">
            <span className="relative block h-36 overflow-hidden">
              <img src={r.cover} alt={r.title} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
              <span className="absolute top-2 right-2 rounded-full bg-white/90 px-2.5 py-0.5 text-[10.5px] font-bold text-forest-ink backdrop-blur">
                {r.type ?? "کوهنوردی"}
              </span>
            </span>
            <span className="block p-4">
              <span className="block font-bold text-[14.5px] leading-7 text-forest-ink line-clamp-2 group-hover:underline underline-offset-4">{r.title}</span>
              <span className="mt-2 flex items-center justify-between text-[11.5px] text-smoke">
                <span>{r.author}</span>
                <span>{r.dateLabel}</span>
              </span>
            </span>
          </Link>
        ))}
      </div>
      <Link href="/reports" className="inline-flex items-center gap-1.5 text-sm font-bold text-forest-ink mt-4 hover:underline underline-offset-4">
        مشاهده همهٔ گزارش سفرها
        <span aria-hidden="true">←</span>
      </Link>
    </section>
  );
}

/* ── برنامه‌های پیشین این قله — دوره‌های قبلی سفر به همین قله (from /api/programs?peak=) ── */
function PastEditions({ peakName, currentSlug }: { peakName: string; currentSlug: string }) {
  const hasPeak = peakName.trim() !== "";
  const { data } = useQuery({
    queryKey: ["programs", "peak-editions", peakName],
    queryFn: () =>
      fetch(`/api/programs?peak=${encodeURIComponent(peakName)}&limit=12`).then((r) => r.json() as Promise<{ items: Program[] }>),
    staleTime: 60_000,
    enabled: hasPeak,
  });
  if (!hasPeak) return null;

  const others = (data?.items ?? []).filter((x) => x.slug !== currentSlug);
  const past = others.filter((x) => faDateParts(x.startISO)?.past === true || isProgramEnded(x));
  if (!data || past.length === 0) return null;

  return (
    <section aria-labelledby="past-editions">
      <h2 id="past-editions" className="text-2xl text-forest-ink mb-1.5 flex items-center gap-2.5">
        <History className="size-6 shrink-0" aria-hidden="true" />
        برنامه‌های پیشینِ «{peakName}»
      </h2>
      <p className="text-smoke text-[14px] mb-6 leading-7">
        دوره‌های قبلی برگزاری سفرهای گروه به این قله — برای مرور تاریخچه و مقایسهٔ برنامه‌ها.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {past.map((x) => (
          <ProgramCard key={x.id} program={x} />
        ))}
      </div>
    </section>
  );
}

interface AdvisoryItem {
  peak: string;
  tempFa: string;
  snowLineFa: string;
  sunrise?: string;
  sunset?: string;
  advisory?: { level: "good" | "caution" | "danger"; title: string; text: string };
  source?: "open-meteo" | "mock";
  daily?: { label: string; icon: string; tMaxFa: string; tMinFa: string }[];
}

const WICON: Record<string, React.ComponentType<{ className?: string }>> = {
  sun: Sun,
  "cloud-sun": CloudSun,
  "cloud-fog": CloudFog,
  wind: Wind,
  cloud: Cloud,
  "cloud-rain": CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

/**
 * پیش‌بینی هوا و هشدار ایمنی — shares /api/weather with peaks.
 * Shows a mountain-safety banner (storm/snow/rain/fog/wind) + sunrise/sunset
 * and snow-line chips + the 5-day mini outlook for the program's peak.
 */
function WeatherAdvisory({ peakName }: { peakName: string }) {
  const hasPeak = peakName.trim() !== "";
  const { data, isLoading } = useQuery({
    queryKey: ["weather", peakName],
    queryFn: () =>
      fetch(`/api/weather?peaks=${encodeURIComponent(peakName)}`).then((r) => r.json() as Promise<{ items: AdvisoryItem[] }>),
    enabled: hasPeak,
  });
  if (!hasPeak) return null;
  const w = data?.items?.[0];
  const a = w?.advisory;

  return (
    <section aria-labelledby="weather" className="print:hidden">
      <h2 id="weather" className="text-2xl text-forest-ink mb-4">وضعیت هوا و ایمنی صعود</h2>
      <div className="rounded-2xl border border-line bg-card shadow-card p-5">
        {isLoading || !w ? (
          <div className="h-28 rounded-xl skeleton-fa" />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-stretch">
              {a && (
                <div
                  className={cn(
                    "rounded-xl border p-4 flex items-start gap-3",
                    a.level === "danger" && "border-bad/30 bg-bad/10",
                    a.level === "caution" && "border-sun/40 bg-sun/10",
                    a.level === "good" && "border-ok/30 bg-ok/10"
                  )}
                  role="status"
                >
                  {a.level === "danger" ? (
                    <TriangleAlert className="size-6 shrink-0 text-bad mt-0.5" />
                  ) : a.level === "caution" ? (
                    <CloudSun className="size-6 shrink-0 text-[#a8760c] mt-0.5" />
                  ) : (
                    <BadgeCheck className="size-6 shrink-0 text-ok mt-0.5" />
                  )}
                  <div>
                    <div
                      className={cn(
                        "font-bold text-[15px]",
                        a.level === "danger" && "text-bad",
                        a.level === "caution" && "text-[#8a5f0a]",
                        a.level === "good" && "text-ok"
                      )}
                    >
                      {a.title}
                    </div>
                    <p className="text-[13.5px] text-ink/80 leading-7 mt-1">{a.text}</p>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-3 md:grid-cols-1 lg:grid-cols-3 gap-2 md:w-[260px]">
                {[
                  { icon: Sunrise, label: "طلوع خورشید", value: w.sunrise ?? "—" },
                  { icon: Sunset, label: "غروب خورشید", value: w.sunset ?? "—" },
                  { icon: Snowflake, label: "خط برف", value: w.snowLineFa },
                ].map(({ icon: I, label, value }) => (
                  <div key={label} className="rounded-xl border border-line bg-background/60 py-3 px-2 text-center">
                    <I className="size-4.5 text-sun mx-auto" />
                    <div className="text-[13px] font-bold text-ink mt-1" dir="ltr">{value}</div>
                    <div className="text-[10.5px] text-smoke mt-0.5">{label}</div>
                  </div>
                ))}
              </div>
            </div>
            {w.daily && w.daily.length > 0 && (
              <div className="grid grid-cols-5 gap-2">
                {w.daily.map((d) => {
                  const DIcon = WICON[d.icon] ?? Sun;
                  return (
                    <div key={d.label} className="text-center rounded-lg border border-line bg-background/60 py-2" title={`${d.label}: بیشینه ${d.tMaxFa} · کمینه ${d.tMinFa}`}>
                      <span className="block text-[10px] font-medium text-smoke leading-none">{d.label}</span>
                      <DIcon className="size-4.5 mx-auto mt-1.5 text-lake" />
                      <span className="block text-[11px] font-bold text-ink mt-1.5 leading-none" dir="ltr">
                        {d.tMaxFa} / {d.tMinFa}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-[11px] text-smoke flex items-center gap-1.5">
              <Sun className="size-3.5 text-sun" />
              پیش‌بینی ۵ روزه برای قله {peakName} — {w.source === "open-meteo" ? "دادهٔ زندهٔ Open-Meteo" : "داده نمایشی"}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export function ProgramDetailView({ slug }: { slug: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["program", slug],
    queryFn: () => fetch(`/api/programs/${slug}`).then((r) => r.json() as Promise<DetailPayload>),
  });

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
  return (
    <div className="animate-in-fa">
      <BreadcrumbBar title={p.title} />
      <DetailHero program={p} />
      <StickyInfoBar program={p} />
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 items-start">
          <Main program={p} />
          <Sidebar program={p} similar={data.similar} />
        </div>
        <div className="mt-10 border-t border-line pt-10 space-y-10">
          <RelatedReports peakName={p.peakName} />
          <PastEditions peakName={p.peakName} currentSlug={p.slug} />
        </div>
      </div>
    </div>
  );
}

function BreadcrumbBar({ title }: { title: string }) {
  return <PageBreadcrumb items={[HOME_CRUMB, { label: "برنامه‌ها", href: "/programs" }, { label: title }]} />;
}

function DetailHero({ program: p }: { program: Program }) {
  return (
    <section className="relative min-h-[264px]">
      <Image src={p.image || programFallbackImage(p.slug)} alt={p.title} fill priority className="object-cover" sizes="100vw" />
      <div className="absolute inset-0 hero-overlay-b" />
      {/* min-h (نه h-full) — تا justify-end متن‌ها را به پایین هیرو بچسباند؛
          h-full روی والدِ min-height درصدی حل نمی‌شود و متن بالای عکس می‌ماند */}
      <div className="relative min-h-[264px] mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col justify-end pb-8">
        {/* لیبل‌های بالای عنوان — فقط وضعیت و دسته‌بندی (سختی و مدت در نوار زیرِ عکس هستند) */}
        <div className="flex flex-wrap gap-2 mb-4">
          <StatusBadge status={p.status} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold h-6 text-[#1a1a1a]">
            <Tag className="size-3.5 text-[#1e3a63]" />
            دسته‌بندی: {p.category}
          </span>
        </div>
        <h1 className="font-display text-white text-[30px] md:text-[44px] leading-snug">{p.title}</h1>
        {/* زیرِ عنوان داخل عکس فقط لوکیشن می‌ماند — بقیهٔ اطلاعات در نوار زیرِ عکس آمده */}
        <p className="text-white/85 text-sm md:text-[15px] mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4 text-sun" />
            {[p.province, p.cityRegion || p.peakName].filter(Boolean).join(" · ")}
          </span>
        </p>
        {!faDateParts(p.startISO)?.past && p.status !== "به‌زودی" && p.status !== "لغو شده" && p.status !== "پایان یافته" && p.startISO && (
          <div className="mt-4">
            <Countdown
              iso={p.startISO}
              variant="inline"
              className="rounded-full bg-sun text-ink-on-sun px-4 h-8 text-[13px] shadow-card"
            />
          </div>
        )}
      </div>
    </section>
  );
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
        body: JSON.stringify({ programSlug: p.slug }),
      });
      if (res.status === 401) {
        openLogin("login");
        return;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (data?.ok) {
        setSubscribed(next);
        toast.success(next ? "ثبت شد؛ به‌محض شروع ثبت‌نام به شما اطلاع می‌دهیم." : "درخواست اطلاع‌رسانی لغو شد.");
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
        ثبت‌نام این برنامه هنوز شروع نشده است؛ به‌محض شروع ثبت‌نام به شما اطلاع داده خواهد شد.
      </p>
      <label className="mt-3 flex items-center gap-2.5 cursor-pointer select-none">
        <Checkbox
          checked={subscribed}
          disabled={loading}
          onCheckedChange={(v) => void toggle(v === true)}
          aria-label="می‌خواهم از شروع ثبت‌نام مطلع شوم"
        />
        <span className="text-[13px] font-medium text-ink/90">می‌خواهم از شروع ثبت‌نام مطلع شوم</span>
      </label>
    </div>
  );
}

/* Sticky info bar (audit: 5 zones, collapses on mobile to price + CTA) */
function StickyInfoBar({ program: p }: { program: Program }) {
  const [open, setOpen] = useState(false);
  const { user, openLogin } = useUi();
  const remaining = p.capacity - p.booked;
  const ended = isProgramEnded(p) || hasDeparturePassed(p.startISO);
  const running = !isProgramEnded(p) && p.status === "در حال اجرا";
  const upcoming = p.status === "به‌زودی";
  const isCancelledBar = p.status === "لغو شده";
  const isFinishedBar = p.status === "پایان یافته";
  const noScheduleBar = upcoming || isCancelledBar || isFinishedBar;
  const isFullBar = remaining <= 0 || p.status === "تکمیل ظرفیت";
  const alreadyBooked = useAlreadyBooked(p.slug);
  const tryOpen = () => {
    if (!user) {
      openLogin("login");
      return;
    }
    setOpen(true);
  };
  return (
    <>
      <div className="sticky top-16 lg:top-20 z-40 bg-background/95 backdrop-blur border-b border-line shadow-card print:hidden">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 h-16 flex items-center gap-4 justify-between">
          {/* نوار اطلاعات — هم‌اندازه و هم‌رنگ breadcrumb (text-xs / text-smoke).
              ترتیب: تاریخ برنامه (رفت تا برگشت) | مدت زمان | سختی.
              فقط لیبل سختی رنگ‌های پیش‌فرض خودش را نگه می‌دارد. */}
          <div className="hidden md:flex items-center gap-6 text-xs text-smoke">
            {!noScheduleBar && (
              <>
                <span className="inline-flex items-center gap-2">
                  <CalendarDays className="size-4 text-smoke" />
                  <b>
                    {p.startDateLabel} تا {p.endDateLabel}
                  </b>
                </span>
                <span className="w-px h-6 bg-line" />
              </>
            )}
            <span className="inline-flex items-center gap-2">
              <Clock3 className="size-4 text-smoke" />
              {toFa(p.durationDays)} روز / {toFa(p.nights)} شب
            </span>
            <span className="w-px h-6 bg-line" />
            <span className="inline-flex items-center gap-2">
              <span>سختی:</span>
              <DifficultyBadge difficulty={p.difficulty} />
            </span>
          </div>
          {upcoming ? (
            <Button
              variant="amber"
              className="shrink-0 gap-1.5"
              onClick={() => document.getElementById("notify-when-open")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            >
              <BellRing className="size-4" />
              اطلاع از شروع ثبت‌نام
            </Button>
          ) : isCancelledBar ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-bad-tint text-bad font-bold h-10 px-4 text-sm border border-bad/30">
              لغو شده
            </span>
          ) : isFinishedBar ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink/8 text-smoke font-bold h-10 px-4 text-sm border border-line">
              پایان یافته
            </span>
          ) : alreadyBooked ? (
            <Button variant="amber" className="shrink-0 gap-1.5" disabled>
              <CircleCheck className="size-4" />
              ثبت‌نام شما انجام شد
            </Button>
          ) : isFullBar ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-bad-tint text-bad font-bold h-10 px-4 text-sm border border-bad/30">
              تکمیل ظرفیت
            </span>
          ) : ended ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink/8 text-smoke font-bold h-10 px-4 text-sm border border-line">
              {running ? "در حال اجرا" : "پایان یافته"}
            </span>
          ) : (
            <Button variant="amber" className="shrink-0" onClick={tryOpen} disabled={isFullBar}>
              {isFullBar ? "تکمیل ظرفیت" : "ثبت‌نام در برنامه"}
            </Button>
          )}
        </div>
      </div>
      <BookingModal program={p} open={open} onOpenChange={setOpen} />
    </>
  );
}

/**
 * مسیر GPS و پروفایل ارتفاع برنامه — the ONLY GPS section of the page.
 * Renders the real GPX/KML Track uploaded from the admin panel via TrackView
 * (map + elevation profile computed from the SAME track). 404/unpublished or
 * missing track → renders nothing (no placeholder).
 */
function RealTrackSection({ trackSlug }: { trackSlug: string }) {
  const { data, isError } = useQuery({
    queryKey: ["track", trackSlug],
    queryFn: () => fetch(`/api/tracks/${encodeURIComponent(trackSlug)}`).then((r) => (r.ok ? (r.json() as Promise<{ track: TrackData }>) : null)),
    retry: false,
    staleTime: 60_000,
  });
  if (isError || !data?.track) return null;
  return (
    <section aria-labelledby="route">
      <h2 id="route" className="text-2xl text-forest-ink mb-4">مسیر GPS و پروفایل ارتفاع برنامه</h2>
      <TrackView track={data.track} />
    </section>
  );
}

/* ── امتیازدهی به برنامه — gated با requireAuth (منوی شناور ورود/ثبت‌نام) ── */
function ProgramRating({ slug, avg: avgProp, count: countProp }: { slug: string; avg: number; count: number }) {
  const { user, authHydrated, requireAuth } = useUi();
  const qc = useQueryClient();
  const [hover, setHover] = useState(0);
  const [pending, setPending] = useState<number | null>(null);

  const cacheKey = ["ratings", "program", slug, user?.name ?? null] as const;
  const { data } = useQuery({
    queryKey: cacheKey,
    queryFn: () =>
      fetch(`/api/ratings?kind=program&slug=${encodeURIComponent(slug)}&user=${encodeURIComponent(user?.name ?? "")}`).then(
        (r) => r.json() as Promise<{ avg: number; count: number; myRating: number }>
      ),
    enabled: authHydrated,
    staleTime: 30_000,
  });

  const avg = data?.avg ?? avgProp;
  const count = data?.count ?? countProp;
  const myRating = data?.myRating ?? 0;

  const rate = (e: React.MouseEvent, value: number) => {
    if (!requireAuth(e, "امتیاز به برنامه")) return;
    const name = user?.name ?? "";
    setPending(value); // optimistic fill
    fetch("/api/ratings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "program", slug, user: name, value }),
    })
      .then((r) => r.json() as Promise<{ ok: boolean; avg: number; count: number; myRating: number; error?: string }>)
      .then((d) => {
        if (d.ok) {
          toast.success("امتیاز شما ثبت شد.");
          qc.setQueryData(cacheKey, { avg: d.avg, count: d.count, myRating: d.myRating });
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
    <div className="bg-card rounded-2xl border border-line shadow-card p-5" aria-label="امتیاز به برنامه">
      <h3 className="font-bold text-forest-ink mb-3 flex items-center gap-2">
        <Star className="size-5" aria-hidden="true" />
        به این برنامه امتیاز بدهید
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

function Main({ program: p }: { program: Program }) {
  return (
    <main className="space-y-10 min-w-0">
      {/* درباره سفر — محتوای ویرایشگر متن (HTML یا متن سادهٔ قدیمی).
          متن و تیترش دقیقاً مثل «گزارش سفر» (صفحهٔ گزارش) است. */}
      <section aria-labelledby="about-trip">
        <h2 id="about-trip" className="text-2xl font-extrabold text-forest-ink mb-4">درباره سفر</h2>
        <RichHtml
          html={p.description}
          className="text-right text-[13px] md:text-sm leading-[2.5] text-smoke"
          plainClassName="space-y-5 text-right text-[13px] md:text-sm leading-[2.5] text-smoke"
        />
      </section>

      {/* وضعیت هوا و هشدار ایمنی — live Open-Meteo advisory */}
      <WeatherAdvisory peakName={p.peakName} />

      {/* روزشمار برنامه — فقط وقتی حداقل یک روز محتوا دارد رندر می‌شود — timeline markers on the RIGHT */}
      {p.itinerary.some((d) => d.title.trim() || d.desc.trim()) && (
        <section aria-labelledby="itinerary">
          <h2 id="itinerary" className="text-2xl text-forest-ink mb-5">روزشمار برنامه</h2>
          <ol className="relative border-r-2 border-forest/25 pr-6 space-y-6">
            {p.itinerary.map((d) => (
              <li key={d.day} className="relative">
                <span className="absolute -right-[37px] top-0 size-8 rounded-full bg-forest text-white grid place-items-center text-sm font-bold shadow-card">
                  {toFa(d.day)}
                </span>
                <div className="bg-card rounded-xl border border-line p-5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-[15.5px] text-ink leading-7">{d.title}</h3>
                    {/* ارتفاع صفر/ثبت‌نشده نمایش داده نمی‌شود */}
                    {Number(d.alt) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint text-forest-ink px-2.5 py-0.5 text-xs font-bold">
                        <Mountain className="size-3.5" />
                        {faNumber(d.alt)} متر
                      </span>
                    )}
                  </div>
                  {d.desc.trim() && <p className="text-sm text-smoke leading-7 mt-2">{d.desc}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* جدول اقامت و وعده‌ها — فقط وقتی حداقل یک اقامتگاه پر شده باشد رندر می‌شود */}
      {p.meals.some((m) => m.stay.trim() || (m.services ?? "").trim()) && (
        <section aria-labelledby="meals">
          <h2 id="meals" className="text-2xl text-forest-ink mb-4">جدول اقامت و وعده‌ها</h2>
          <div className="rounded-2xl border border-line bg-card overflow-hidden overflow-x-auto scrollbar-slim">
            <table className="w-full min-w-[520px] text-right text-sm">
              <thead>
                <tr className="bg-forest-tint text-forest-ink">
                  <th className="py-3 px-4 font-bold">شب</th>
                  <th className="py-3 px-4 font-bold">اقامت</th>
                  <th className="py-3 px-4 font-bold">خدمات و برنامه‌ها</th>
                </tr>
              </thead>
              <tbody>
                {p.meals.map((m, i) => (
                  <tr key={m.day} className={cn("border-t border-line", i % 2 === 1 && "bg-cream/60")}>
                    <td className="py-3 px-4 font-bold whitespace-nowrap text-forest-ink">{nightLabelFa(i)}</td>
                    <td className="py-3 px-4">{m.stay}</td>
                    <td className="py-3 px-4">{(m.services ?? "").trim() || legacyMealServices(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* لوازم مورد نیاز — فهرست ایستا (بدون تیک و چک‌باکس) */}
      <section aria-labelledby="gear">
        <h2 id="gear" className="text-2xl text-forest-ink mb-4">لوازم مورد نیاز</h2>
        <GearChecklist groups={p.gear} />
      </section>

      {/* مسیر GPS و پروفایل ارتفاع — فقط وقتی ترک مسیر اضافه شده باشد؛ در غیر این صورت هیچ‌چیز (حتی جای خالی) نمایش داده نمی‌شود */}
      {p.trackSlug ? <RealTrackSection trackSlug={p.trackSlug} /> : null}

      {/* سرپرست و مسئولین — از لیست اعضای گروه؛ بخش فقط وقتی سرپرست/مسئولی ثبت شده رندر می‌شود */}
      {(p.guide.name.trim() || (p.guide.crew?.length ?? 0) > 0) && (
        <section aria-labelledby="crew">
          <h2 id="crew" className="text-2xl text-forest-ink mb-4">سرپرست و مسئولین</h2>
          <div className="bg-card rounded-2xl border border-line p-5 flex flex-wrap items-center gap-6">
            {p.guide.name.trim() && (
              <div className="flex items-center gap-3">
                {p.guide.avatar ? (
                  <img
                    src={p.guide.avatar}
                    alt={p.guide.name}
                    className="size-14 rounded-full object-cover ring-3 ring-forest/30 ring-offset-2 ring-offset-cream"
                  />
                ) : (
                  <InitialsAvatar name={p.guide.name} size={56} ring />
                )}
                <div>
                  <div className="font-bold">{p.guide.name}</div>
                  {/* لیبل پروفایل — زیر نام */}
                  <div className="text-[12px] text-forest-ink mt-0.5">{p.guide.role?.trim() || "سرپرست برنامه"}</div>
                </div>
              </div>
            )}
            {(p.guide.crew?.length ?? 0) > 0 && (
              <>
                <span className="w-px h-10 bg-line hidden sm:block" />
                <div className="flex flex-wrap items-center gap-4">
                  {p.guide.crew!.map((c) => (
                    <div key={c.id || c.name} className="flex items-center gap-2.5">
                      {c.avatar ? (
                        <img
                          src={c.avatar}
                          alt={c.name}
                          className="size-11 rounded-full object-cover ring-2 ring-white"
                        />
                      ) : (
                        <InitialsAvatar name={c.name} size={44} className="ring-2 ring-white" />
                      )}
                      <div>
                        <div className="text-sm font-bold">{c.name}</div>
                        <div className="text-[12px] text-forest-ink mt-0.5">{c.label?.trim() || "مسئول برنامه"}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* سوالات متداول */}
      <section aria-labelledby="faq">
        <h2 id="faq" className="text-2xl text-forest-ink mb-4">سوالات متداول</h2>
        <Accordion type="single" collapsible className="bg-card rounded-2xl border border-line px-5">
          {p.faq.map((f, i) => (
            <AccordionItem key={i} value={`faq-${i}`} className="border-line last:border-0">
              <AccordionTrigger className="text-right text-[15px] font-bold hover:text-forest-ink hover:no-underline py-4">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-8 text-smoke">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* توصیه‌ها و خط قرمزها — D4: managed in admin، نمایش دو ستونه (سبز/قرمز) */}
      <section aria-labelledby="costs">
        <h2 id="costs" className="text-2xl text-forest-ink mb-4">توصیه‌ها و خط قرمزها</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-ok/30 bg-ok-tint p-5">
            <h3 className="font-bold text-ok flex items-center gap-2 mb-3">
              <CircleCheck className="size-5" />
              توصیه‌ها
            </h3>
            <ul className="space-y-2">
              {p.includes.map((it) => (
                <li key={it} className="flex items-start gap-2 text-sm text-ink/85 leading-7">
                  <Check className="size-4 text-ok mt-1 shrink-0" />
                  {it}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-bad/30 bg-bad-tint p-5">
            <h3 className="font-bold text-bad flex items-center gap-2 mb-3">
              <X className="size-5" />
              خط قرمزها
            </h3>
            <ul className="space-y-2">
              {p.excludes.map((it) => (
                <li key={it} className="flex items-start gap-2 text-sm text-ink/85 leading-7">
                  <Minus className="size-4 text-bad mt-1 shrink-0" />
                  {it}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}

function Sidebar({ program: p, similar }: { program: Program; similar: Program[] }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { user, openLogin } = useUi();
  const filled = p.capacity > 0 ? Math.round((p.booked / p.capacity) * 100) : 0;
  const remaining = p.capacity - p.booked;
  const ended = isProgramEnded(p) || hasDeparturePassed(p.startISO);
  const running = !isProgramEnded(p) && p.status === "در حال اجرا";
  const upcoming = p.status === "به‌زودی";
  const isCancelled = p.status === "لغو شده";
  const isFinished = p.status === "پایان یافته";
  const noSchedule = upcoming || isCancelled || isFinished;
  // تاریخ‌ها: پایان‌یافته هم اعزام/بازگشت/ساعت را نشان می‌دهد (تاریخ‌ها حفظ می‌شوند)؛ فقط به‌زودی و لغوشده پنهان‌اند
  const showSchedule = !upcoming && !isCancelled;
  const isFull = !noSchedule && (remaining <= 0 || p.status === "تکمیل ظرفیت");
  const hidePrice = p.status === "لغو شده" || p.status === "به‌زودی";
  const alreadyBooked = useAlreadyBooked(p.slug);

  const pageUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareText = `${p.title} | گروه کوهنوردی آلپ نوردان تهران`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      toast.success("لینک برنامه کپی شد.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("کپی لینک ممکن نشد.");
    }
  };

  /** Web Share sheet — falls back to copying the link. */
  const nativeShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: p.title, text: shareText, url: pageUrl });
        return;
      } catch {
        return; // user dismissed the sheet
      }
    }
    await copyLink();
  };

  const openShare = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const printPage = () => {
    toast.info("در پنجرهٔ چاپ، گزینهٔ «حالت پس‌زمینه» را روشن کنید تا تصاویر هم چاپ شوند.");
    setTimeout(() => window.print(), 350);
  };

  return (
    <aside className="space-y-6 lg:sticky lg:top-36 print:hidden">
      {/* Booking card */}
      <div className="bg-card rounded-2xl border border-line shadow-card p-5" aria-label="رزرو برنامه">
        <h3 className="text-lg font-bold text-forest-ink">هزینه ثبت‌نام</h3>
        <div className="mt-3.5 space-y-2.5 text-[15px]">
          <div className="flex items-center justify-between">
            <span className="text-smoke">اعضای گروه</span>
            <span className="font-extrabold text-forest-ink">{hidePrice ? "—" : faPrice(p.priceMember)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-smoke">مهمان</span>
            <span className="font-medium text-ink/80">{hidePrice ? "—" : faPrice(p.priceGuest)}</span>
          </div>
        </div>

        {!noSchedule && !isFull && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[13px] mb-2">
              <span className="text-smoke">ظرفیت: {toFa(p.booked)} از {toFa(p.capacity)} تکمیل شده</span>
              <span className={cn("font-bold", remaining <= 3 ? "text-bad" : "text-forest-ink")}>
                {remaining > 0 ? `${toFa(remaining)} جای مانده` : "تکمیل"}
              </span>
            </div>
            <Progress value={filled} className="h-2 bg-sand [&>div]:bg-sun" aria-label={`ظرفیت تکمیل‌شده ${toFa(filled)} درصد`} />
          </div>
        )}

        {upcoming ? (
          <NotifyWhenOpen program={p} />
        ) : isCancelled ? (
          <div className="mt-5 rounded-xl bg-bad-tint border border-bad/30 p-3.5 text-center text-sm font-bold text-bad">
            این برنامه لغو شده است و ثبت‌نام آن انجام نمی‌شود.
          </div>
        ) : isFinished ? (
          <div className="mt-5 rounded-xl bg-ink/5 border border-line p-3.5 text-center text-sm font-bold text-smoke">
            این برنامه پایان یافته است.
          </div>
        ) : alreadyBooked ? (
          <Button variant="amber" className="w-full h-12 mt-5 text-base gap-2" disabled>
            <CircleCheck className="size-5" />
            ثبت‌نام شما انجام شد
          </Button>
        ) : isFull ? (
          <div className="mt-5 rounded-xl bg-bad-tint border border-bad/30 p-3.5 text-center text-sm font-bold text-bad">
            ظرفیت این برنامه تکمیل است.
          </div>
        ) : ended ? (
          <div className="mt-5 rounded-xl bg-ink/5 border border-line p-3.5 text-center text-sm font-bold text-smoke">
            {running ? "این برنامه در حال اجراست و ثبت‌نام آن بسته شده است." : "تاریخ این برنامه گذشته و ثبت‌نام آن بسته شده است."}
          </div>
        ) : (
          <Button variant="amber" className="w-full h-12 mt-5 text-base" onClick={() => { if (!user) { openLogin("login"); return; } setOpen(true); }}>
            ثبت‌نام در برنامه
          </Button>
        )}
        {showSchedule && !!p.regDeadlineLabel && (
          <p className="text-xs text-smoke text-center mt-3 flex items-center justify-center gap-1.5">
            <Clock3 className="size-3.5" />
            مهلت ثبت‌نام: {p.regDeadlineLabel}
          </p>
        )}

        {/* 8-d — تاریخ اعزام + بازگشت (به‌زودی و لغوشده پنهان‌اند؛ پایان‌یافته نشان داده می‌شود) */}
        {showSchedule && !!p.startISO && !!faWeekdayDate(p.startISO.slice(0, 10)) && (
          <div className="mt-3 space-y-2">
            <div className="rounded-xl bg-forest-tint border border-forest/20 px-3.5 py-2.5 flex items-center justify-between text-[13px]">
              <span className="text-smoke inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5 text-forest-ink" />
                اعزام
              </span>
              <b className="text-forest-ink">{faWeekdayDate(p.startISO.slice(0, 10))}</b>
            </div>
            {p.endISO && faWeekdayDate(p.endISO) && (
              <div className="rounded-xl bg-forest-tint border border-forest/20 px-3.5 py-2.5 flex items-center justify-between text-[13px]">
                <span className="text-smoke inline-flex items-center gap-1.5">
                  <Undo2 className="size-3.5 text-forest-ink" />
                  بازگشت
                </span>
                <b className="text-forest-ink">{faWeekdayDate(p.endISO)}</b>
              </div>
            )}
          </div>
        )}

        {showSchedule && p.departureTime === DEPARTURE_TIME_TBD ? (
          <div className="mt-3 rounded-xl bg-forest-tint border border-forest/20 px-3.5 py-2.5 flex items-center justify-between text-[13px]">
            <span className="text-smoke inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5 text-forest-ink" />
              ساعت حرکت
            </span>
            <b className="text-forest-ink">در گروه اعلام می‌شود</b>
          </div>
        ) : showSchedule && p.departureTime ? (
          <div className="mt-3 rounded-xl bg-forest-tint border border-forest/20 px-3.5 py-2.5 flex items-center justify-between text-[13px]">
            <span className="text-smoke inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5 text-forest-ink" />
              ساعت حرکت
            </span>
            <b className="text-forest-ink tabular-fa">{p.departureTime}</b>
          </div>
        ) : null}
      </div>

      {/* امتیاز به این برنامه — auth-gated interactive rating */}
      <ProgramRating slug={p.slug} avg={p.rating} count={p.reviewsCount} />

      {/* چک‌لیست مدارک — D7: static, non-interactive (clicks never toggle) */}
      <div className="bg-card rounded-2xl border border-line shadow-card p-5">
        <h3 className="font-bold text-forest-ink mb-1 flex items-center gap-2">
          <FileCheck2 className="size-5" />
          چک‌لیست مدارک
        </h3>
        <p className="text-[11.5px] text-smoke mb-3.5 leading-5">مدارک الزامی برای حضور در برنامه — هنگام مراجعه به دفتر همراه داشته باشید.</p>
        <ul className="space-y-2">
          {["کارت ملی", "بیمه ورزشی معتبر", "گواهی سلامت", "گواهی گذراندن دوره کارآموزی"].map((d) => (
            <li key={d} className="flex items-center gap-2.5 rounded-lg bg-sand/60 border border-line/70 px-3 py-2 text-[13.5px] text-ink select-none" aria-label={`${d} — مدرک الزامی`}>
              <span className="size-5 rounded-md bg-forest-tint grid place-items-center shrink-0" aria-hidden="true">
                <FileCheck2 className="size-3.5 text-forest-ink" />
              </span>
              {d}
            </li>
          ))}
        </ul>
      </div>

      {/* اشتراک‌گذاری — هر دکمه مقصد واقعی خودش را باز می‌کند */}
      <div className="bg-card rounded-2xl border border-line shadow-card p-5">
        <h3 className="font-bold text-forest-ink mb-3 flex items-center gap-2">
          <Share2 className="size-5" />
          اشتراک‌گذاری
        </h3>
        <div className="grid grid-cols-4 gap-2">
          {[
            {
              Icon: Send,
              label: "تلگرام",
              cls: "hover:bg-lake-tint hover:text-lake",
              go: () => openShare(`https://t.me/share/url?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(shareText)}`),
            },
            {
              Icon: MessageCircle,
              label: "واتساپ",
              cls: "hover:bg-ok-tint hover:text-ok",
              go: () => openShare(`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${pageUrl}`)}`),
            },
            {
              Icon: Share2,
              label: "اشتراک‌گذاری",
              cls: "hover:bg-sun-tint hover:text-sun-deep",
              go: () => void nativeShare(),
            },
            {
              Icon: Link2,
              label: "کپی لینک",
              cls: "hover:bg-forest-tint hover:text-forest-ink",
              go: () => void copyLink(),
            },
          ].map(({ Icon, label, cls, go }) => (
            <button
              key={label}
              onClick={go}
              aria-label={label}
              title={label}
              className={cn("h-11 rounded-xl border border-line grid place-items-center text-smoke transition-colors", cls)}
            >
              <Icon className="size-5" />
            </button>
          ))}
        </div>
        {copied && <p className="text-xs text-ok mt-2.5 flex items-center gap-1"><CircleCheck className="size-3.5" /> لینک کپی شد</p>}
        <button
          onClick={printPage}
          className="mt-2 w-full h-11 rounded-xl border border-line text-smoke hover:bg-sand hover:text-ink transition-colors flex items-center justify-center gap-2 text-sm font-medium"
        >
          <Printer className="size-4.5" />
          چاپ برنامه (PDF)
        </button>
      </div>

      {/* برنامه‌های مشابه */}
      {similar.length > 0 && (
        <div className="bg-card rounded-2xl border border-line shadow-card p-5">
          <h3 className="font-bold text-forest-ink mb-3">برنامه‌های مشابه</h3>
          <div className="space-y-3">
            {similar.map((s) => (
              <ProgramMiniCard key={s.id} program={s} />
            ))}
          </div>
        </div>
      )}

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
  const isHard = p.difficulty === "دشوار" || p.difficulty === "فنی";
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
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
                <b className="text-forest-ink">{faPrice(p.priceMember * guests)}</b>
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
                {p.title} — {p.startDateLabel}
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
                <b className="text-forest-ink">{faPrice(p.priceMember * guests)}</b>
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
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div>
      <div className="rounded-2xl border border-line bg-gradient-to-l from-forest-tint to-card p-4 md:p-5 flex flex-wrap items-center gap-4 mb-4">
        <div className="flex-1 min-w-[220px]">
          <b className="text-forest-ink text-[15px]">لوازم مورد نیاز این سفر</b>
          <p className="text-xs text-smoke mt-1.5 leading-6">
            این فهرست بر پایهٔ تجربهٔ سرپرستان گروه تنظیم شده است؛ پیش از حرکت آن را بازبینی کنید.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-forest text-white text-xs font-bold px-3.5 py-1.5 tabular-fa">
          <PackageCheck className="size-4" />
          {toFa(total)} قلم
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {groups.map((g) => (
          <div key={g.group} className="bg-card rounded-xl border border-line p-4">
            <h3 className="font-bold text-[15px] text-forest-ink mb-3 flex items-center justify-between gap-2">
              {g.group}
              <span className="text-[11px] font-bold rounded-full bg-sand text-smoke px-2 py-0.5 tabular-fa">
                {toFa(g.items.length)} قلم
              </span>
            </h3>
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1">
              {g.items.map((it) => (
                <li key={it} className="flex items-start gap-2.5 px-2 py-1 -mx-2 text-[13.5px] text-ink/90">
                  <span aria-hidden="true" className="mt-[9px] size-1.5 rounded-full bg-sun shrink-0" />
                  <span className="leading-6">{it}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
