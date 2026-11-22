"use client";

import { type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpLeft,
  BookOpen,
  Car,
  Check,
  ChevronLeft,
  Clock3,
  Images,
  Inbox,
  Mail,
  MessageSquare,
  Mountain,
  Newspaper,
  Ticket,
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
  };
  /** همهٔ رزروهای «در حال بررسی» — مستقل از «دیده‌نشده» بودن */
  pendingBookings: number;
  latestBookings: AdminBooking[];
  latestMessages: AdminMessage[];
  registeringPrograms: RegisteringProgram[];
}

const STAT_META: { key: keyof StatsData["counts"]; label: string; icon: ComponentType<{ className?: string }>; go: string; tone: string }[] = [
  { key: "programs", label: "برنامه‌ها", icon: Mountain, go: "programs", tone: "bg-forest-tint text-forest" },
  { key: "bookings", label: "رزروها", icon: Ticket, go: "bookings", tone: "bg-sun-tint text-sun-deep" },
  { key: "articles", label: "مقالات و صفحات", icon: Newspaper, go: "articles", tone: "bg-lake-tint text-lake" },
  { key: "reports", label: "گزارش سفرها", icon: BookOpen, go: "reports", tone: "bg-ok-tint text-ok" },
  { key: "gallery", label: "تصاویر رسانه‌ها", icon: Images, go: "media", tone: "bg-warn-tint text-warn" },
  { key: "messages", label: "پیام‌ها", icon: Inbox, go: "messages", tone: "bg-bad-tint text-bad" },
  { key: "comments", label: "دیدگاه‌ها", icon: MessageSquare, go: "comments", tone: "bg-forest-tint text-forest" },
];

const QUICK_LINKS = ["programs", "articles", "reports", "media", "bookings"] as const;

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

/** سربرگ کارت‌های داشبورد — کاشی آیکون + تیتر + اکشن سمت چپ (مدل رفرنس) */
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
      className="flex items-center gap-0.5 text-[11.5px] font-bold text-smoke transition-colors hover:text-forest"
    >
      {label}
      <ChevronLeft className="size-3.5" />
    </button>
  );
}

export function DashboardSection({ go }: { go?: (s: string) => void }) {
  const user = useAuth((s) => s.user);
  const { data } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => adminApi<StatsData>("/api/admin/stats"),
  });
  // همان کلید کشِ شِل — بدون درخواست تکراری؛ فقط برای خط «وضعیت امروز» هیرو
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
  // «در انتظار بررسی» = همهٔ رزروهایی که وضعیتشان هنوز «در حال بررسی» است.
  // شمارِ «دیده‌نشده» فقط برای نشان قرمز سایدبار است و بعد از باز کردن بخش
  // ثبت‌نام‌ها صفر می‌شود، حتی اگر رزروها همچنان در انتظار بررسی باشند.
  const pendingBookings = data.pendingBookings ?? 0;
  const unreadMessages = unseen?.unseenMessages ?? 0;
  const summary = [
    pendingBookings > 0 ? `${toFa(pendingBookings)} ثبت‌نام در انتظار بررسی` : null,
    unreadMessages > 0 ? `${toFa(unreadMessages)} پیام خوانده‌نشده` : null,
  ]
    .filter(Boolean)
    .join(" و ");

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ── بنر خوش‌آمد ── */}
      <section aria-label="خوش‌آمد" className="admin-hero-grad relative overflow-hidden rounded-[26px] px-5 py-7 text-white shadow-card sm:px-8 sm:py-9">
        {/* سیلوئت چندلایه کوهستان */}
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1000 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <polygon points="0,280 180,120 380,280" fill="rgba(255,255,255,0.05)" />
          <polygon points="240,280 540,35 840,280" fill="rgba(255,255,255,0.06)" />
          <polygon points="560,280 790,95 1040,280" fill="rgba(255,255,255,0.08)" />
          <polygon points="100,280 350,155 600,280" fill="rgba(255,255,255,0.04)" />
        </svg>

        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center whitespace-nowrap rounded-full border border-white/20 bg-white/15 px-3.5 py-1 text-[11px] font-bold backdrop-blur-sm tabular-fa">
              {todayFa()}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold leading-snug text-white sm:text-[28px]">
              سلام {firstName}، خوش آمدید
            </h1>
            <p className="mt-2 max-w-xl text-[13px] leading-7 text-white/85">
              {summary ? `${summary} دارید؛ ` : "همهٔ ثبت‌نام‌ها و پیام‌ها بررسی شده است؛ "}
              مدیریت صعودها، اعضا و محتوا در یک نگاه.
            </p>

            {/* چیپ‌های دسترسی سریع */}
            <div className="mt-5 flex flex-wrap gap-2.5">
              {QUICK_LINKS.map((k) => {
                const meta = STAT_META.find((m) => m.go === k)!;
                const Icon = meta.icon;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => go?.(k)}
                    className="flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/25"
                  >
                    <Icon className="size-4" />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* کاشی‌های وضعیت امروز — قابل کلیک برای پرش مستقیم به بخش مربوط */}
          <div className="flex shrink-0 gap-3.5 sm:self-end">
            <button
              type="button"
              onClick={() => go?.("bookings")}
              className="group w-[144px] rounded-2xl bg-(--ap-sky-tile) px-4 py-3.5 text-right text-forest-ink-strong shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="whitespace-nowrap text-[11px] font-bold opacity-80">در انتظار بررسی</p>
                <ArrowUpLeft className="size-3.5 opacity-60 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold leading-none tabular-fa">{toFa(pendingBookings)}</p>
              <p className="mt-1.5 whitespace-nowrap text-[11px] font-bold opacity-80">ثبت‌نام برنامه</p>
            </button>
            <button
              type="button"
              onClick={() => go?.("messages")}
              className="group w-[144px] rounded-2xl border border-white/25 bg-white/15 px-4 py-3.5 text-right text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/25"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="whitespace-nowrap text-[11px] font-bold text-white/80">صندوق پیام</p>
                <ArrowUpLeft className="size-3.5 text-white/70 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold leading-none tabular-fa">{toFa(unreadMessages)}</p>
              <p className="mt-1.5 whitespace-nowrap text-[11px] font-bold text-white/80">خوانده‌نشده</p>
            </button>
          </div>
        </div>
      </section>

      {/* ── کارت‌های آمار ── */}
      <section aria-label="آمار کلی">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
          {STAT_META.map(({ key, label, icon: Icon, go: goKey, tone }) => {
            return (
              <button
                key={key}
                type="button"
                onClick={() => go?.(goKey)}
                className="group relative overflow-hidden rounded-2xl border border-line bg-card p-3.5 text-right shadow-card transition-all hover:-translate-y-0.5 hover:border-forest/40 hover:shadow-card-hover"
              >
                <ArrowUpLeft className="absolute left-3 top-3 size-3.5 text-smoke/40 transition-colors group-hover:text-forest" aria-hidden />
                <span className={`grid size-9 place-items-center rounded-xl ${tone}`}>
                  <Icon className="size-4.5" />
                </span>
                <p className="mt-3 font-display text-2xl font-extrabold leading-none text-forest-ink tabular-fa">
                  {toFa(data.counts[key])}
                </p>
                <p className="mt-1.5 text-[11.5px] font-bold leading-tight text-smoke">{label}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── آخرین رزروها ── */}
      <section aria-label="آخرین رزروها" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
        <PanelCardHeader
          icon={Ticket}
          title="آخرین رزروها"
          action={<ViewAllLink label="مشاهده همه" onClick={() => go?.("bookings")} />}
        />
        {data.latestBookings.length === 0 ? (
          <EmptyHint icon={Ticket} title="هنوز رزروی ثبت نشده است." />
        ) : (
          <div className="scrollbar-slim overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-line bg-lake-tint/70 hover:bg-transparent">
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">برنامه</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">نام کاربر</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">نفرات</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">وضعیت</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">تاریخ ثبت</TableHead>
                  <TableHead className="w-16 px-4 text-center" title="وسیله نقلیه">
                    <Car className="mx-auto size-4 text-smoke" aria-label="وسیله نقلیه" />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.latestBookings.map((b) => (
                  <TableRow key={b.id} className="border-line">
                    <TableCell>
                      <p className="text-[13px] leading-6 text-forest-ink">
                        <a
                          href={`/programs/${b.programSlug}`}
                          title="مشاهدهٔ برنامه"
                          className="transition-colors hover:text-forest hover:underline underline-offset-4"
                        >
                          {b.programTitle}
                        </a>
                      </p>
                      <p className="text-[11px] leading-5 text-smoke">
                        <a
                          href={`/programs/${b.programSlug}`}
                          title="مشاهدهٔ برنامه"
                          className="transition-colors hover:text-forest-ink hover:underline underline-offset-4"
                          dir="auto"
                        >
                          /{b.programSlug}
                        </a>
                        <span className="tabular-fa"> · کد {toFa(b.trackingCode)}</span>
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-[13px] text-forest-ink">{b.fullName}</TableCell>
                    <TableCell className="tabular-fa text-[13px]">{toFa(b.guests)}</TableCell>
                    <TableCell>
                      <StatusBadge status={b.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-smoke">
                      {faDateParts(String(b.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                    </TableCell>
                    <TableCell className="px-4 text-center">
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

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── آخرین پیام‌ها ── */}
        <section aria-label="آخرین پیام‌ها" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <PanelCardHeader
            icon={Inbox}
            title="آخرین پیام‌ها"
            action={<ViewAllLink label="مشاهده پیام" onClick={() => go?.("messages")} />}
          />
          <div className="divide-y divide-line px-5 py-1">
            {data.latestMessages.length === 0 ? (
              <EmptyHint icon={Inbox} title="صندوق پیام خالی است." />
            ) : (
              data.latestMessages.map((m) => (
                <div key={m.id} className="flex items-start gap-3 py-3">
                  {/* فرستندهٔ پیام بدون عکس — آیکون کاربر به‌جای حرف اول نام */}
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

        {/* ── برنامه‌های در حال ثبت‌نام ── */}
        <section aria-label="برنامه‌های در حال ثبت‌نام" className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <PanelCardHeader
            icon={Mountain}
            title="برنامه‌های در حال ثبت‌نام"
            action={<ViewAllLink label="مشاهده همه" onClick={() => go?.("programs")} />}
          />
          {data.registeringPrograms.length === 0 ? (
            <EmptyHint icon={Mountain} title="برنامهٔ در حال ثبت‌نامی وجود ندارد." />
          ) : (
            <div className="overflow-x-auto">
              <Table className="w-full table-fixed">
                <TableHeader>
                  <TableRow className="border-line bg-lake-tint/70 hover:bg-transparent">
                    <TableHead className="px-3 py-2.5 text-right text-[11px] font-extrabold text-forest-ink">برنامه</TableHead>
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
                        <TableCell className="px-3 py-2.5 text-right">
                          <a
                            href={`/programs/${p.slug}`}
                            title={p.title}
                            className="block truncate text-[12.5px] font-bold leading-5 text-forest-ink transition-colors hover:text-forest hover:underline underline-offset-4"
                          >
                            {p.title}
                          </a>
                          <p className="truncate text-[10px] leading-4 text-smoke tabular-fa">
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
    </div>
  );
}
