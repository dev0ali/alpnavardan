"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, Clock3, FileCheck2, FileBadge, RefreshCcw, LogIn, CalendarDays, Mountain, Trophy, Sprout, Award, Crown, QrCode, Medal, Heart, Backpack, Footprints, UserRound, CalendarX2, Ban, BookOpen, ScrollText, Phone, Tag } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { InitialsAvatar, EmptyState } from "@/components/site/ui-bits";
import { PROGRAM_FALLBACK_IMAGE } from "@/lib/images";
import { AccountSettings } from "@/components/site/account-settings";
import { MemberDocs } from "@/components/site/member-docs";
import { TrackingQr } from "@/components/site/qr-code";
import { SummitCertificateDialog, CertificateDocument, type CertBooking } from "@/components/site/certificate";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { useWishlist } from "@/lib/wishlist";
import { useGear } from "@/lib/gear";
import { useReading } from "@/lib/reading";
import { useUnlocked, achievementProgress, GEAR_FULL_ITEMS } from "@/lib/achievements";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { Program, Report } from "@/lib/types";

interface MyBooking {
  id: string;
  guests: number;
  trackingCode: string;
  createdAt: string;
  fullName: string;
  status?: string;
  cancelledAt?: string | null;
  program: {
    slug: string;
    title: string;
    peakName: string;
    image: string;
    startDateLabel: string;
    endDateLabel: string;
    startISO: string;
    status: string;
    difficulty: string;
    durationDays: number;
    priceMember: number;
    maxAlt: number;
    guide: { name: string; role: string } | null;
  } | null;
}

const isCancelled = (b: MyBooking) => b.status === "لغوشده";

/** Self-service لغو closes 7 days before departure — then it's «تماس با گروه». */
const CANCEL_CUTOFF_DAYS = 7;
function canSelfCancel(startISO?: string): boolean {
  if (!startISO) return true;
  const start = new Date(startISO).getTime();
  if (!Number.isFinite(start)) return true;
  return start - Date.now() > CANCEL_CUTOFF_DAYS * 86_400_000;
}


/* ── سطوح عضویت — gamification ladder based on registered climbs ── */
const LEVELS = [
  { min: 0, name: "کوهنورد تازه‌کار", Icon: Sprout, note: "اولین قدم‌ها در کوهستان" },
  { min: 1, name: "کوهنورد", Icon: Mountain, note: "رسمی راه افتادید!" },
  { min: 3, name: "قله‌پیما", Icon: Trophy, note: "سه صعود پشت‌سرهم — آفرین" },
  { min: 5, name: "آلپ نوردان طلایی", Icon: Crown, note: "افتخار گروه ما هستید" },
] as const;

function levelFor(count: number) {
  let idx = 0;
  LEVELS.forEach((l, i) => {
    if (count >= l.min) idx = i;
  });
  const current = LEVELS[idx];
  const next = LEVELS[idx + 1] ?? null;
  const base = current.min;
  const span = next ? next.min - base : 1;
  const progress = next ? Math.min(100, ((count - base) / span) * 100) : 100;
  return { current, next, progress, idx };
}

/* ── دستاوردها — badge board fed by real user activity ── */
const ACH_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  member: UserRound,
  "wishlist-1": Heart,
  "wishlist-3": Heart,
  "articles-3": BookOpen,
  "reports-2": ScrollText,
  "gear-full": Backpack,
  "booking-1": Footprints,
  "booking-3": Award,
};

const TIER_FA: Record<string, string> = {
  bronze: "برنزی",
  silver: "نقره‌ای",
  gold: "طلایی",
};

const TIER_CHIP: Record<string, string> = {
  bronze: "bg-sun/15 text-[#8a5f0a] border-sun/40",
  silver: "bg-ink/5 text-smoke border-line",
  gold: "bg-sun/20 text-[#a06a08] border-sun/50",
};

function AchievementsBoard({ bookingsCount }: { bookingsCount: number }) {
  const userSignedIn = !!useUi((s) => s.user);
  const wishlistCount = useWishlist((s) => s.slugs).length;
  const gearDone = useGear((s) => s.done);
  // primitive selectors only — object-allocating selectors break useSyncExternalStore
  const reportsRead = useReading((s) => s.reports.length);
  const articlesRead = useReading((s) => s.articles.length);
  const gearFull = Object.values(gearDone).some((items) => items.length >= GEAR_FULL_ITEMS);
  const celebrated = useUnlocked((s) => s.unlocked);
  const list = achievementProgress(
    {
      userSignedIn,
      wishlistCount,
      gearFull,
      bookingsCount,
      reportsRead,
      articlesRead,
    },
    celebrated
  );
  const earned = list.filter((a) => a.done).length;

  return (
    <section aria-label="دستاوردها" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-2xl text-forest-ink flex items-center gap-2">
          <Medal className="size-6 text-sun" />
          دستاوردهای شما
        </h2>
        <span className="text-sm text-smoke">
          {toFa(earned)} از {toFa(list.length)} نشان کسب شده
        </span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {list.map((a) => {
          const Icon = ACH_ICON[a.id] ?? Medal;
          return (
            <div
              key={a.id}
              className={cn(
                "relative rounded-2xl border p-4 flex flex-col items-center text-center gap-2.5 transition-all",
                a.done ? "bg-card border-forest/30 shadow-card" : "bg-background/60 border-line"
              )}
            >
              {a.done && <BadgeCheck className="absolute top-3 left-3 size-4.5 text-ok" aria-hidden="true" />}
              <div
                className={cn(
                  "size-14 rounded-full grid place-items-center border",
                  a.done ? TIER_CHIP[a.tier] : "bg-ink/5 text-smoke/50 border-line"
                )}
                aria-hidden="true"
              >
                <Icon className="size-6" />
              </div>
              <div className="flex-1">
                <div className={cn("text-sm font-bold", a.done ? "text-forest-ink" : "text-smoke")}>{a.title}</div>
                <p className="text-[11.5px] text-smoke leading-5 mt-1">{a.description}</p>
              </div>
              {a.done ? (
                <span className={cn("text-[10.5px] font-bold rounded-full border px-2.5 py-0.5", TIER_CHIP[a.tier])}>
                  کسب شد — نشان {TIER_FA[a.tier]}
                </span>
              ) : (
                <div className="w-full" aria-label={`پیشرفت ${a.title}`}>
                  <Progress value={(a.value / a.goal) * 100} className="h-1.5 bg-line" />
                  <span className="text-[10px] text-smoke mt-1 block tabular-fa">
                    {toFa(a.value)} از {toFa(a.goal)}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ProfileView() {
  const { user, openLogin } = useUi();
  const session = useAuth((s) => s.user);
  const qc = useQueryClient();

  // همگام‌سازی نشست با سرور در هر باز شدن پروفایل — ادیت برچسب/نقش از پنل ادمین
  // بدون خروج/ورود مجدد همین‌جا دیده می‌شود.
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (!r.ok) return;
        const d = (await r.json()) as { ok?: boolean; user?: import("@/lib/admin-auth-client").SessionUser };
        if (d?.ok && d.user) {
          useAuth.getState().setUser(d.user);
          useUi.getState().setUser({ name: d.user.fullName, phone: d.user.phone, email: d.user.email || undefined });
        }
      })
      .catch(() => {});
  }, []);

  const { data: bookingsData } = useQuery({
    queryKey: ["bookings", user?.phone],
    queryFn: () => fetch(`/api/bookings?phone=${encodeURIComponent(user!.phone)}`).then((r) => r.json() as Promise<{ items: MyBooking[] }>),
    enabled: !!user,
  });
  const { data: programsData } = useQuery({ queryKey: ["programs", "mine"], queryFn: () => fetch("/api/programs?pageSize=3").then((r) => r.json() as Promise<{ items: Program[] }>) });
  const { data: reportsData } = useQuery({ queryKey: ["reports", "mine"], queryFn: () => fetch("/api/reports?limit=2").then((r) => r.json() as Promise<{ items: Report[] }>) });
  const [notif, setNotif] = useState(true);
  const [sms, setSms] = useState(false);
  const [certFor, setCertFor] = useState<MyBooking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<MyBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  /** لغو ثبت‌نام — frees the seats server-side and refreshes every count. */
  const doCancel = async () => {
    if (!cancelTarget || !user) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/booking/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingCode: cancelTarget.trackingCode, phone: user.phone }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
      if (!res.ok) {
        toast.error(data?.error ?? "لغو ثبت‌نام ممکن نشد.");
      } else {
        toast.success(data?.message ?? "ثبت‌نام لغو شد.");
        void qc.invalidateQueries({ queryKey: ["bookings"] });
        void qc.invalidateQueries({ queryKey: ["programs"] });
        setCancelTarget(null);
      }
    } catch {
      toast.error("خطای شبکه — دوباره تلاش کنید.");
    } finally {
      setCancelling(false);
    }
  };

  const realBookings = bookingsData?.items ?? [];
  // Cancelled registrations don't count toward levels, stats or achievements.
  const confirmedBookings = realBookings.filter((b) => (b.status ?? "تاییدشده") === "تاییدشده");
  const activePrograms = confirmedBookings.filter((b) => b.program && b.program.status !== "به‌زودی").length;
  const level = levelFor(confirmedBookings.length);
  const LevelIcon = level.current.Icon;
  const NextIcon = level.next?.Icon;

  if (!user) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-20">
        <EmptyState
          title="برای مشاهده پروفایل، وارد شوید"
          text="با شماره موبایل و کد یک‌بارمصرف وارد حساب خود شوید."
          actionLabel="ورود / ثبت‌نام"
          onAction={() => openLogin()}
        />
        <div className="flex justify-center mt-6">
          <span className="inline-flex items-center gap-2 text-sm text-smoke">
            <LogIn className="size-4" />
            حساب نمایشی با کد ۱۲۳۴ در دسترس است
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-10 animate-in-fa">
      {/* Profile header card */}
      <div className="bg-gradient-to-l from-forest to-forest-deep rounded-2xl p-6 md:p-8 text-white flex flex-wrap items-center gap-5 shadow-card relative overflow-hidden">
        {/* decorative ridge glow */}
        <div aria-hidden="true" className="absolute -left-14 -bottom-16 size-56 rounded-full bg-sun/10 blur-2xl" />
        {session?.avatar ? (
          <img
            src={session.avatar}
            alt={`عکس پروفایل ${user.name}`}
            className="size-24 rounded-full object-cover ring-3 ring-white/40 ring-offset-4 ring-offset-forest"
          />
        ) : (
          <InitialsAvatar name={user.name} size={96} className="ring-3 ring-white/40 ring-offset-4 ring-offset-forest" />
        )}
        <div className="flex-1 min-w-[200px]">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl leading-none pt-1.5">{user.name}</h1>
            {session?.label ? (
              <span
                className="rounded-full text-xs font-bold px-3 py-1 inline-flex items-center gap-1.5"
                style={session.labelColor ? { backgroundColor: session.labelColor, color: "#fff" } : undefined}
              >
                <Tag className="size-3.5" />
                {session.label}
              </span>
            ) : (
              <span className="rounded-full bg-sun text-ink-on-sun text-xs font-bold px-3 py-1 inline-flex items-center gap-1.5">
                <LevelIcon className="size-3.5" />
                {level.current.name}
              </span>
            )}
          </div>
          <p className="text-white/75 text-sm mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
            <span>عضو از دی ۱۴۰۲</span>
            <span>شماره عضویت: {toFa("1024")}</span>
            <span dir="ltr">{toFa(user.phone)}</span>
          </p>
          {session?.bio ? (
            <p className="mt-2.5 max-w-md rounded-xl bg-white/10 px-3.5 py-2.5 text-[13px] leading-7 text-white/90">
              {session.bio}
            </p>
          ) : null}
          {/* level progress */}
          <div className="mt-4 max-w-sm">
            <div className="flex items-center justify-between text-xs text-white/70 mb-1.5">
              <span className="inline-flex items-center gap-1">
                {NextIcon ? (
                  <>
                    {toFa(Math.max(0, level.next!.min - confirmedBookings.length))} صعود تا سطح «{level.next!.name}»
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Crown className="size-3.5 text-sun" />
                    بالاترین سطح — آفرین!
                  </span>
                )}
              </span>
              <span className="tabular-fa">{toFa(confirmedBookings.length)} صعود</span>
            </div>
            <Progress value={level.progress} className="h-2 bg-white/15 [&>div]:bg-sun" aria-label="پیشرفت سطح عضویت" />
          </div>
        </div>
        <div className="flex gap-3">
          <div className="bg-white/10 rounded-xl px-5 py-3.5 text-center min-w-[92px]">
            <div className="font-display text-2xl pt-1">{toFa(confirmedBookings.length)}</div>
            <div className="text-xs text-white/70 mt-1">صعود ثبت‌شده</div>
          </div>
          <div className="bg-white/10 rounded-xl px-5 py-3.5 text-center min-w-[92px]">
            <div className="font-display text-2xl pt-1">{toFa(activePrograms)}</div>
            <div className="text-xs text-white/70 mt-1">برنامه فعال</div>
          </div>
        </div>
      </div>

      {/* دستاوردها — badges from real activity across the site */}
      <AchievementsBoard bookingsCount={confirmedBookings.length} />

      {/* Tabs */}
      <Tabs defaultValue="programs" dir="rtl" className="mt-8">
        <TabsList className="bg-card border border-line h-auto p-1.5 rounded-xl flex-wrap justify-start gap-1">
          {[
            ["programs", "برنامه‌های من"],
            ["reports", "گزارش‌های من"],
            ["docs", "مدارک"],
            ["settings", "تنظیمات"],
          ].map(([v, label]) => (
            <TabsTrigger
              key={v}
              value={v}
              className="data-[state=active]:bg-forest data-[state=active]:text-white rounded-lg px-4 py-2 text-sm"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="programs" className="mt-6 space-y-3">
          {realBookings.length > 0 ? (
            <>
              <p className="text-xs text-ok flex items-center gap-1.5">
                <BadgeCheck className="size-4" />
                ثبت‌نام‌های واقعی شما با این شماره موبایل ({toFa(realBookings.length)} مورد)
              </p>
              {realBookings.map((b) =>
                b.program ? (
                  <div
                    key={b.id}
                    className={cn(
                      "bg-card rounded-xl border p-4 flex flex-wrap items-center gap-4 transition-colors",
                      isCancelled(b) ? "border-line bg-card/60" : "border-line hover:border-forest/30"
                    )}
                  >
                    <div className="relative w-16 h-12 rounded-lg overflow-hidden shrink-0">
                      <img
                        src={b.program.image || PROGRAM_FALLBACK_IMAGE}
                        alt={b.program.title}
                        className={cn("absolute inset-0 w-full h-full object-cover", isCancelled(b) && "grayscale opacity-70")}
                      />
                    </div>
                    <div className="flex-1 min-w-[220px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={cn("font-bold text-[15px]", isCancelled(b) && "text-smoke")}>{b.program.title}</h3>
                        {isCancelled(b) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sand text-smoke text-[11px] font-bold px-2.5 py-0.5">
                            <Ban className="size-3" />
                            لغو شده
                          </span>
                        ) : (b.status ?? "تاییدشده") === "تاییدشده" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint text-ok text-[11px] font-bold px-2.5 py-0.5">
                            <BadgeCheck className="size-3" />
                            تاییدشده
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint text-[#8a5f0a] text-[11px] font-bold px-2.5 py-0.5">
                            <Clock3 className="size-3" />
                            در حال بررسی
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-smoke mt-1 flex flex-wrap gap-x-3">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3.5" />
                          {b.program.startDateLabel}
                        </span>
                        <span>{toFa(b.guests)} نفر</span>
                        <span>کد پیگیری: {toFa(b.trackingCode)}</span>
                      </p>
                    </div>
                    <span
                      className="hidden sm:grid place-items-center cursor-help"
                      title="کد QR پیگیری — در ورودی گروه اسکن می‌شود"
                    >
                      <TrackingQr value={b.trackingCode} size={56} />
                      <span className="sr-only">کد QR پیگیری {toFa(b.trackingCode)}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {!isCancelled(b) && (
                        <>
                          {(b.status ?? "تاییدشده") === "تاییدشده" && (
                            <button
                              onClick={() => setCertFor(b)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-forest/30 bg-forest-tint px-3 h-9 text-sm font-bold text-forest-ink hover:bg-forest hover:text-white hover:border-forest transition-colors"
                              title="گواهی ثبت‌نام قابل چاپ"
                            >
                              <FileBadge className="size-4" />
                              گواهی
                            </button>
                          )}
                          {canSelfCancel(b.program.startISO) ? (
                            <button
                              onClick={() => setCancelTarget(b)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 h-9 text-sm font-medium text-smoke hover:text-bad hover:border-bad/40 hover:bg-bad-tint transition-colors"
                              title="لغو ثبت‌نام و آزادسازی ظرفیت"
                            >
                              <CalendarX2 className="size-4" />
                              لغو
                            </button>
                          ) : (
                            <a
                              href="tel:+982188776655"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sun/60 bg-sun-tint px-3 h-9 text-sm font-bold text-[#8a5f0a] hover:bg-sun/20 transition-colors"
                              title={`کمتر از ${toFa(CANCEL_CUTOFF_DAYS)} روز تا آغاز برنامه — لغو فقط تلفنی`}
                            >
                              <Phone className="size-4" />
                              تماس با گروه
                            </a>
                          )}
                        </>
                      )}
                      <a href={`/programs/${b.program.slug}`} className="text-sm font-bold text-forest-ink hover:underline underline-offset-4">
                        جزئیات ‹
                      </a>
                    </div>
                  </div>
                ) : null
              )}
            </>
          ) : (
            <>
              {(programsData?.items ?? []).map((p) => (
                <div key={p.id} className="bg-card rounded-xl border border-line p-4 flex flex-wrap items-center gap-4">
                  <div className="flex-1 min-w-[220px]">
                    <h3 className="font-bold text-[15px]">{p.title}</h3>
                    <p className="text-xs text-smoke mt-1 flex flex-wrap gap-x-3">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="size-3.5" />
                        {p.startDateLabel}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mountain className="size-3.5" />
                        {p.cityRegion || p.peakName}
                      </span>
                    </p>
                  </div>
                  <span className={cn(
                    "rounded-full px-3 py-1 text-xs font-bold",
                    p.status === "در حال ثبت‌نام" ? "bg-lake-tint text-lake" : p.status === "در حال اجرا" ? "bg-sun-tint text-sun-deep" : "bg-sand text-smoke"
                  )}>
                    {p.status}
                  </span>
                  <a href={`/programs/${p.slug}`} className="text-sm font-bold text-forest-ink hover:underline underline-offset-4">
                    جزئیات ‹
                  </a>
                </div>
              ))}
              <p className="text-xs text-smoke">هنوز ثبت‌نامی با این شماره ثبت نشده؛ موارد بالا پیشنهادهای فعال است. با ثبت‌نام در یک برنامه، اینجا نمایش داده می‌شود.</p>
            </>
          )}
        </TabsContent>

        <TabsContent value="reports" className="mt-6 space-y-3">
          {(reportsData?.items ?? []).map((r) => (
            <div key={r.id} className="bg-card rounded-xl border border-line p-4 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-[220px]">
                <h3 className="font-bold text-[15px]">{r.title}</h3>
                <p className="text-xs text-smoke mt-1">{r.dateLabel} · {r.programTitle}</p>
              </div>
              <a href={`/reports/${r.slug}`} className="text-sm font-bold text-forest-ink hover:underline underline-offset-4">
                مطالعه گزارش ‹
              </a>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="docs" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-3">مدارک من</h2>
          <MemberDocs />
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-3">تنظیمات حساب</h2>
          <AccountSettings />
          <div className="bg-card rounded-xl border border-line divide-y divide-line max-w-xl mt-6">
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">اطلاع‌رسانی برنامه‌های جدید</h3>
                <p className="text-xs text-smoke mt-0.5">دریافت ایمیل هنگام انتشار برنامه‌های تازه</p>
              </div>
              <Switch checked={notif} onCheckedChange={setNotif} />
            </div>
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">پیامک یادآوری</h3>
                <p className="text-xs text-smoke mt-0.5">یادآوری ۴۸ ساعت پیش از آغاز برنامه‌ها</p>
              </div>
              <Switch checked={sms} onCheckedChange={setSms} />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <SummitCertificateDialog open={!!certFor} onOpenChange={(v) => !v && setCertFor(null)} booking={certFor as CertBooking | null} />

      {/* لغو ثبت‌نام — confirmation guard before freeing the seats */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)} dir="rtl">
        <AlertDialogContent className="sm:max-w-[420px]">
          <AlertDialogHeader className="text-right">
            <AlertDialogTitle className="text-forest-ink flex items-center gap-2">
              <CalendarX2 className="size-5 text-bad" />
              لغو ثبت‌نام در «{cancelTarget?.program?.title}»؟
            </AlertDialogTitle>
            <AlertDialogDescription className="leading-7">
              با لغو، {cancelTarget ? toFa(cancelTarget.guests) : ""} نفرِ جایگاه شما برای سایر کوهنوردان آزاد می‌شود
              و این ثبت‌نام دیگر در فهرست صعودهای شما شمرده نمی‌شود.
              {cancelTarget && (
                <span className="block mt-2 text-xs text-smoke">
                  کد پیگیری: {toFa(cancelTarget.trackingCode)} · {cancelTarget.program?.startDateLabel}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-row-reverse sm:justify-start">
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void doCancel();
              }}
              disabled={cancelling}
              className="bg-bad text-white hover:bg-bad/90 focus-visible:ring-bad/40"
            >
              {cancelling ? "در حال لغو…" : "بله، لغو کن"}
            </AlertDialogAction>
            <AlertDialogCancel disabled={cancelling} className="mt-0 sm:mt-0">
              انصراف
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Print-only certificate copy — lives OUTSIDE the scrollable/transformed
          dialog so Chrome prints it complete from the top of the page. Hidden
          on screen, promoted to the only visible element via @media print. */}
      {certFor && (
        <div className="cert-print-copy hidden" aria-hidden="true">
          <CertificateDocument booking={certFor as CertBooking} />
        </div>
      )}
    </div>
  );
}
