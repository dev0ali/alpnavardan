"use client";

import { Fragment, useState, useSyncExternalStore, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import {
  BookOpen,
  FolderOpen,
  History,
  Home,
  Inbox,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Mountain,
  MountainSnow,
  Newspaper,
  Route as RouteIcon,
  Settings as SettingsIcon,
  ShieldCheck,
  Star,
  Ticket,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/admin-auth-client";
import { ROLE_FA, isPanelRole } from "@/lib/roles";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { NotFoundView } from "@/components/views/view-helpers";
import { DashboardSection } from "@/components/views/admin/sections/dashboard";
import { ProgramsSection } from "@/components/views/admin/sections/programs";
import { ArticlesSection } from "@/components/views/admin/sections/articles";
import { ReportsSection } from "@/components/views/admin/sections/reports";
import { BookingsSection } from "@/components/views/admin/sections/bookings";
import { MessagesSection } from "@/components/views/admin/sections/messages";
import { CommentsSection } from "@/components/views/admin/sections/comments";
import { TestimonialsSection } from "@/components/views/admin/sections/testimonials";
import { SettingsSection } from "@/components/views/admin/sections/settings";
import { PeaksSection } from "@/components/views/admin/sections/peaks";
import { HomeSection } from "@/components/views/admin/sections/home";
import { MediaSection } from "@/components/views/admin/sections/media";
import { TracksSection } from "@/components/views/admin/sections/tracks";
import { AuditSection } from "@/components/views/admin/sections/audit";
import { UsersSection } from "@/components/views/admin/sections/users";

/** No-op external store subscription (hydration detection via useSyncExternalStore). */
const emptySubscribe = () => () => {};

export type AdminSectionKey =
  | "dashboard"
  | "home"
  | "programs"
  | "reports"
  | "articles"
  | "peaks"
  | "tracks"
  | "media"
  | "users"
  | "bookings"
  | "comments"
  | "testimonials"
  | "messages"
  | "settings"
  | "audit";

const NAV: { key: AdminSectionKey; label: string; sub: string; icon: LucideIcon; group?: string }[] = [
  { key: "dashboard", label: "داشبورد", sub: "نمای کلی گروه", icon: LayoutDashboard },
  { key: "home", label: "صفحه اصلی", sub: "هیرو و ترتیب بخش‌های صفحه اول", icon: Home },
  { key: "programs", label: "برنامه‌ها", sub: "مدیریت برنامه‌های صعود و سفر", icon: Mountain, group: "محتوی" },
  { key: "reports", label: "گزارش سفرها", sub: "روایت‌های صعود اعضا", icon: BookOpen, group: "محتوی" },
  { key: "articles", label: "مقالات و صفحات", sub: "مرجع دانش کوهنوردی", icon: Newspaper, group: "محتوی" },
  { key: "peaks", label: "قله‌ها", sub: "بانک اطلاعات قله‌های ایران", icon: MountainSnow, group: "محتوی" },
  { key: "tracks", label: "مسیرها و Trackها", sub: "واردات GPX/KML و مدیریت مسیر", icon: RouteIcon, group: "محتوی" },
  { key: "media", label: "رسانه‌ها", sub: "کتابخانه مرکزی رسانه سایت — پوشه‌ها، تصاویر و دسته‌ها", icon: FolderOpen, group: "محتوی" },
  { key: "users", label: "کاربران", sub: "حساب‌ها، نقش‌ها و سطوح دسترسی", icon: UserCog, group: "مدیریت اعضا" },
  { key: "bookings", label: "ثبت‌نام‌ها", sub: "ثبت‌نام‌های برنامه‌ها", icon: Ticket, group: "مدیریت اعضا" },
  { key: "comments", label: "دیدگاه‌ها", sub: "بازبینی دیدگاه‌های سایت", icon: MessageSquare, group: "مدیریت اعضا" },
  { key: "testimonials", label: "نظرسنجی‌ها", sub: "نظرات کوهنوردان", icon: Star, group: "مدیریت اعضا" },
  { key: "messages", label: "پیام‌ها", sub: "صندوق تماس با ما", icon: Inbox, group: "مدیریت اعضا" },
  { key: "settings", label: "تنظیمات سایت", sub: "هویت برند، تماس، فوتر و SEO", icon: SettingsIcon, group: "مدیریت اعضا" },
  { key: "audit", label: "گزارش فعالیت‌ها", sub: "تاریخچه عملیات مدیران", icon: History, group: "مدیریت اعضا" },
];

/** بخش‌های فقط-مدیر — ویرایشگر نمی‌بیند (سمت سرور هم با guardAdmin قفل است). */
const ADMIN_ONLY: AdminSectionKey[] = ["users", "settings", "audit"];

function navForRole(role: string | undefined) {
  return NAV.filter((item) => isPanelRole(role) && (role === "admin" || !ADMIN_ONLY.includes(item.key)));
}

/**
 * گیت پنل — برای هر کسی که با حساب پنلی (مدیر/ویرایشگر) وارد نشده، دقیقاً
 * همان صفحهٔ ۴۰۴ سایت رندر می‌شود تا وجود و نشانی پنل مدیریت لو نرود.
 * پس از ورود ادمین از مودال سایت، useAuth به‌روز می‌شود و همین کامپوننت
 * بی‌درنگ پنل را رندر می‌کند.
 */

function NavButton({
  item,
  active,
  onClick,
  mobile = false,
  badge,
}: {
  item: (typeof NAV)[number];
  active: boolean;
  onClick: () => void;
  mobile?: boolean;
  /** تعداد خوانده‌نشده — دایرهٔ قرمز کنار نام بخش */
  badge?: number;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex shrink-0 items-center gap-2 rounded-xl text-sm font-bold transition-colors ${
        mobile ? "px-3.5 py-2" : "w-full px-3 py-2.5"
      } ${
        active
          ? "bg-forest text-white shadow-card"
          : "text-forest-ink hover:bg-forest-tint"
      }`}
    >
      <Icon className={mobile ? "size-4" : "size-4.5"} />
      <span className="whitespace-nowrap">{item.label}</span>
      {badge ? (
        <span className="ms-auto grid min-w-5 h-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-extrabold text-white tabular-fa" aria-label={`${toFa(badge)} مورد خوانده‌نشده`}>
          {toFa(badge)}
        </span>
      ) : null}
    </button>
  );
}

/** Full admin CMS — session gate + role-scoped sidebar + section router. */
export default function AdminView() {
  const user = useAuth((s) => s.user);
  const [section, setSection] = useState<AdminSectionKey>("dashboard");

  // Persisted-store gate: «false» on the server render, «true» on the client —
  // the standard useSyncExternalStore hydration pattern (no setState-in-effect).
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // نشان قرمز ثبت‌نام‌ها/پیام‌های خوانده‌نشده — هر ۱۵ ثانیه به‌روز می‌شود تا
  // ثبت‌نام/پیام تازه حین باز بودن پنل هم خودش را نشان بدهد
  const { data: unseen } = useQuery({
    queryKey: ["admin-unseen"],
    queryFn: () =>
      adminApi<{ unseenBookings: number; unseenMessages: number }>("/api/admin/unseen").then((d) => ({
        unseenBookings: d?.unseenBookings ?? 0,
        unseenMessages: d?.unseenMessages ?? 0,
      })),
    enabled: mounted && !!user && isPanelRole(user.role),
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
  });
  const badgeFor = (key: AdminSectionKey): number | undefined => {
    if (key === "bookings") return unseen && unseen.unseenBookings > 0 ? unseen.unseenBookings : undefined;
    if (key === "messages") return unseen && unseen.unseenMessages > 0 ? unseen.unseenMessages : undefined;
    return undefined;
  };

  if (!mounted) {
    return (
      <div className="flex min-h-[72vh] items-center justify-center text-smoke">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  if (!user || !isPanelRole(user.role)) return <NotFoundView />;

  const nav = navForRole(user.role);
  const current = nav.find((n) => n.key === section) ?? nav[0];
  const activeKey = current.key;

  const sections: Record<AdminSectionKey, ComponentType<{ go?: (s: AdminSectionKey) => void }>> = {
    // DashboardSection «go» را به‌صورت string می‌گیرد — سازگار با AdminSectionKey
    dashboard: DashboardSection as ComponentType<{ go?: (s: AdminSectionKey) => void }>,
    programs: ProgramsSection,
    peaks: PeaksSection,
    tracks: TracksSection,
    reports: ReportsSection,
    articles: ArticlesSection,
    media: MediaSection,
    home: HomeSection,
    users: UsersSection,
    bookings: BookingsSection,
    comments: CommentsSection,
    testimonials: TestimonialsSection,
    messages: MessagesSection,
    settings: SettingsSection,
    audit: AuditSection,
  };
  const Active = sections[activeKey];

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-4 lg:px-6 lg:pt-6">
      {/* Mobile: horizontal scrollable tab bar */}
      <nav aria-label="بخش‌های پنل مدیریت" className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 lg:hidden">
        <div className="flex w-max items-center gap-1.5">
          {nav.map((item, i) => (
            <Fragment key={item.key}>
              {item.group && item.group !== nav[i - 1]?.group && (
                <span className="px-1 text-[10px] font-bold text-smoke" aria-hidden>
                  {item.group}
                </span>
              )}
              <NavButton item={item} mobile active={item.key === activeKey} badge={badgeFor(item.key)} onClick={() => setSection(item.key)} />
            </Fragment>
          ))}
        </div>
      </nav>

      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Desktop sidebar (RTL: first flex child sits on the right) */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-24 rounded-2xl border border-line bg-card p-3 shadow-card">
            <div className="mb-2 flex items-center gap-2.5 border-b border-line px-2 pb-3">
              <div className="relative flex size-10 items-center justify-center rounded-xl bg-forest">
                <Mountain className="size-5 text-white" />
                <span className="absolute -left-1 -top-1 size-3 rounded-full bg-sun" aria-hidden />
              </div>
              <div>
                <p className="text-sm font-extrabold text-forest-ink">پنل مدیریت</p>
                <p className="text-[11px] text-smoke">آلپ نوردان تهران</p>
              </div>
            </div>
            <div className="mb-2 flex items-center gap-2 rounded-xl bg-forest-tint px-2.5 py-2">
              {user.avatar ? (
                <img src={user.avatar} alt="" className="size-7 shrink-0 rounded-full object-cover" />
              ) : (
                <InitialsAvatar name={user.fullName} size={28} className="shrink-0" />
              )}
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-bold text-forest-ink">{user.fullName}</p>
                <p className="flex items-center gap-1 text-[10px] text-smoke">
                  {user.role === "admin" ? <ShieldCheck className="size-3 text-forest" /> : null}
                  {ROLE_FA[user.role as keyof typeof ROLE_FA] ?? user.role}
                </p>
              </div>
            </div>
            <nav aria-label="بخش‌های پنل مدیریت" className="space-y-1">
              {nav.map((item, i) => (
                <Fragment key={item.key}>
                  {item.group && item.group !== nav[i - 1]?.group && (
                    <p className="px-3 pb-1 pt-3 text-[10px] font-bold text-smoke" aria-hidden>
                      — {item.group} —
                    </p>
                  )}
                  <NavButton item={item} active={item.key === activeKey} badge={badgeFor(item.key)} onClick={() => setSection(item.key)} />
                </Fragment>
              ))}
            </nav>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Top bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card sm:px-5">
            <div>
              <h1 className="font-display text-xl text-forest-ink sm:text-2xl">{current.label}</h1>
              <p className="mt-0.5 text-[11px] text-smoke sm:text-xs">{current.sub}</p>
            </div>
          </div>

          <Active go={setSection} />
        </div>
      </div>
    </div>
  );
}
