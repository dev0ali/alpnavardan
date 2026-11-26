"use client";

import { type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpLeft,
  BarChart3,
  BookOpen,
  Car,
  Check,
  ChevronLeft,
  Clock3,
  ExternalLink,
  Eye,
  FileCheck2,
  Home,
  Images,
  Inbox,
  Mail,
  MessageSquare,
  Mountain,
  MountainSnow,
  Newspaper,
  Settings,
  Ticket,
  UserCog,
  UserRound,
  X,
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminLoading, EmptyHint } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { capacityStats, todayJalaliLabel } from "@/lib/admin-ui-helpers";
import { useAuth } from "@/lib/admin-auth-client";
import { faDateParts, toFa } from "@/lib/fa";

interface AdminBooking {
  id: string;
  programSlug: string;
  programTitle: string;
  fullName: string;
  phone: string;
  guests: number;
  trackingCode: string;
  status: string;
  hasVehicle: boolean;
  createdAt: string;
}

interface AdminMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

interface RegisteringProgram {
  slug: string;
  title: string;
  startISO: string;
  capacity: number;
  booked: number;
  status: string;
}

interface SiteVisitsSummary {
  todayPageviews: number;
  todayVisitors: number;
  weekPageviews: number;
  weekVisitors: number;
  monthPageviews: number;
  monthVisitors: number;
  onlineNow: number;
  topPages: { path: string; label: string; views: number; visitors: number }[];
}

interface StatsData {
  counts: {
    programs: number;
    articles: number;
    reports: number;
    gallery: number;
    bookings: number;
    members: number;
    messages: number;
    comments: number;
    peaks?: number;
    tracks?: number;
  };
  /** همهٔ رزروهای «در حال بررسی» — مستقل از «دیده‌نشده» بودن */
  pendingBookings: number;
  pendingComments?: number;
  visits?: SiteVisitsSummary | null;
  latestBookings: AdminBooking[];
  latestMessages: AdminMessage[];
  registeringPrograms: RegisteringProgram[];
}

interface KpiItem {
  id: string;
  label: string;
  value: number;
  sub: string;
  icon: ComponentType<{ className?: string }>;
  go: string;
  tone: string;
}

const ADMIN_SHORTCUTS: { go: string; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { go: "audit", label: "بازدیدهای سایت", icon: BarChart3 },
  { go: "users", label: "کاربران", icon: UserCog },
  { go: "userdocs", label: "مدارک ارسالی", icon: FileCheck2 },
  { go: "home", label: "سفارشی‌سازی", icon: Home },
  { go: "settings", label: "تنظیمات", icon: Settings },
];

const EDITOR_SHORTCUTS: { go: string; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { go: "programs", label: "برنامه‌ها", icon: Mountain },
  { go: "peaks", label: "بانک قله‌ها", icon: MountainSnow },
  { go: "home", label: "سفارشی‌سازی سایت", icon: Home },
  { go: "media", label: "رسانه‌ها", icon: Images },
];

function todayFa(): string {
  return todayJalaliLabel();
}

function faIso(iso: string): string {
  return faDateParts(String(iso).slice(0, 10))?.yearLabel ?? toFa(String(iso).slice(0, 10));
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "لغوشده"
      ? { cls: "bg-bad-tint text-bad border border-bad/15", Icon: X }
      : status === "تاییدشده"
        ? { cls: "bg-ok-tint text-ok border border-ok/20", Icon: Check }
        : status === "در حال بررسی"
          ? { cls: "bg-sun-tint text-[#8a5f0a] border border-[#8a5f0a]/15", Icon: Clock3 }
          : { cls: "bg-sand text-smoke border border-line", Icon: Clock3 };
  const { cls, Icon } = tone;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${cls}`}>
      <Icon className="size-3 shrink-0" />
      {status}
    </span>
  );
}

function ProgramStatusBadge({ status }: { status: string }) {
  const cls =
    status === "در حال ثبت‌نام"
      ? "bg-ok-tint text-ok"
      : status === "تکمیل ظرفیت"
        ? "bg-sun-tint text-[#8a5f0a]"
        : "bg-lake-tint text-lake";
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${cls}`}>{status}</span>;
}

/** سربرگ کارت‌های داشبورد — کاشی آیکون + تیتر + اکشن سمت چپ */
function PanelCardHeader({
  icon: Icon,
  title,
  action,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest">
          <Icon className="size-4.5" />
        </span>
        <h2 className="text-[15px] font-extrabold text-forest-ink">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/** لینک «مشاهده همه ›» — سربرگ کارت‌ها */
function ViewAllLink({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex cursor-pointer items-center gap-0.5 text-[11.5px] font-bold text-smoke transition-colors hover:text-forest"
    >
      {label}
      <ChevronLeft className="size-3.5" />
    </button>
  );
}

export function DashboardSection({ go }: { go?: (s: string) => void }) {
  const user = useAuth((s) => s.user);
  const isAdmin = user?.role === "admin";

  const { data } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => adminApi<StatsData>("/api/admin/stats"),
  });
  const { data: unseen } = useQuery({
    queryKey: ["admin-unseen"],
    queryFn: () =>
      adminApi<{ unseenBookings: number; unseenMessages: number }>("/api/admin/unseen").then((d) => ({
        unseenBookings: d?.unseenBookings ?? 0,
        unseenMessages: d?.unseenMessages ?? 0,
      })),
    refetchInterval: 15000,
  });

  if (!data) return <AdminLoading />;

  const firstName = (user?.firstName || user?.fullName || "مدیر").trim();
  const pendingBookings = data.pendingBookings ?? 0;
  const pendingComments = data.pendingComments ?? 0;
  const unreadMessages = unseen?.unseenMessages ?? 0;
  const visits = data.visits ?? null;

  const summaryParts = [
    pendingBookings > 0 ? `${toFa(pendingBookings)} ثبت‌نام در انتظار بررسی` : null,
    pendingComments > 0 ? `${toFa(pendingComments)} دیدگاه در صف تایید` : null,
    isAdmin && unreadMessages > 0 ? `${toFa(unreadMessages)} پیام خوانده‌نشده` : null,
  ].filter(Boolean);

  const shortcuts = isAdmin ? ADMIN_SHORTCUTS : EDITOR_SHORTCUTS;

  const kpis: KpiItem[] = isAdmin
    ? [
        {
          id: "visits-month",
          label: "بازدید ۳۰ روز اخیر",
          value: visits?.monthPageviews ?? 0,
          sub: `${toFa(visits?.monthVisitors ?? 0)} بازدیدکننده یکتا`,
          icon: Eye,
          go: "audit",
          tone: "bg-lake-tint text-lake",
        },
        {
          id: "members",
          label: "اعضا و کاربران",
          value: data.counts.members,
          sub: "حساب ثبت‌نام‌شده",
          icon: UserCog,
          go: "users",
          tone: "bg-forest-tint text-forest",
        },
        {
          id: "peaks",
          label: "قله‌ها و مسیرها",
          value: data.counts.peaks ?? 0,
          sub: `${toFa(data.counts.tracks ?? 0)} ترک GPX ثبت‌شده`,
          icon: MountainSnow,
          go: "peaks",
          tone: "bg-sun-tint text-[#8a5f0a]",
        },
        {
          id: "comments",
          label: "دیدگاه‌های سایت",
          value: data.counts.comments,
          sub: pendingComments > 0 ? `${toFa(pendingComments)} در انتظار تایید` : "همه تاییدشده",
          icon: MessageSquare,
          go: "comments",
          tone: pendingComments > 0 ? "bg-warn-tint text-warn" : "bg-ok-tint text-ok",
        },
        {
          id: "content",
          label: "محتوای آموزشی",
          value: data.counts.articles + data.counts.reports,
          sub: `${toFa(data.counts.articles)} مقاله · ${toFa(data.counts.reports)} گزارش`,
          icon: Newspaper,
          go: "articles",
          tone: "bg-lake-tint text-lake",
        },
        {
          id: "media",
          label: "کتابخانه رسانه",
          value: data.counts.gallery,
          sub: "تصویر و فایل",
          icon: Images,
          go: "media",
          tone: "bg-forest-tint text-forest",
        },
      ]
    : [
        {
          id: "programs",
          label: "برنامه‌ها",
          value: data.counts.programs,
          sub: `${toFa(data.registeringPrograms.length)} برنامه فعال`,
          icon: Mountain,
          go: "programs",
          tone: "bg-forest-tint text-forest",
        },
        {
          id: "peaks",
          label: "قله‌ها و مسیرها",
          value: data.counts.peaks ?? 0,
          sub: `${toFa(data.counts.tracks ?? 0)} ترک GPX`,
          icon: MountainSnow,
          go: "peaks",
          tone: "bg-sun-tint text-[#8a5f0a]",
        },
        {
          id: "articles",
          label: "مقالات و صفحات",
          value: data.counts.articles,
          sub: "محتوای دانش کوهنوردی",
          icon: Newspaper,
          go: "articles",
          tone: "bg-lake-tint text-lake",
        },
        {
          id: "reports",
          label: "گزارش سفرها",
          value: data.counts.reports,
          sub: "روایت صعودها",
          icon: BookOpen,
          go: "reports",
          tone: "bg-ok-tint text-ok",
        },
        {
          id: "comments",
          label: "دیدگاه‌های سایت",
          value: data.counts.comments,
          sub: pendingComments > 0 ? `${toFa(pendingComments)} در انتظار تایید` : "همه تاییدشده",
          icon: MessageSquare,
          go: "comments",
          tone: pendingComments > 0 ? "bg-warn-tint text-warn" : "bg-forest-tint text-forest",
        },
        {
          id: "media",
          label: "تصاویر رسانه‌ها",
          value: data.counts.gallery,
          sub: "فایل رسانه",
          icon: Images,
          go: "media",
          tone: "bg-lake-tint text-lake",
        },
      ];

  return (
    <div className="space-y-6">
      {/* ── بنر خوش‌آمد + میان‌برهای پرکاربرد غیرتکراری ── */}
      <section aria-label="خوش‌آمد" className="admin-hero-grad relative overflow-hidden rounded-[26px] px-5 py-6 text-white shadow-card sm:px-8 sm:py-8">
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1000 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <polygon points="0,280 180,120 380,280" fill="rgba(255,255,255,0.05)" />
          <polygon points="240,280 540,35 840,280" fill="rgba(255,255,255,0.06)" />
          <polygon points="560,280 790,95 1040,280" fill="rgba(255,255,255,0.08)" />
          <polygon points="100,280 350,155 600,280" fill="rgba(255,255,255,0.04)" />
        </svg>

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center whitespace-nowrap rounded-full border border-white/20 bg-white/15 px-3.5 py-1 text-[11px] font-bold backdrop-blur-sm tabular-fa">
              {todayFa()}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold leading-snug text-white sm:text-[28px]">
              سلام {firstName}، خوش آمدید
            </h1>
            <p className="mt-2 max-w-xl text-[13px] leading-7 text-white/85">
              {summaryParts.length > 0 ? `${summaryParts.join(" و ")} دارید؛ ` : "همهٔ ثبت‌نام‌ها و دیدگاه‌ها بررسی شده است؛ "}
              دسترسی سریع به بخش‌های کاربردی مدیریت.
            </p>

            {/* میان‌برهای پرکاربردی که در باکس‌های آمار پایین تکرار نشده‌اند */}
            <div className="mt-5 flex flex-wrap gap-1.5">
              {shortcuts.map(({ go: target, label, icon: Icon }) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => go?.(target)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/12 px-2.5 py-1.5 text-[11.5px] font-bold text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/22"
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* دو کاشی وضعیت فوری — بدون تکرار بین خود و کارت‌های پایین */}
          <div className="grid shrink-0 grid-cols-2 gap-3 sm:w-auto">
            <button
              type="button"
              onClick={() => go?.("bookings")}
              className="group min-w-[152px] cursor-pointer rounded-2xl bg-(--ap-sky-tile) px-4 py-3.5 text-right text-forest-ink-strong shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="whitespace-nowrap text-[11px] font-bold opacity-80">در انتظار بررسی</p>
                <ArrowUpLeft className="size-3.5 opacity-60 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold leading-none tabular-fa">{toFa(pendingBookings)}</p>
              <p className="mt-1.5 whitespace-nowrap text-[11px] font-bold opacity-80">ثبت‌نام برنامه</p>
            </button>

            {isAdmin && visits ? (
              <button
                type="button"
                onClick={() => go?.("audit")}
                className="group min-w-[152px] cursor-pointer rounded-2xl border border-white/25 bg-white/15 px-4 py-3.5 text-right text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/25"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="whitespace-nowrap text-[11px] font-bold text-white/85">بازدید امروز سایت</p>
                  <ArrowUpLeft className="size-3.5 text-white/75 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                </div>
                <p className="mt-2 font-display text-2xl font-extrabold leading-none tabular-fa">{toFa(visits.todayPageviews)}</p>
                <p className="mt-1.5 whitespace-nowrap text-[11px] font-bold text-white/80 tabular-fa">
                  {toFa(visits.todayVisitors)} یکتا · {toFa(visits.onlineNow)} آنلاین
                </p>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => go?.("comments")}
                className="group min-w-[152px] cursor-pointer rounded-2xl border border-white/25 bg-white/15 px-4 py-3.5 text-right text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/25"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="whitespace-nowrap text-[11px] font-bold text-white/85">صف تایید دیدگاه</p>
                  <ArrowUpLeft className="size-3.5 text-white/75 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                </div>
                <p className="mt-2 font-display text-2xl font-extrabold leading-none tabular-fa">{toFa(pendingComments)}</p>
                <p className="mt-1.5 whitespace-nowrap text-[11px] font-bold text-white/80">دیدگاه جدید</p>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── ردیف شاخص‌های کلیدی (۶ کارت متمایز بدون تکرار) ── */}
      <section aria-label="شاخص‌های کلیدی">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-6">
          {kpis.map(({ id, label, value, sub, icon: Icon, go: goKey, tone }) => (
            <button
              key={id}
              type="button"
              onClick={() => go?.(goKey)}
              className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-line bg-card p-4 text-right shadow-card transition-all hover:-translate-y-0.5 hover:border-forest/40 hover:shadow-card-hover"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`grid size-9 place-items-center rounded-xl ${tone}`}>
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <ArrowUpLeft className="size-3.5 text-smoke/40 transition-colors group-hover:text-forest" aria-hidden />
              </div>
              <div className="mt-3">
                <p className="font-display text-2xl font-extrabold leading-none text-forest-ink tabular-fa">
                  {toFa(value)}
                </p>
                <p className="mt-1.5 text-[12px] font-bold leading-tight text-forest-ink">{label}</p>
                <p className="mt-0.5 truncate text-[11px] text-smoke tabular-fa">{sub}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ── ردیف میانی: آمار بازدید سایت و صفحات پربازدید + برنامه‌های در حال ثبت‌نام ── */}
      <div className={isAdmin && visits ? "grid gap-6 lg:grid-cols-2" : ""}>
        {isAdmin && visits ? (
          <section aria-label="خلاصه بازدیدهای سایت" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
            <PanelCardHeader
              icon={BarChart3}
              title="بازدیدهای سایت و صفحات پربازدید"
              action={<ViewAllLink label="گزارش کامل بازدیدها" onClick={() => go?.("audit")} />}
            />
            {/* نوار آمار خلاصه با جداکنندهٔ مویی */}
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-line border-b border-line bg-sand/35 px-2 py-3 text-center">
              <div className="px-2">
                <p className="text-[11px] font-semibold text-smoke">امروز</p>
                <p className="mt-1 font-display text-lg font-extrabold text-forest-ink tabular-fa">
                  {toFa(visits.todayPageviews)}
                </p>
                <p className="text-[10.5px] text-smoke tabular-fa">{toFa(visits.todayVisitors)} یکتا</p>
              </div>
              <div className="px-2">
                <p className="text-[11px] font-semibold text-smoke">۷ روز اخیر</p>
                <p className="mt-1 font-display text-lg font-extrabold text-forest-ink tabular-fa">
                  {toFa(visits.weekPageviews)}
                </p>
                <p className="text-[10.5px] text-smoke tabular-fa">{toFa(visits.weekVisitors)} یکتا</p>
              </div>
              <div className="px-2">
                <p className="text-[11px] font-semibold text-smoke">آنلاین الان</p>
                <p className="mt-1 font-display text-lg font-extrabold text-ok tabular-fa">
                  {toFa(visits.onlineNow)}
                </p>
                <p className="text-[10.5px] text-smoke">۵ دقیقه اخیر</p>
              </div>
            </div>

            {visits.topPages.length === 0 ? (
              <EmptyHint icon={BarChart3} title="در ۷ روز اخیر بازدیدی ثبت نشده است." />
            ) : (
              <div className="overflow-x-auto">
                <Table className="w-full table-fixed">
                  <TableHeader>
                    <TableRow className="border-line bg-lake-tint/60 hover:bg-transparent">
                      <TableHead className="px-4 py-2.5 text-right text-[11px] font-extrabold text-forest-ink">صفحه (۷ روز اخیر)</TableHead>
                      <TableHead className="w-20 px-2 py-2.5 text-center text-[11px] font-extrabold text-forest-ink">بازدید</TableHead>
                      <TableHead className="w-20 px-2 py-2.5 text-center text-[11px] font-extrabold text-forest-ink">یکتا</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visits.topPages.map((pg) => {
                      const href = pg.path ? `/${pg.path}` : "/";
                      return (
                        <TableRow key={pg.path} className="border-line">
                          <TableCell className="px-4 py-2.5 text-right">
                            <a
                              href={href}
                              className="flex items-center gap-1.5 text-[12.5px] font-bold text-forest-ink transition-colors hover:text-forest hover:underline underline-offset-4"
                              title={href}
                            >
                              <span className="truncate">{pg.label}</span>
                              <ExternalLink className="size-3 shrink-0 text-smoke/50" aria-hidden />
                            </a>
                          </TableCell>
                          <TableCell className="px-2 py-2.5 text-center text-[12px] font-bold text-forest-ink tabular-fa">
                            {toFa(pg.views)}
                          </TableCell>
                          <TableCell className="px-2 py-2.5 text-center text-[12px] text-smoke tabular-fa">
                            {toFa(pg.visitors)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        ) : null}

        {/* ── برنامه‌های در حال ثبت‌نام ── */}
        <section aria-label="برنامه‌های در حال ثبت‌نام" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <PanelCardHeader
            icon={Mountain}
            title="برنامه‌های در حال ثبت‌نام"
            action={<ViewAllLink label="مدیریت برنامه‌ها" onClick={() => go?.("programs")} />}
          />
          {data.registeringPrograms.length === 0 ? (
            <EmptyHint icon={Mountain} title="برنامهٔ در حال ثبت‌نامی وجود ندارد." />
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full table-fixed">
                <TableHeader>
                  <TableRow className="border-line bg-lake-tint/60 hover:bg-transparent">
                    <TableHead className="px-4 py-2.5 text-right text-[11px] font-extrabold text-forest-ink">برنامه</TableHead>
                    <TableHead className="w-[104px] whitespace-nowrap px-2 py-2.5 text-right text-[11px] font-extrabold text-forest-ink">ظرفیت</TableHead>
                    <TableHead className="w-[116px] px-2 py-2.5 text-center text-[11px] font-extrabold text-forest-ink">وضعیت</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.registeringPrograms.map((p) => {
                    const cap = capacityStats(p.booked, p.capacity);
                    const barColor =
                      cap.tone === "full" ? "bg-bad" : cap.tone === "warn" ? "bg-warn" : "bg-forest";
                    return (
                      <TableRow key={p.slug} className="border-line">
                        <TableCell className="px-4 py-2.5 text-right">
                          <a
                            href={`/programs/${p.slug}`}
                            title={p.title}
                            className="block truncate text-[12.5px] font-bold leading-5 text-forest-ink transition-colors hover:text-forest hover:underline underline-offset-4"
                          >
                            {p.title}
                          </a>
                          <p className="truncate text-[10.5px] leading-4 text-smoke tabular-fa">
                            {faDateParts(String(p.startISO).slice(0, 10))?.yearLabel ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-2 py-2.5 text-[11.5px] tabular-fa text-forest-ink">
                          <div className="w-full space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold">{toFa(p.booked)}/{toFa(p.capacity)}</span>
                              <span className="text-[10px] text-smoke">{toFa(cap.pct)}٪</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sand">
                              <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${cap.pct}%` }} />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-2.5 text-center">
                          <div className="flex justify-center">
                            <ProgramStatusBadge status={p.status} />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>

      {/* ── ردیف پایین (فقط مدیر): آخرین رزروها + آخرین پیام‌ها ── */}
      {isAdmin ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section aria-label="آخرین رزروها" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
            <PanelCardHeader
              icon={Ticket}
              title="آخرین ثبت‌نام‌ها"
              action={<ViewAllLink label="مدیریت ثبت‌نام‌ها" onClick={() => go?.("bookings")} />}
            />
            {data.latestBookings.length === 0 ? (
              <EmptyHint icon={Ticket} title="هنوز رزروی ثبت نشده است." />
            ) : (
              <div className="scrollbar-slim overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-line bg-lake-tint/60 hover:bg-transparent">
                      <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">برنامه</TableHead>
                      <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">کاربر</TableHead>
                      <TableHead className="text-center text-[11px] font-extrabold text-forest-ink">نفرات</TableHead>
                      <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">وضعیت</TableHead>
                      <TableHead className="w-14 px-3 text-center" title="وسیله نقلیه">
                        <Car className="mx-auto size-4 text-smoke" aria-label="وسیله نقلیه" />
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.latestBookings.map((b) => (
                      <TableRow key={b.id} className="border-line">
                        <TableCell>
                          <p className="max-w-[200px] truncate text-[12.5px] font-semibold leading-5 text-forest-ink">
                            <a
                              href={`/programs/${b.programSlug}`}
                              title={b.programTitle}
                              className="transition-colors hover:text-forest hover:underline underline-offset-4"
                            >
                              {b.programTitle}
                            </a>
                          </p>
                          <p className="text-[10.5px] leading-4 text-smoke tabular-fa">
                            کد {toFa(b.trackingCode)} · {faDateParts(String(b.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[12.5px] text-forest-ink">{b.fullName}</TableCell>
                        <TableCell className="text-center text-[12.5px] tabular-fa">{toFa(b.guests)}</TableCell>
                        <TableCell>
                          <StatusBadge status={b.status} />
                        </TableCell>
                        <TableCell className="px-3 text-center">
                          <span
                            className={`mx-auto grid size-6 place-items-center rounded-full ${
                              b.hasVehicle ? "bg-ok-tint text-ok" : "bg-bad-tint text-bad"
                            }`}
                            aria-label={b.hasVehicle ? "وسیله نقلیه به همراه دارد" : "بدون وسیله نقلیه"}
                          >
                            {b.hasVehicle ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          <section aria-label="آخرین پیام‌ها" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
            <PanelCardHeader
              icon={Inbox}
              title="آخرین پیام‌های تماس"
              action={<ViewAllLink label="صندوق پیام" onClick={() => go?.("messages")} />}
            />
            <div className="divide-y divide-line px-5 py-1">
              {data.latestMessages.length === 0 ? (
                <EmptyHint icon={Inbox} title="صندوق پیام خالی است." />
              ) : (
                data.latestMessages.map((m) => (
                  <div key={m.id} className="flex items-start gap-3 py-3">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-forest-tint text-forest">
                      <UserRound className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-smoke">
                          <Mail className="size-3 shrink-0" aria-hidden />
                          <span className="truncate">
                            {m.name} · {m.email}
                          </span>
                        </p>
                        <span className="shrink-0 text-[10.5px] text-smoke tabular-fa">{faIso(m.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] font-bold text-forest-ink">{m.subject || "بدون موضوع"}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-smoke">{m.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
