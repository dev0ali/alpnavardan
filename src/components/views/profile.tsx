"use client";

import { useEffect, useState, Fragment } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, Clock3, ChevronDown, ChevronRight, ChevronLeft, FileCheck2, RefreshCcw, LogIn, CalendarDays, Mountain, Trophy, Sprout, Award, Crown, Medal, Heart, Backpack, Footprints, UserRound, CalendarX2, Ban, BookOpen, ScrollText, Tag, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { InitialsAvatar, EmptyState } from "@/components/site/ui-bits";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { programFallbackImage } from "@/components/site/cards";
import { AccountSettings } from "@/components/site/account-settings";
import { AccountSecurity } from "@/components/site/security-settings";
import { NotificationInbox } from "@/components/site/notification-inbox";
import { MemberBotsAccess } from "@/components/site/member-bots";
import { MemberDocs } from "@/components/site/member-docs";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { useSettings } from "@/lib/use-settings";
import { useWishlist } from "@/lib/wishlist";
import { useGear } from "@/lib/gear";
import { useReading } from "@/lib/reading";
import { useUnlocked, achievementProgress, GEAR_FULL_ITEMS } from "@/lib/achievements";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { Program } from "@/lib/types";

interface MyBooking {
  id: string;
  guests: number;
  trackingCode: string;
  createdAt: string;
  fullName: string;
  /** موبایل و ایمیل ثبت‌شده در فرم ثبت‌نام */
  phone: string;
  email: string;
  status?: string;
  cancelledAt?: string | null;
  /** اعضای همراه (JSON) — مثل پنل ادمین، فقط نمایشی */
  companionsJson: string;
  hasVehicle: boolean;
  note: string;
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

/** لیبل وضعیت زمانی ثبت‌نام — روزهای مانده تا شروع، در حال اجرا، پایان‌یافته یا انصراف. */
function startCountdown(b: MyBooking): { text: string; tone: "info" | "ok" | "muted" } {
  if (isCancelled(b)) return { text: "انصراف از برنامه", tone: "muted" };
  const status = b.program?.status;
  if (status === "پایان یافته" || status === "لغو شده") return { text: status, tone: "muted" };
  const start = new Date(b.program?.startISO ?? "").getTime();
  if (Number.isFinite(start)) {
    const days = Math.ceil((start - Date.now()) / 86_400_000);
    if (days > 0) return { text: `${toFa(days)} روز تا شروع برنامه`, tone: "info" };
    const duration = Math.max(1, b.program?.durationDays ?? 1);
    if (Date.now() > start + duration * 86_400_000) return { text: "پایان یافته", tone: "muted" };
    return { text: "در حال اجرا", tone: "ok" };
  }
  return { text: status || "—", tone: "muted" };
}

const COUNTDOWN_TONE: Record<"info" | "ok" | "muted", string> = {
  info: "border-lake/30 bg-lake-tint text-lake",
  ok: "border-ok/30 bg-ok-tint text-ok",
  muted: "border-line bg-sand text-smoke",
};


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
  const settings = useSettings();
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
  const [notif, setNotif] = useState(session?.notifyNewProgram ?? false);
  const [notifSms, setNotifSms] = useState(session?.notifyNewProgramSms ?? true);
  const [sms, setSms] = useState(session?.notifyReminder ?? true);
  const [botTelegram, setBotTelegram] = useState(session?.notifyChannelTelegram ?? true);
  const [botBale, setBotBale] = useState(session?.notifyChannelBale ?? true);
  const [savingPref, setSavingPref] = useState(false);
  const [openDetails, setOpenDetails] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const BOOKINGS_PAGE_SIZE = 15;

  // همگام‌سازی سوییچ‌ها وقتی نشست تازه می‌رسد (رفرش خودکار از سرور) —
  // تنظیم state حین رندر (الگوی رسمی React) به‌جای setState داخل افکت
  const [lastFlagsKey, setLastFlagsKey] = useState<string | null>(null);
  const flagsKey = session
    ? [session.id, session.notifyNewProgram, session.notifyNewProgramSms, session.notifyReminder, session.notifyChannelTelegram, session.notifyChannelBale].join("|")
    : null;
  if (session && flagsKey !== lastFlagsKey) {
    setLastFlagsKey(flagsKey);
    setNotif(session.notifyNewProgram ?? false);
    setNotifSms(session.notifyNewProgramSms ?? true);
    setSms(session.notifyReminder ?? true);
    setBotTelegram(session.notifyChannelTelegram ?? true);
    setBotBale(session.notifyChannelBale ?? true);
  }

  /** ذخیرهٔ ترجیح اطلاع‌رسانی با بازگشت خوش‌بینانه */
  const savePref = async (patch: { notifyNewProgram?: boolean; notifyNewProgramSms?: boolean; notifyReminder?: boolean; notifyChannelTelegram?: boolean; notifyChannelBale?: boolean }, rollback: () => void) => {
    setSavingPref(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: import("@/lib/admin-auth-client").SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok || !data.user) {
        rollback();
        toast.error(data?.error ?? "ذخیره تنظیم انجام نشد.");
        return;
      }
      useAuth.getState().setUser(data.user);
    } catch {
      rollback();
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setSavingPref(false);
    }
  };

  /** اعضای ثبت‌نام یک رزرو — همان دادهٔ پنل ادمین، فقط نمایشی */
  const bookingPeople = (b: MyBooking): string[] => {
    try {
      const raw = JSON.parse(b.companionsJson || "[]");
      const comps = (Array.isArray(raw) ? raw : [])
        .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
        .map((c) => [String(c.firstName ?? "").trim(), String(c.lastName ?? "").trim()].filter(Boolean).join(" "))
        .filter(Boolean);
      return [b.fullName, ...comps].filter(Boolean);
    } catch {
      return [b.fullName].filter(Boolean);
    }
  };
  const [cancelTarget, setCancelTarget] = useState<MyBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  /** انصراف از برنامه — frees the seats server-side and refreshes every count. */
  const doCancel = async () => {
    if (!cancelTarget || !user) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/booking/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingCode: cancelTarget.trackingCode }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
      if (!res.ok) {
        toast.error(data?.error ?? "انصراف ممکن نشد.");
      } else {
        toast.success("انصراف شما ثبت شد؛ ظرفیت برنامه آزاد شد.");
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
  // صفحه‌بندی تب ثبت‌نام‌ها — ۱۵ مورد در هر صفحه
  const bookingsPageCount = Math.max(1, Math.ceil(realBookings.length / BOOKINGS_PAGE_SIZE));
  const bookingsSafePage = Math.min(page, bookingsPageCount - 1);
  const bookingsPageRows = realBookings.slice(
    bookingsSafePage * BOOKINGS_PAGE_SIZE,
    bookingsSafePage * BOOKINGS_PAGE_SIZE + BOOKINGS_PAGE_SIZE
  );
  const activePrograms = confirmedBookings.filter((b) => b.program && b.program.status !== "به‌زودی").length;
  const level = levelFor(confirmedBookings.length);
  const LevelIcon = level.current.Icon;
  const NextIcon = level.next?.Icon;

  if (!user) {
    return (
      <>
        <PageBreadcrumb items={[HOME_CRUMB, { label: "پروفایل من" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-2 pb-20">
          <EmptyState
            title="برای مشاهده پروفایل، وارد شوید"
            text="با شماره موبایل و کد یک‌بارمصرف وارد حساب خود شوید."
            actionLabel="ورود / ثبت‌نام"
            onAction={() => openLogin()}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageBreadcrumb items={[HOME_CRUMB, { label: "پروفایل من" }]} />
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-2 pb-10 animate-in-fa">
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
            ["programs", "ثبت‌نام‌ها"],
            ["docs", "مدارک"],
            ["inbox", "صندوق اعلانات"],
            ["notifs", "اعلانات"],
            ["settings", "تنظیمات"],
            ["security", "امنیت"],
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
                ثبت‌نام‌های حساب شما ({toFa(realBookings.length)} مورد)
              </p>
              {bookingsPageRows.map((b) =>
                b.program ? (
                  <Fragment key={b.id}>
                  <div
                    className={cn(
                      "bg-card rounded-xl border p-4 flex flex-wrap items-center gap-4 transition-colors",
                      isCancelled(b) ? "border-line bg-card/60" : "border-line hover:border-forest/30"
                    )}
                  >
                    <div className="relative w-16 h-12 rounded-lg overflow-hidden shrink-0">
                      <img
                        src={b.program.image || programFallbackImage(b.program.slug)}
                        alt={b.program.title}
                        className={cn("absolute inset-0 w-full h-full object-cover", isCancelled(b) && "grayscale opacity-70")}
                      />
                    </div>
                    <div className="flex-1 min-w-[220px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={cn("font-bold text-[15px]", isCancelled(b) && "text-smoke")}>
                          <a
                            href={`/programs/${b.program.slug}`}
                            title="مشاهدهٔ برنامه"
                            className={cn("transition-colors", !isCancelled(b) && "hover:text-forest hover:underline underline-offset-4")}
                          >
                            {b.program.title}
                          </a>
                        </h3>
                        {isCancelled(b) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sand text-smoke text-[11px] font-bold px-2.5 py-0.5">
                            <Ban className="size-3" />
                            انصراف از برنامه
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
                    <div className="flex items-center gap-2">
                      {(() => {
                        const cd = startCountdown(b);
                        return (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-3 h-9 text-xs font-bold whitespace-nowrap",
                              COUNTDOWN_TONE[cd.tone]
                            )}
                          >
                            <CalendarDays className="size-4" />
                            {cd.text}
                          </span>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => setOpenDetails((v) => (v === b.id ? null : b.id))}
                        aria-expanded={openDetails === b.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 h-9 text-sm font-medium text-smoke hover:text-forest-ink hover:border-forest/40 transition-colors"
                        title="مشاهدهٔ اعضای ثبت‌نام‌شده و جزئیات"
                      >
                        <Users className="size-4" />
                        اعضا و جزئیات
                        <ChevronDown className={cn("size-3.5 transition-transform", openDetails === b.id && "rotate-180")} />
                      </button>
                      {!isCancelled(b) && (
                        <button
                          onClick={() => setCancelTarget(b)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 h-9 text-sm font-medium text-smoke hover:text-bad hover:border-bad/40 hover:bg-bad-tint transition-colors"
                          title="انصراف از برنامه و آزادسازی ظرفیت"
                        >
                          <CalendarX2 className="size-4" />
                          انصراف از برنامه
                        </button>
                      )}
                    </div>
                  </div>
                  {openDetails === b.id ? (
                    <div className="-mt-1 mb-1 rounded-xl border border-line bg-sand/50 px-4 py-3 text-[12px] leading-7 text-smoke">
                      <p>
                        <b className="text-forest-ink">ثبت‌نام‌کننده:</b> {b.fullName || "—"}
                      </p>
                      <div>
                        <b className="text-forest-ink">اعضای ثبت‌نام‌شده ({toFa(b.guests)} نفر):</b>
                        {(() => {
                          const people = bookingPeople(b);
                          return people.length > 0 ? (
                            <ul className="mt-1 space-y-1">
                              {people.map((name, i) => (
                                <li key={i} className="flex items-center gap-2">
                                  <span className="tabular-fa text-forest-ink font-bold">{toFa(i + 1)}.</span>
                                  <span>{name}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span> —</span>
                          );
                        })()}
                      </div>
                      <p className="flex flex-wrap gap-x-4">
                        <span>
                          <b className="text-forest-ink">موبایل ثبت‌شده:</b>{" "}
                          <span dir="ltr" className="tabular-fa">{toFa(b.phone) || "—"}</span>
                        </span>
                        <span>
                          <b className="text-forest-ink">ایمیل ثبت‌شده:</b>{" "}
                          <span dir="ltr">{b.email || "—"}</span>
                        </span>
                      </p>
                      <p>
                        <b className="text-forest-ink">وسیله نقلیه:</b> {b.hasVehicle ? "به همراه دارد" : "ندارد"}
                      </p>
                      {b.note ? (
                        <p>
                          <b className="text-forest-ink">توضیحات:</b> {b.note}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  </Fragment>
                ) : null
              )}
              {bookingsPageCount > 1 ? (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={bookingsSafePage === 0}
                    onClick={() => setPage(bookingsSafePage - 1)}
                    className="gap-1"
                  >
                    <ChevronRight className="size-4" />
                    قبلی
                  </Button>
                  {Array.from({ length: bookingsPageCount }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPage(i)}
                      aria-label={`صفحهٔ ${toFa(i + 1)}`}
                      className={`grid size-9 place-items-center rounded-lg text-sm font-bold transition-colors ${
                        i === bookingsSafePage ? "bg-forest text-white" : "border border-line text-smoke hover:border-forest hover:text-forest-ink"
                      }`}
                    >
                      {toFa(i + 1)}
                    </button>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={bookingsSafePage >= bookingsPageCount - 1}
                    onClick={() => setPage(bookingsSafePage + 1)}
                    className="gap-1"
                  >
                    بعدی
                    <ChevronLeft className="size-4" />
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              {(programsData?.items ?? []).map((p) => (
                <div key={p.id} className="bg-card rounded-xl border border-line p-4 flex flex-wrap items-center gap-4">
                  <div className="flex-1 min-w-[220px]">
                    <h3 className="font-bold text-[15px]">
                      <a href={`/programs/${p.slug}`} title="مشاهدهٔ برنامه" className="hover:text-forest hover:underline underline-offset-4 transition-colors">
                        {p.title}
                      </a>
                    </h3>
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
                </div>
              ))}
              <p className="text-xs text-smoke">هنوز با این حساب ثبت‌نامی نشده؛ موارد بالا پیشنهادهای فعال است. با ثبت‌نام در یک برنامه، اینجا نمایش داده می‌شود.</p>
            </>
          )}
        </TabsContent>

        <TabsContent value="docs" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-3">مدارک من</h2>
          <MemberDocs />
        </TabsContent>

        <TabsContent value="inbox" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-1">صندوق اعلانات من</h2>
          <p className="text-xs text-smoke mb-4">هشدارهای هواشناسی، اطلاع‌رسانی برنامه‌ها و پیام‌های مدیران — دیدن در این صفحه یعنی خواندن و پاک‌شدن نشان قرمز زنگوله.</p>
          <NotificationInbox compact />
        </TabsContent>

        <TabsContent value="notifs" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-3">اعلانات</h2>
          <div className="bg-card rounded-xl border border-line divide-y divide-line">
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">اطلاع‌رسانی برنامه‌های جدید (پیامک)</h3>
                <p className="text-xs text-smoke mt-0.5">دریافت پیامک هنگام انتشار برنامه‌های تازه (پیش‌فرض: فعال)</p>
              </div>
              <Switch
                checked={notifSms}
                disabled={savingPref}
                onCheckedChange={(v) => {
                  const prev = notifSms;
                  setNotifSms(v);
                  void savePref({ notifyNewProgramSms: v }, () => setNotifSms(prev));
                }}
              />
            </div>
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">اطلاع‌رسانی برنامه‌های جدید (ایمیل)</h3>
                <p className="text-xs text-smoke mt-0.5">دریافت ایمیل هنگام انتشار برنامه‌های تازه (پیش‌فرض: غیرفعال)</p>
              </div>
              <Switch
                checked={notif}
                disabled={savingPref}
                onCheckedChange={(v) => {
                  const prev = notif;
                  setNotif(v);
                  void savePref({ notifyNewProgram: v }, () => setNotif(prev));
                }}
              />
            </div>
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">پیامک یادآوری</h3>
                <p className="text-xs text-smoke mt-0.5">یادآوری ۸ ساعت پیش از آغاز برنامه‌هایی که در آن‌ها ثبت‌نام کرده‌اید (پیش‌فرض: فعال)</p>
              </div>
              <Switch
                checked={sms}
                disabled={savingPref}
                onCheckedChange={(v) => {
                  const prev = sms;
                  setSms(v);
                  void savePref({ notifyReminder: v }, () => setSms(prev));
                }}
              />
            </div>
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">ارسال اعلانات به ربات تلگرام</h3>
                <p className="text-xs text-smoke mt-0.5">دریافت اعلان‌ها در تلگرام پس از اتصال ربات (پیش‌فرض: فعال) — اتصال از تب «تنظیمات»</p>
              </div>
              <Switch
                checked={botTelegram}
                disabled={savingPref}
                onCheckedChange={(v) => {
                  const prev = botTelegram;
                  setBotTelegram(v);
                  void savePref({ notifyChannelTelegram: v }, () => setBotTelegram(prev));
                }}
              />
            </div>
            <div className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[15px]">ارسال اعلانات به ربات بله</h3>
                <p className="text-xs text-smoke mt-0.5">دریافت اعلان‌ها در بله پس از اتصال ربات (پیش‌فرض: فعال) — اتصال از تب «تنظیمات»</p>
              </div>
              <Switch
                checked={botBale}
                disabled={savingPref}
                onCheckedChange={(v) => {
                  const prev = botBale;
                  setBotBale(v);
                  void savePref({ notifyChannelBale: v }, () => setBotBale(prev));
                }}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="settings" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-3">تنظیمات حساب</h2>
          <AccountSettings />
          <MemberBotsAccess />
        </TabsContent>

        <TabsContent value="security" className="mt-6">
          <h2 className="text-lg font-bold text-forest-ink mb-3">امنیت</h2>
          <AccountSecurity />
        </TabsContent>
      </Tabs>

      {/* انصراف از برنامه — confirmation guard before freeing the seats */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)} dir="rtl">
        <AlertDialogContent className="sm:max-w-[420px]">
          <AlertDialogHeader className="text-right">
            <AlertDialogTitle className="text-forest-ink flex items-center gap-2">
              <CalendarX2 className="size-5 text-bad" />
              انصراف از «{cancelTarget?.program?.title}»؟
            </AlertDialogTitle>
            <AlertDialogDescription className="leading-7">
              آیا از انصراف از این برنامه اطمینان دارید؟
              <span className="block mt-2">
                لطفا با سرپرست گروه ({toFa(settings.phone)}) تماس حاصل فرمایید و عدم حضور خود را اعلام نمایید.
              </span>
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
              {cancelling ? "در حال انصراف…" : "بله، انصراف می‌دهم"}
            </AlertDialogAction>
            <AlertDialogCancel disabled={cancelling} className="mt-0 sm:mt-0">
              انصراف
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      </div>
    </>
  );
}
