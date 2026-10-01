"use client";

import { useState, useSyncExternalStore, type ComponentType } from "react";
import {
  BookOpen,
  ExternalLink,
  FolderOpen,
  History,
  Home,
  Images,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  MessageSquare,
  Mountain,
  MountainSnow,
  Newspaper,
  Route as RouteIcon,
  Rss,
  Settings as SettingsIcon,
  ShieldCheck,
  Star,
  Ticket,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth, logoutEverywhere, type SessionUser } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";
import { navigate } from "@/hooks/use-hash-route";
import { ADMIN_EMAIL } from "@/lib/admin-auth";
import { ROLE_FA, isPanelRole } from "@/lib/roles";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { DashboardSection } from "@/components/views/admin/sections/dashboard";
import { ProgramsSection } from "@/components/views/admin/sections/programs";
import { ArticlesSection } from "@/components/views/admin/sections/articles";
import { ReportsSection } from "@/components/views/admin/sections/reports";
import { GallerySection } from "@/components/views/admin/sections/gallery";
import { TeamSection } from "@/components/views/admin/sections/team";
import { BookingsSection } from "@/components/views/admin/sections/bookings";
import { MessagesSection } from "@/components/views/admin/sections/messages";
import { CommentsSection } from "@/components/views/admin/sections/comments";
import { TestimonialsSection } from "@/components/views/admin/sections/testimonials";
import { NewsletterSection } from "@/components/views/admin/sections/newsletter";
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
  | "programs"
  | "peaks"
  | "tracks"
  | "reports"
  | "articles"
  | "gallery"
  | "media"
  | "home"
  | "team"
  | "users"
  | "bookings"
  | "comments"
  | "testimonials"
  | "messages"
  | "newsletter"
  | "settings"
  | "audit";

const NAV: { key: AdminSectionKey; label: string; sub: string; icon: LucideIcon }[] = [
  { key: "dashboard", label: "داشبورد", sub: "نمای کلی گروه", icon: LayoutDashboard },
  { key: "programs", label: "برنامه‌ها", sub: "مدیریت برنامه‌های صعود و سفر", icon: Mountain },
  { key: "peaks", label: "قله‌ها", sub: "بانک اطلاعات قله‌های ایران", icon: MountainSnow },
  { key: "tracks", label: "مسیرها و Trackها", sub: "واردات GPX/KML و مدیریت مسیر", icon: RouteIcon },
  { key: "reports", label: "گزارش سفرها", sub: "روایت‌های صعود اعضا", icon: BookOpen },
  { key: "articles", label: "مقالات و صفحات", sub: "مرجع دانش کوهنوردی", icon: Newspaper },
  { key: "gallery", label: "گالری", sub: "آرشیو تصاویر کوهستان", icon: Images },
  { key: "media", label: "رسانه‌ها", sub: "کتابخانه مرکزی رسانه سایت", icon: FolderOpen },
  { key: "home", label: "صفحه اصلی", sub: "هیرو و ترتیب بخش‌های صفحه اول", icon: Home },
  { key: "team", label: "اعضای گروه", sub: "اعضای گروه و سرپرستان", icon: Users },
  { key: "users", label: "کاربران", sub: "حساب‌ها و سطوح دسترسی پنل", icon: UserCog },
  { key: "bookings", label: "ثبت‌نام‌ها", sub: "ثبت‌نام‌های برنامه‌ها", icon: Ticket },
  { key: "comments", label: "دیدگاه‌ها", sub: "بازبینی دیدگاه‌های سایت", icon: MessageSquare },
  { key: "testimonials", label: "نظرسنجی‌ها", sub: "نظرات کوهنوردان", icon: Star },
  { key: "messages", label: "پیام‌ها", sub: "صندوق تماس با ما", icon: Inbox },
  { key: "newsletter", label: "خبرنامه", sub: "مشترکان خبرنامه", icon: Rss },
  { key: "settings", label: "تنظیمات سایت", sub: "هویت برند، تماس، فوتر و SEO", icon: SettingsIcon },
  { key: "audit", label: "گزارش فعالیت‌ها", sub: "تاریخچه عملیات مدیران", icon: History },
];

/** بخش‌های فقط-مدیر — ویرایشگر نمی‌بیند (سمت سرور هم با guardAdmin قفل است). */
const ADMIN_ONLY: AdminSectionKey[] = ["users", "settings", "audit"];

function navForRole(role: string | undefined) {
  return NAV.filter((item) => isPanelRole(role) && (role === "admin" || !ADMIN_ONLY.includes(item.key)));
}

/** گیت ورود پنل — ورود فقط از صفحه ورود/ثبت‌نام سایت (حساب‌های با نقش پنلی). */
function PanelGate({ user }: { user: SessionUser | null }) {
  const openLogin = useUi((s) => s.openLogin);
  return (
    <div className="flex min-h-[72vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-7 text-center shadow-card sm:p-9">
        <div className="relative mx-auto flex size-16 items-center justify-center rounded-2xl bg-forest shadow-card">
          <Mountain className="size-8 text-white" />
          <span className="absolute -left-1.5 -top-1.5 size-4 rounded-full bg-sun" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl text-forest-ink">پنل مدیریت آلپ نوردان تهران</h1>
        {user ? (
          <>
            <p className="mt-2 text-sm leading-7 text-smoke">
              <b className="text-ink">{user.fullName}</b> عزیز، حساب شما دسترسی به پنل مدیریت ندارد.
              <br />
              برای دریافت دسترسی با مدیر سایت تماس بگیرید.
            </p>
            <Button variant="outline" className="mt-6 gap-2" onClick={() => void logoutEverywhere()}>
              <LogOut className="size-4" />
              خروج از حساب
            </Button>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-7 text-smoke">
              ورود به پنل از همان صفحهٔ ورود/ثبت‌نام سایت انجام می‌شود — فقط حساب‌هایی که مدیر برایشان
              سطح دسترسی پنل تعیین کرده باشد وارد می‌شوند.
            </p>
            <Button className="mt-6 h-11 w-full gap-2 text-sm" onClick={() => openLogin()}>
              <LogIn className="size-4" />
              ورود با حساب سایت
            </Button>
            <p className="mt-4 rounded-xl bg-sand px-3 py-2.5 text-[11px] leading-5 text-smoke" dir="ltr">
              {ADMIN_EMAIL}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function NavButton({
  item,
  active,
  onClick,
  mobile = false,
}: {
  item: (typeof NAV)[number];
  active: boolean;
  onClick: () => void;
  mobile?: boolean;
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

  if (!mounted) {
    return (
      <div className="flex min-h-[72vh] items-center justify-center text-smoke">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  if (!user || !isPanelRole(user.role)) return <PanelGate user={user} />;

  const nav = navForRole(user.role);
  const current = nav.find((n) => n.key === section) ?? nav[0];
  const activeKey = current.key;
  const logout = async () => {
    await logoutEverywhere();
    useUi.getState().setUser(null);
    toast.success("از پنل مدیریت خارج شدید.");
    navigate("/");
  };

  const sections: Record<AdminSectionKey, ComponentType<{ go?: (s: AdminSectionKey) => void }>> = {
    // DashboardSection «go» را به‌صورت string می‌گیرد — سازگار با AdminSectionKey
    dashboard: DashboardSection as ComponentType<{ go?: (s: AdminSectionKey) => void }>,
    programs: ProgramsSection,
    peaks: PeaksSection,
    tracks: TracksSection,
    reports: ReportsSection,
    articles: ArticlesSection,
    gallery: GallerySection,
    media: MediaSection,
    home: HomeSection,
    team: TeamSection,
    users: UsersSection,
    bookings: BookingsSection,
    comments: CommentsSection,
    testimonials: TestimonialsSection,
    messages: MessagesSection,
    newsletter: NewsletterSection,
    settings: SettingsSection,
    audit: AuditSection,
  };
  const Active = sections[activeKey];

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-4 lg:px-6 lg:pt-6">
      {/* Mobile: horizontal scrollable tab bar */}
      <nav aria-label="بخش‌های پنل مدیریت" className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 lg:hidden">
        <div className="flex w-max gap-1.5">
          {nav.map((item) => (
            <NavButton key={item.key} item={item} mobile active={item.key === activeKey} onClick={() => setSection(item.key)} />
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
              {nav.map((item) => (
                <NavButton key={item.key} item={item} active={item.key === activeKey} onClick={() => setSection(item.key)} />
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
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" asChild>
                <a href="/" target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                  مشاهده سایت
                </a>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void logout()}
                className="gap-1.5 border-bad-tint text-bad hover:bg-bad-tint hover:text-bad"
              >
                <LogOut className="size-4" />
                خروج
              </Button>
            </div>
          </div>

          <Active go={setSection} />
        </div>
      </div>
    </div>
  );
}
