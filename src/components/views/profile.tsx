"use client";

import { useEffect, useMemo, useState, Fragment } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Bell,
  Bookmark,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Compass,
  FileCheck2,
  FolderCheck,
  Inbox,
  Mail,
  MessageSquare,
  Mountain,
  Phone,
  Send,
  Settings2,
  ShieldCheck,
  Smartphone,
  Tag,
  Users,
} from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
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
import { AppLink as Link } from "@/components/site/app-link";
import { UserAvatar, EmptyState } from "@/components/site/ui-bits";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { programFallbackImage } from "@/components/site/cards";
import { AccountSettings } from "@/components/site/account-settings";
import { AccountSecurity } from "@/components/site/security-settings";
import { NotificationInbox } from "@/components/site/notification-inbox";
import { MemberBotsAccess } from "@/components/site/member-bots";
import { MemberDocs } from "@/components/site/member-docs";
import { useUi } from "@/lib/store";
import { useAuth, type SessionUser } from "@/lib/admin-auth-client";
import { useSettings } from "@/lib/use-settings";
import { useBookmarks, useBookmarksSync } from "@/lib/bookmarks";
import { faNumber, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { cardThumbSrc, previewSrc } from "@/lib/media-preview";
import type { Program } from "@/lib/types";

interface MyBooking {
  id: string;
  guests: number;
  trackingCode: string;
  createdAt: string;
  fullName: string;
  phone: string;
  email: string;
  status?: string;
  cancelledAt?: string | null;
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
    price: number;
    isFree: boolean;
    maxAlt: number;
    guide: { name: string; role: string } | null;
  } | null;
}

interface UserDocSummary {
  id: string;
  name: string;
  kind: "send" | "receive";
  userStatus: "none" | "pending" | "approved";
  adminFile: { name: string } | null;
}

type ProfileTab = "programs" | "docs" | "inbox" | "notifs" | "settings" | "security";
type BookingFilter = "all" | "active" | "cancelled";

const PROFILE_TABS: { id: ProfileTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "programs", label: "ثبت‌نام‌ها", Icon: CalendarDays },
  { id: "docs", label: "مدارک", Icon: FolderCheck },
  { id: "inbox", label: "صندوق اعلانات", Icon: Inbox },
  { id: "notifs", label: "تنظیمات اطلاع‌رسانی", Icon: Bell },
  { id: "settings", label: "تنظیمات حساب", Icon: Settings2 },
  { id: "security", label: "امنیت و ورود", Icon: ShieldCheck },
];

const isCancelled = (b: MyBooking) => b.status === "لغوشده";

/** لیبل وضعیت زمانی ثبت‌نام — روزهای مانده تا شروع، در حال اجرا، پایان‌یافته یا انصراف. */
function startCountdown(b: MyBooking): { text: string; tone: "info" | "ok" | "muted" } {
  if (isCancelled(b)) return { text: "انصراف از برنامه", tone: "muted" };
  const status = b.program?.status;
  if (status === "پایان یافته" || status === "لغو شده") return { text: status, tone: "muted" };
  const start = new Date(b.program?.startISO ?? "").getTime();
  if (Number.isFinite(start)) {
    const days = Math.ceil((start - Date.now()) / 86_400_000);
    if (days > 0) return { text: `${toFa(days)} روز تا شروع`, tone: "info" };
    const duration = Math.max(1, b.program?.durationDays ?? 1);
    if (Date.now() > start + duration * 86_400_000) return { text: "پایان یافته", tone: "muted" };
    return { text: "در حال اجرا", tone: "ok" };
  }
  return { text: status || "—", tone: "muted" };
}

const COUNTDOWN_TONE: Record<"info" | "ok" | "muted", string> = {
  info: "text-lake",
  ok: "text-ok",
  muted: "text-smoke",
};

const VALID_TABS = new Set<ProfileTab>(["programs", "docs", "inbox", "notifs", "settings", "security"]);

export function ProfileView() {
  useBookmarksSync();
  const { user, openLogin } = useUi();
  const session = useAuth((s) => s.user);
  const settings = useSettings();
  const qc = useQueryClient();

  const [tab, setTab] = useState<ProfileTab>(() => {
    if (typeof window === "undefined") return "programs";
    const t = new URLSearchParams(window.location.search).get("tab") as ProfileTab | null;
    return t && VALID_TABS.has(t) ? t : "programs";
  });
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>("all");

  // همگام‌سازی نشست با سرور در هر باز شدن پروفایل
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (!r.ok) return;
        const d = (await r.json()) as { ok?: boolean; user?: SessionUser };
        if (d?.ok && d.user) {
          useAuth.getState().setUser(d.user);
          useUi.getState().setUser({ name: d.user.fullName, phone: d.user.phone, email: d.user.email || undefined });
        }
      })
      .catch(() => {});
  }, []);

  const { data: bookingsData } = useQuery({
    queryKey: ["bookings", user?.phone],
    queryFn: () =>
      fetch(`/api/bookings?phone=${encodeURIComponent(user!.phone)}`).then(
        (r) => r.json() as Promise<{ items: MyBooking[] }>
      ),
    enabled: !!user,
  });

  const { data: programsData } = useQuery({
    queryKey: ["programs", "mine"],
    queryFn: () => fetch("/api/programs?scope=upcoming&pageSize=3").then((r) => r.json() as Promise<{ items: Program[] }>),
    enabled: !!user,
  });

  const { data: docsData } = useQuery({
    queryKey: ["my-docs"],
    queryFn: () =>
      fetch("/api/auth/docs")
        .then((r) => (r.ok ? (r.json() as Promise<{ docs?: UserDocSummary[] }>) : Promise.reject(new Error("401"))))
        .then((d) => (Array.isArray(d.docs) ? d.docs : [])),
    enabled: !!user,
    retry: false,
  });

  const { data: notifBadgeData } = useQuery({
    queryKey: ["notifications", "summary"],
    queryFn: () =>
      fetch("/api/notifications?limit=1&offset=0").then(async (r) => {
        if (!r.ok) return { unread: 0, total: 0 };
        const d = (await r.json()) as { unread?: number; total?: number };
        return { unread: d.unread ?? 0, total: d.total ?? 0 };
      }),
    enabled: !!user,
    staleTime: 20_000,
  });

  const bookmarkPrograms = useBookmarks((s) => s.slugs.length);
  const bookmarkReports = useBookmarks((s) => s.reportSlugs.length);
  const bookmarkArticles = useBookmarks((s) => s.articleSlugs.length);
  const totalBookmarks = bookmarkPrograms + bookmarkReports + bookmarkArticles;

  const [notif, setNotif] = useState(session?.notifyNewProgram ?? false);
  const [notifSms, setNotifSms] = useState(session?.notifyNewProgramSms ?? true);
  const [sms, setSms] = useState(session?.notifyReminder ?? true);
  const [botTelegram, setBotTelegram] = useState(session?.notifyChannelTelegram ?? true);
  const [botBale, setBotBale] = useState(session?.notifyChannelBale ?? true);
  const [savingPref, setSavingPref] = useState(false);
  const [openDetails, setOpenDetails] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const BOOKINGS_PAGE_SIZE = 10;

  const [lastFlagsKey, setLastFlagsKey] = useState<string | null>(null);
  const flagsKey = session
    ? [
        session.id,
        session.notifyNewProgram,
        session.notifyNewProgramSms,
        session.notifyReminder,
        session.notifyChannelTelegram,
        session.notifyChannelBale,
      ].join("|")
    : null;
  if (session && flagsKey !== lastFlagsKey) {
    setLastFlagsKey(flagsKey);
    setNotif(session.notifyNewProgram ?? false);
    setNotifSms(session.notifyNewProgramSms ?? true);
    setSms(session.notifyReminder ?? true);
    setBotTelegram(session.notifyChannelTelegram ?? true);
    setBotBale(session.notifyChannelBale ?? true);
  }

  const savePref = async (
    patch: {
      notifyNewProgram?: boolean;
      notifyNewProgramSms?: boolean;
      notifyReminder?: boolean;
      notifyChannelTelegram?: boolean;
      notifyChannelBale?: boolean;
    },
    rollback: () => void
  ) => {
    setSavingPref(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        user?: SessionUser;
        error?: string;
      } | null;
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

  const doCancel = async () => {
    if (!cancelTarget || !user) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/booking/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingCode: cancelTarget.trackingCode }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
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

  const realBookings = useMemo(() => bookingsData?.items ?? [], [bookingsData]);
  const confirmedBookings = useMemo(
    () => realBookings.filter((b) => (b.status ?? "تاییدشده") === "تاییدشده"),
    [realBookings]
  );
  const activeBookingsCount = useMemo(
    () => confirmedBookings.filter((b) => b.program && b.program.status !== "پایان یافته" && b.program.status !== "لغو شده").length,
    [confirmedBookings]
  );

  // نزدیک‌ترین برنامه پیش‌رو برای کارت خلاصهٔ بالا
  const nextUpcomingBooking = useMemo(() => {
    const now = Date.now();
    const candidates = confirmedBookings
      .filter((b) => {
        if (!b.program) return false;
        if (b.program.status === "پایان یافته" || b.program.status === "لغو شده") return false;
        const t = new Date(b.program.startISO).getTime();
        const dur = Math.max(1, b.program.durationDays || 1) * 86_400_000;
        return !Number.isFinite(t) || t + dur >= now;
      })
      .sort((a, b) => (a.program?.startISO ?? "").localeCompare(b.program?.startISO ?? ""));
    return candidates[0] ?? null;
  }, [confirmedBookings]);

  const filteredBookings = useMemo(() => {
    if (bookingFilter === "active") {
      return realBookings.filter((b) => !isCancelled(b));
    }
    if (bookingFilter === "cancelled") {
      return realBookings.filter((b) => isCancelled(b));
    }
    return realBookings;
  }, [realBookings, bookingFilter]);

  const bookingsPageCount = Math.max(1, Math.ceil(filteredBookings.length / BOOKINGS_PAGE_SIZE));
  const bookingsSafePage = Math.min(page, bookingsPageCount - 1);
  const bookingsPageRows = filteredBookings.slice(
    bookingsSafePage * BOOKINGS_PAGE_SIZE,
    bookingsSafePage * BOOKINGS_PAGE_SIZE + BOOKINGS_PAGE_SIZE
  );

  const docs = Array.isArray(docsData) ? docsData : [];
  const receiveDocs = docs.filter((d) => d.kind === "receive");
  const approvedDocsCount = receiveDocs.filter((d) => d.userStatus === "approved").length;
  const pendingDocsCount = receiveDocs.filter((d) => d.userStatus === "pending").length;
  const unreadNotifs = notifBadgeData?.unread ?? 0;

  if (!user) {
    return (
      <>
        <PageBreadcrumb items={[HOME_CRUMB, { label: "پروفایل من" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-2 pb-20">
          <EmptyState
            title="برای مشاهده پروفایل، وارد شوید"
            text="با شماره موبایل و کد یک‌بارمصرف یا رمز عبور وارد حساب خود شوید."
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
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-1 pb-14 animate-in-fa">
        {/* ── ۱. سرستون هویت حساب کاربری + نوار آمار یکپارچه ── */}
        <section className="overflow-hidden rounded-2xl border border-line bg-card">
          <div className="relative overflow-hidden bg-gradient-to-l from-[#06182c] via-forest-deep to-forest px-5 py-6 text-white md:px-8 md:py-7">
            <div aria-hidden="true" className="pointer-events-none absolute -left-20 -bottom-24 size-64 rounded-full bg-sky-brand/15 blur-3xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-6">
              <div className="flex flex-wrap items-center gap-4 md:gap-5 min-w-0">
                {session?.avatar ? (
                  <img
                    src={previewSrc(session.avatar)}
                    alt={`عکس پروفایل ${user.name}`}
                    className="size-20 md:size-22 shrink-0 rounded-full object-cover ring-2 ring-white/35"
                  />
                ) : (
                  <UserAvatar name={user.name} size={84} className="ring-2 ring-white/35" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-display text-2xl md:text-3xl font-black leading-tight text-white">
                      {user.name}
                    </h1>
                    {session?.label ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-bold"
                        style={
                          session.labelColor
                            ? { backgroundColor: session.labelColor, color: "#fff" }
                            : { backgroundColor: "rgba(255,255,255,0.16)", color: "#fff" }
                        }
                      >
                        <Tag className="size-3" aria-hidden="true" />
                        {session.label}
                      </span>
                    ) : session?.teamRole ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-0.5 text-xs font-bold text-white">
                        {session.teamRole}
                      </span>
                    ) : null}
                  </div>

                  {/* متادیتای خطی بدون کپسول و حاشیه اضافه */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs md:text-[13px] text-white/80">
                    <span dir="ltr" className="tabular-nums font-medium">
                      {toFa(user.phone)}
                    </span>
                    {session?.phoneVerified ? (
                      <>
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <BadgeCheck className="size-3.5" aria-hidden="true" />
                          موبایل تاییدشده
                        </span>
                      </>
                    ) : null}
                    {session?.email ? (
                      <>
                        <span aria-hidden="true" className="text-white/40">·</span>
                        <span dir="ltr" className="truncate max-w-[220px]">
                          {session.email}
                        </span>
                      </>
                    ) : null}
                  </div>

                  {session?.bio ? (
                    <p className="mt-2.5 max-w-2xl text-[13px] leading-6 text-white/85">
                      {session.bio}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setTab("settings")}
                  className="h-9 rounded-lg bg-white/15 px-4 text-xs font-bold text-white hover:bg-white/25 whitespace-nowrap shrink-0"
                >
                  <Settings2 className="size-3.5" aria-hidden="true" />
                  ویرایش اطلاعات
                </Button>
                <Link
                  href="/programs"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sun px-4 text-xs font-bold text-ink-on-sun transition-colors hover:bg-sun-deep whitespace-nowrap shrink-0"
                >
                  برنامه‌های پیش‌رو
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* نوار آمار ۴ ستونه — داده‌های واقعی حساب */}
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-line border-t border-line bg-card">
            <button
              type="button"
              onClick={() => setTab("programs")}
              className="flex flex-col items-start px-5 py-4 text-right transition-colors hover:bg-sand/50"
            >
              <span className="text-xs text-smoke">صعودهای تاییدشده</span>
              <span className="mt-1 font-display text-2xl font-black text-forest-ink tabular-nums">
                {toFa(confirmedBookings.length)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("programs");
                setBookingFilter("active");
              }}
              className="flex flex-col items-start px-5 py-4 text-right transition-colors hover:bg-sand/50 border-r border-line md:border-r-0"
            >
              <span className="text-xs text-smoke">برنامه‌های فعال</span>
              <span className="mt-1 font-display text-2xl font-black text-sky-brand tabular-nums">
                {toFa(activeBookingsCount)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab("docs")}
              className="flex flex-col items-start px-5 py-4 text-right transition-colors hover:bg-sand/50"
            >
              <span className="text-xs text-smoke">مدارک تاییدشده</span>
              <span className="mt-1 font-display text-2xl font-black text-forest-ink tabular-nums">
                {receiveDocs.length > 0 ? `${toFa(approvedDocsCount)} از ${toFa(receiveDocs.length)}` : toFa(approvedDocsCount)}
              </span>
            </button>
            <Link
              href="/favorites"
              className="flex flex-col items-start px-5 py-4 text-right transition-colors hover:bg-sand/50 border-r border-line md:border-r-0"
            >
              <span className="text-xs text-smoke">نشان‌شده‌ها</span>
              <span className="mt-1 font-display text-2xl font-black text-forest-ink tabular-nums">
                {toFa(totalBookmarks)}
              </span>
            </Link>
          </div>
        </section>

        {/* ── ۲. جایگزین دستاوردها: برنامه پیش‌رو + وضعیت آمادگی حساب و مدارک ── */}
        <section aria-label="وضعیت سفر پیش‌رو و آمادگی حساب" className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* ستون راست: نزدیک‌ترین صعود ثبت‌نام‌شده یا پیشنهاد */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-line bg-card p-5 md:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-forest-ink">
                  <Compass className="size-4.5 text-sky-brand" aria-hidden="true" />
                  {nextUpcomingBooking ? "نزدیک‌ترین برنامه پیش‌رو" : "آماده برای صعود بعدی؟"}
                </h2>
                {nextUpcomingBooking ? (
                  (() => {
                    const cd = startCountdown(nextUpcomingBooking);
                    return (
                      <span className={cn("text-xs font-bold tabular-nums", COUNTDOWN_TONE[cd.tone])}>
                        {cd.text}
                      </span>
                    );
                  })()
                ) : null}
              </div>

              {nextUpcomingBooking && nextUpcomingBooking.program ? (
                <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                  <Link
                    href={`/programs/${nextUpcomingBooking.program.slug}`}
                    className="relative block h-28 w-full shrink-0 overflow-hidden rounded-xl border border-line bg-sand sm:h-24 sm:w-36"
                  >
                    <img
                      src={cardThumbSrc(
                        nextUpcomingBooking.program.image || programFallbackImage(nextUpcomingBooking.program.slug)
                      )}
                      alt={nextUpcomingBooking.program.title}
                      className="size-full object-cover"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/programs/${nextUpcomingBooking.program.slug}`}
                      className="text-[16px] font-extrabold text-forest-ink hover:text-sky-brand transition-colors line-clamp-1"
                    >
                      {nextUpcomingBooking.program.title}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-smoke tabular-nums">
                      <span>{nextUpcomingBooking.program.startDateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{nextUpcomingBooking.program.peakName}</span>
                      {nextUpcomingBooking.program.maxAlt > 0 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{faNumber(nextUpcomingBooking.program.maxAlt)} متر</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{toFa(nextUpcomingBooking.guests)} نفر</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line/70 text-xs">
                      <span className="text-smoke tabular-nums">
                        کد پیگیری: <strong className="text-forest-ink">{toFa(nextUpcomingBooking.trackingCode)}</strong>
                        {nextUpcomingBooking.program.guide?.name ? (
                          <> · سرپرست: {nextUpcomingBooking.program.guide.name}</>
                        ) : null}
                      </span>
                      <Link
                        href={`/programs/${nextUpcomingBooking.program.slug}`}
                        className="inline-flex items-center gap-1 font-bold text-sky-brand hover:text-forest-ink whitespace-nowrap shrink-0"
                      >
                        مشاهده جزئیات برنامه
                        <ChevronLeft className="size-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-[13px] leading-6 text-smoke">
                    در حال حاضر ثبت‌نام فعالی در پیش ندارید. از برنامه‌های پیش‌رو مسیر بعدی خود را انتخاب کنید یا علاقه‌مندی‌هایتان را مرور کنید.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Link
                      href="/programs"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest px-4 text-xs font-bold text-white transition-colors hover:bg-forest-deep whitespace-nowrap shrink-0"
                    >
                      مشاهده برنامه‌های صعود
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/programs/calendar"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-4 text-xs font-bold text-forest-ink transition-colors hover:bg-sand whitespace-nowrap shrink-0"
                    >
                      <CalendarDays className="size-3.5 text-sky-brand" aria-hidden="true" />
                      تقویم سفرها
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ستون چپ: چک‌لیست آمادگی حساب، مدارک و امنیت */}
          <div className="lg:col-span-5 rounded-2xl border border-line bg-card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-forest-ink">
              <FileCheck2 className="size-4.5 text-sky-brand" aria-hidden="true" />
              آمادگی حساب و مدارک
            </h2>
            <ul className="mt-3 divide-y divide-line/80 text-[13px]">
              <li>
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-right transition-colors hover:text-sky-brand"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {session?.phoneVerified ? (
                      <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden="true" />
                    ) : (
                      <CircleAlert className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
                    )}
                    <span className="truncate font-medium text-ink">تایید شماره موبایل</span>
                  </span>
                  <span className={cn("text-xs font-bold shrink-0", session?.phoneVerified ? "text-ok" : "text-amber-600 dark:text-amber-400")}>
                    {session?.phoneVerified ? "تاییدشده" : "نیاز به تایید"}
                  </span>
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => setTab("docs")}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-right transition-colors hover:text-sky-brand"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {receiveDocs.length > 0 && approvedDocsCount === receiveDocs.length ? (
                      <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden="true" />
                    ) : (
                      <Clock3 className="size-4 shrink-0 text-sky-brand" aria-hidden="true" />
                    )}
                    <span className="truncate font-medium text-ink">وضعیت مدارک (بیمه و هویتی)</span>
                  </span>
                  <span className="text-xs font-bold text-smoke tabular-nums shrink-0">
                    {receiveDocs.length === 0
                      ? "مدیریت مدارک"
                      : pendingDocsCount > 0
                        ? `${toFa(pendingDocsCount)} در انتظار تایید`
                        : `${toFa(approvedDocsCount)}/${toFa(receiveDocs.length)} تاییدشده`}
                  </span>
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => setTab("security")}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-right transition-colors hover:text-sky-brand"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {session?.hasPassword ? (
                      <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden="true" />
                    ) : (
                      <CircleAlert className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
                    )}
                    <span className="truncate font-medium text-ink">رمز عبور و امنیت ورود</span>
                  </span>
                  <span className={cn("text-xs font-bold shrink-0", session?.hasPassword ? "text-ok" : "text-amber-600 dark:text-amber-400")}>
                    {session?.hasPassword ? "فعال" : "تنظیم نشده"}
                  </span>
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => setTab("inbox")}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-right transition-colors hover:text-sky-brand"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Bell className={cn("size-4 shrink-0", unreadNotifs > 0 ? "text-bad" : "text-smoke")} aria-hidden="true" />
                    <span className="truncate font-medium text-ink">اعلان‌های خوانده‌نشده</span>
                  </span>
                  <span className={cn("text-xs font-bold tabular-nums shrink-0", unreadNotifs > 0 ? "text-bad" : "text-smoke")}>
                    {unreadNotifs > 0 ? `${toFa(unreadNotifs)} اعلان جدید` : "همه خوانده شده"}
                  </span>
                </button>
              </li>
            </ul>
          </div>
        </section>

        {/* ── ۳. فضای کار تب‌ها: منوی کناری در دسکتاپ + نوار افقی در موبایل ── */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as ProfileTab)} dir="rtl" className="mt-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr] lg:items-start">
            {/* منوی ناوبری حساب */}
            <aside aria-label="بخش‌های پروفایل" className="lg:sticky lg:top-24">
              <div className="flex overflow-x-auto scrollbar-slim gap-1 rounded-2xl border border-line bg-card p-1.5 lg:flex-col lg:overflow-visible">
                {PROFILE_TABS.map(({ id, label, Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition-colors whitespace-nowrap shrink-0 lg:w-full",
                        active
                          ? "bg-forest text-white"
                          : "text-smoke hover:bg-sand/70 hover:text-forest-ink"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </span>
                      {id === "inbox" && unreadNotifs > 0 ? (
                        <span
                          className={cn(
                            "rounded-md px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums",
                            active ? "bg-white/20 text-white" : "bg-bad/12 text-bad"
                          )}
                        >
                          {toFa(unreadNotifs)}
                        </span>
                      ) : null}
                      {id === "programs" && realBookings.length > 0 ? (
                        <span
                          className={cn(
                            "text-[11px] font-bold tabular-nums",
                            active ? "text-white/80" : "text-smoke/70"
                          )}
                        >
                          {toFa(realBookings.length)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <div className="hidden lg:block my-1 border-t border-line" />
                <Link
                  href="/favorites"
                  className="hidden lg:flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-bold text-smoke transition-colors hover:bg-sand/70 hover:text-forest-ink"
                >
                  <span className="flex items-center gap-2.5">
                    <Bookmark className="size-4 shrink-0" aria-hidden="true" />
                    <span>نشان‌شده‌ها</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-smoke/70">{toFa(totalBookmarks)}</span>
                </Link>
              </div>
            </aside>

            {/* محتوای تب فعال */}
            <div className="min-w-0">
              {/* ── تب ثبت‌نام‌ها ── */}
              <TabsContent value="programs" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-forest-ink">ثبت‌نام‌های من</h2>
                    <p className="text-xs text-smoke mt-0.5 tabular-nums">
                      {realBookings.length > 0
                        ? `مجموع ${toFa(realBookings.length)} ثبت‌نام (${toFa(confirmedBookings.length)} تاییدشده)`
                        : "فهرست برنامه‌هایی که در آن‌ها ثبت‌نام کرده‌اید"}
                    </p>
                  </div>
                  {realBookings.length > 0 ? (
                    <div className="flex items-center gap-1 rounded-xl border border-line bg-card p-1">
                      {(
                        [
                          ["all", "همه"],
                          ["active", "فعال و تاییدشده"],
                          ["cancelled", "لغوشده"],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            setBookingFilter(k);
                            setPage(0);
                          }}
                          className={cn(
                            "rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0",
                            bookingFilter === k
                              ? "bg-forest text-white"
                              : "text-smoke hover:text-forest-ink"
                          )}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                {realBookings.length > 0 ? (
                  bookingsPageRows.length === 0 ? (
                    <div className="rounded-2xl border border-line bg-card px-4 py-10 text-center text-sm text-smoke">
                      موردی با این فیلتر ثبت نشده است.
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                        {bookingsPageRows.map((b) =>
                          b.program ? (
                            <Fragment key={b.id}>
                              <div
                                className={cn(
                                  "flex flex-wrap items-center gap-4 p-4 transition-colors",
                                  isCancelled(b) ? "bg-sand/30" : "hover:bg-sand/30"
                                )}
                              >
                                <Link
                                  href={`/programs/${b.program.slug}`}
                                  className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-line bg-sand"
                                >
                                  <img
                                    src={cardThumbSrc(b.program.image || programFallbackImage(b.program.slug))}
                                    alt={b.program.title}
                                    className={cn(
                                      "size-full object-cover",
                                      isCancelled(b) && "grayscale opacity-65"
                                    )}
                                  />
                                </Link>

                                <div className="min-w-[210px] flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                    <h3 className={cn("text-[15px] font-bold", isCancelled(b) ? "text-smoke" : "text-forest-ink")}>
                                      <Link
                                        href={`/programs/${b.program.slug}`}
                                        className="hover:text-sky-brand transition-colors"
                                      >
                                        {b.program.title}
                                      </Link>
                                    </h3>
                                  </div>

                                  {/* متادیتای یک‌دست بدون کپسول اضافی */}
                                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-smoke tabular-nums">
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 font-bold",
                                        isCancelled(b)
                                          ? "text-smoke"
                                          : (b.status ?? "تاییدشده") === "تاییدشده"
                                            ? "text-ok"
                                            : "text-amber-600 dark:text-amber-400"
                                      )}
                                    >
                                      {isCancelled(b) ? (
                                        <Ban className="size-3.5" aria-hidden="true" />
                                      ) : (b.status ?? "تاییدشده") === "تاییدشده" ? (
                                        <BadgeCheck className="size-3.5" aria-hidden="true" />
                                      ) : (
                                        <Clock3 className="size-3.5" aria-hidden="true" />
                                      )}
                                      {isCancelled(b) ? "انصراف از برنامه" : b.status ?? "تاییدشده"}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{b.program.startDateLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{toFa(b.guests)} نفر</span>
                                    <span aria-hidden="true">·</span>
                                    <span>کد پیگیری: {toFa(b.trackingCode)}</span>
                                    {(() => {
                                      const cd = startCountdown(b);
                                      return (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className={cn("font-semibold", COUNTDOWN_TONE[cd.tone])}>{cd.text}</span>
                                        </>
                                      );
                                    })()}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setOpenDetails((v) => (v === b.id ? null : b.id))}
                                    aria-expanded={openDetails === b.id}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-forest-ink transition-colors hover:border-forest/40 hover:bg-sand/60 whitespace-nowrap shrink-0"
                                  >
                                    <Users className="size-3.5" aria-hidden="true" />
                                    اعضا و جزئیات
                                    <ChevronDown
                                      className={cn("size-3.5 transition-transform", openDetails === b.id && "rotate-180")}
                                      aria-hidden="true"
                                    />
                                  </button>
                                  {!isCancelled(b) ? (
                                    <button
                                      type="button"
                                      onClick={() => setCancelTarget(b)}
                                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-bold text-smoke transition-colors hover:border-bad/40 hover:bg-bad-tint hover:text-bad whitespace-nowrap shrink-0"
                                    >
                                      <CalendarX2 className="size-3.5" aria-hidden="true" />
                                      انصراف
                                    </button>
                                  ) : null}
                                </div>
                              </div>

                              {openDetails === b.id ? (
                                <div className="bg-sand/40 px-5 py-4 text-[12.5px] leading-7 text-smoke">
                                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                      <span className="font-bold text-forest-ink">ثبت‌نام‌کننده: </span>
                                      {b.fullName || "—"}
                                    </div>
                                    <div>
                                      <span className="font-bold text-forest-ink">وسیله نقلیه: </span>
                                      {b.hasVehicle ? "به همراه دارد" : "ندارد"}
                                    </div>
                                    <div>
                                      <span className="font-bold text-forest-ink">موبایل ثبت‌شده: </span>
                                      <span dir="ltr" className="tabular-nums">
                                        {toFa(b.phone) || "—"}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="font-bold text-forest-ink">ایمیل ثبت‌شده: </span>
                                      <span dir="ltr">{b.email || "—"}</span>
                                    </div>
                                  </div>
                                  <div className="mt-3 border-t border-line/70 pt-3">
                                    <span className="font-bold text-forest-ink">
                                      اعضای ثبت‌نام‌شده ({toFa(b.guests)} نفر):
                                    </span>
                                    {(() => {
                                      const people = bookingPeople(b);
                                      return people.length > 0 ? (
                                        <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
                                          {people.map((name, i) => (
                                            <li key={i} className="inline-flex items-center gap-1.5">
                                              <span className="tabular-nums font-bold text-forest-ink">
                                                {toFa(i + 1)}.
                                              </span>
                                              <span>{name}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      ) : (
                                        <span> —</span>
                                      );
                                    })()}
                                  </div>
                                  {b.note ? (
                                    <p className="mt-2">
                                      <span className="font-bold text-forest-ink">توضیحات: </span>
                                      {b.note}
                                    </p>
                                  ) : null}
                                </div>
                              ) : null}
                            </Fragment>
                          ) : null
                        )}
                      </div>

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
                              className={cn(
                                "grid size-9 place-items-center rounded-lg text-sm font-bold transition-colors tabular-nums",
                                i === bookingsSafePage
                                  ? "bg-forest text-white"
                                  : "border border-line text-smoke hover:border-forest hover:text-forest-ink"
                              )}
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
                  )
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-line bg-card p-6 text-center">
                      <Mountain className="mx-auto size-7 text-sky-brand" aria-hidden="true" />
                      <p className="mt-2 text-sm font-bold text-forest-ink">هنوز ثبت‌نامی با این حساب ثبت نشده است</p>
                      <p className="mt-1 text-xs text-smoke">
                        پیشنهادهای فعال پیش‌رو را ببینید و با چند کلیک جای خود را رزرو کنید.
                      </p>
                    </div>
                    {(programsData?.items ?? []).length > 0 ? (
                      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                        {(programsData?.items ?? []).map((p) => (
                          <Link
                            key={p.id}
                            href={`/programs/${p.slug}`}
                            className="flex flex-wrap items-center justify-between gap-4 p-4 transition-colors hover:bg-sand/40"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[15px] text-forest-ink">{p.title}</div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-smoke tabular-nums">
                                <span>{p.startDateLabel}</span>
                                <span aria-hidden="true">·</span>
                                <span>{p.cityRegion || p.peakName}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-sky-brand">{p.status}</span>
                              </div>
                            </div>
                            <ChevronLeft className="size-4 shrink-0 text-smoke" aria-hidden="true" />
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </TabsContent>

              {/* ── تب مدارک ── */}
              <TabsContent value="docs" className="mt-0">
                <div className="mb-4">
                  <h2 className="text-lg font-extrabold text-forest-ink">مدارک من</h2>
                  <p className="text-xs text-smoke mt-0.5">
                    ارسال مدارک مورد نیاز برنامه‌ها و دریافت فایل‌های ارسالی گروه (مثل بیمه ورزشی)
                  </p>
                </div>
                <MemberDocs />
              </TabsContent>

              {/* ── تب صندوق اعلانات ── */}
              <TabsContent value="inbox" className="mt-0">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-forest-ink">صندوق اعلانات</h2>
                    <p className="text-xs text-smoke mt-0.5">
                      هشدارهای هواشناسی، اطلاع‌رسانی برنامه‌ها و پیام‌های مدیران
                    </p>
                  </div>
                  <Link
                    href="/notifications"
                    className="inline-flex items-center gap-1 text-xs font-bold text-sky-brand hover:text-forest-ink whitespace-nowrap shrink-0"
                  >
                    نمای تمام‌صفحه
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <NotificationInbox compact />
              </TabsContent>

              {/* ── تب تنظیمات اطلاع‌رسانی ── */}
              <TabsContent value="notifs" className="mt-0">
                <div className="mb-4">
                  <h2 className="text-lg font-extrabold text-forest-ink">تنظیمات اطلاع‌رسانی</h2>
                  <p className="text-xs text-smoke mt-0.5">
                    انتخاب کانال‌های دریافت خبرنامه‌ها، یادآورهای صعود و اعلان‌های فوری
                  </p>
                </div>
                <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                  <div className="flex items-center justify-between gap-4 p-4 md:p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-sand text-forest-ink">
                        <Smartphone className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-bold text-[14.5px] text-forest-ink">اطلاع‌رسانی برنامه‌های جدید (پیامک)</h3>
                        <p className="mt-0.5 text-xs text-smoke">دریافت پیامک هنگام انتشار برنامه‌های تازه (پیش‌فرض: فعال)</p>
                      </div>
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

                  <div className="flex items-center justify-between gap-4 p-4 md:p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-sand text-forest-ink">
                        <Mail className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-bold text-[14.5px] text-forest-ink">اطلاع‌رسانی برنامه‌های جدید (ایمیل)</h3>
                        <p className="mt-0.5 text-xs text-smoke">دریافت ایمیل هنگام انتشار برنامه‌های تازه (پیش‌فرض: غیرفعال)</p>
                      </div>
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

                  <div className="flex items-center justify-between gap-4 p-4 md:p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-sand text-forest-ink">
                        <Phone className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-bold text-[14.5px] text-forest-ink">پیامک یادآوری پیش از حرکت</h3>
                        <p className="mt-0.5 text-xs text-smoke">یادآوری ۸ ساعت پیش از آغاز برنامه‌هایی که در آن‌ها ثبت‌نام کرده‌اید</p>
                      </div>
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

                  <div className="flex items-center justify-between gap-4 p-4 md:p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-sand text-forest-ink">
                        <Send className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-bold text-[14.5px] text-forest-ink">ارسال اعلانات به ربات تلگرام</h3>
                        <p className="mt-0.5 text-xs text-smoke">
                          دریافت اعلان‌ها در تلگرام پس از اتصال ربات —{" "}
                          <button
                            type="button"
                            onClick={() => setTab("settings")}
                            className="font-bold text-sky-brand hover:underline"
                          >
                            اتصال از تنظیمات حساب
                          </button>
                        </p>
                      </div>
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

                  <div className="flex items-center justify-between gap-4 p-4 md:p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-sand text-forest-ink">
                        <MessageSquare className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-bold text-[14.5px] text-forest-ink">ارسال اعلانات به ربات بله</h3>
                        <p className="mt-0.5 text-xs text-smoke">
                          دریافت اعلان‌ها در بله پس از اتصال ربات —{" "}
                          <button
                            type="button"
                            onClick={() => setTab("settings")}
                            className="font-bold text-sky-brand hover:underline"
                          >
                            اتصال از تنظیمات حساب
                          </button>
                        </p>
                      </div>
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

              {/* ── تب تنظیمات حساب ── */}
              <TabsContent value="settings" className="mt-0">
                <div className="mb-4">
                  <h2 className="text-lg font-extrabold text-forest-ink">تنظیمات حساب</h2>
                  <p className="text-xs text-smoke mt-0.5">
                    ویرایش نام، تصویر پروفایل، معرفی کوتاه، اطلاعات تماس و اتصال ربات‌ها
                  </p>
                </div>
                <AccountSettings />
                <MemberBotsAccess />
              </TabsContent>

              {/* ── تب امنیت ── */}
              <TabsContent value="security" className="mt-0">
                <div className="mb-4">
                  <h2 className="text-lg font-extrabold text-forest-ink">امنیت و ورود</h2>
                  <p className="text-xs text-smoke mt-0.5">
                    مدیریت رمز عبور، ورود دو مرحله‌ای (TOTP) و نشست‌های فعال دستگاه‌ها
                  </p>
                </div>
                <AccountSecurity />
              </TabsContent>
            </div>
          </div>
        </Tabs>

        {/* دیالوگ تایید انصراف از برنامه */}
        <AlertDialog open={!!cancelTarget} onOpenChange={(v) => !v && setCancelTarget(null)}>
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
