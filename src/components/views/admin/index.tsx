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
  Star,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/admin/admin-ui";
import { useAdminAuth } from "@/lib/admin-auth-client";
import { ADMIN_MANAGER_NAME, ADMIN_USERNAME } from "@/lib/admin-auth";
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
  { key: "bookings", label: "ثبت‌نام‌ها", sub: "ثبت‌نام‌های برنامه‌ها", icon: Ticket },
  { key: "comments", label: "دیدگاه‌ها", sub: "بازبینی دیدگاه‌های سایت", icon: MessageSquare },
  { key: "testimonials", label: "نظرسنجی‌ها", sub: "نظرات کوهنوردان", icon: Star },
  { key: "messages", label: "پیام‌ها", sub: "صندوق تماس با ما", icon: Inbox },
  { key: "newsletter", label: "خبرنامه", sub: "مشترکان خبرنامه", icon: Rss },
  { key: "settings", label: "تنظیمات سایت", sub: "هویت برند، تماس، فوتر و SEO", icon: SettingsIcon },
  { key: "audit", label: "گزارش فعالیت‌ها", sub: "تاریخچه عملیات مدیران", icon: History },
];

/** Admin login gate — username + password card (user request: ورود با یوزر admin). */
function LoginGate() {
  const setToken = useAdminAuth((s) => s.setToken);
  const [username, setUsername] = useState(ADMIN_USERNAME);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; token?: string; name?: string; error?: string }
        | null;
      if (!res.ok || !data?.ok || !data.token) {
        setError(data?.error ?? "ورود ناموفق بود.");
        return;
      }
      setToken(data.token);
      toast.success(`ورود موفق — ${data.name ?? ADMIN_MANAGER_NAME} خوش آمدید.`);
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[72vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-7 shadow-card sm:p-9">
        <div className="flex flex-col items-center text-center">
          <div className="relative flex size-16 items-center justify-center rounded-2xl bg-forest shadow-card">
            <Mountain className="size-8 text-white" />
            <span className="absolute -left-1.5 -top-1.5 size-4 rounded-full bg-sun" aria-hidden />
          </div>
          <h1 className="mt-4 font-display text-2xl text-forest-ink">پنل مدیریت آلپ نوردان تهران</h1>
          <p className="mt-1 text-xs leading-6 text-smoke">
            دسترسی فقط برای مدیران گروه — نام کاربری و رمز عبور را وارد کنید.
          </p>
        </div>

        <form onSubmit={submit} className="mt-7 space-y-4">
          <Field label="نام کاربری">
            <Input
              type="text"
              dir="ltr"
              className="text-left"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError("");
              }}
              placeholder="admin"
              autoComplete="username"
            />
          </Field>
          <Field label="رمز عبور مدیریت">
            <Input
              type="password"
              dir="ltr"
              className="text-left"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError("");
              }}
              placeholder="••••••••••"
              autoComplete="current-password"
              autoFocus
            />
          </Field>
          {error ? (
            <p role="alert" className="rounded-lg bg-bad-tint px-3 py-2 text-xs font-bold leading-5 text-bad">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="h-11 w-full gap-2 text-sm" disabled={busy || !password.trim()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
            ورود به پنل
          </Button>
        </form>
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

/** Full admin CMS — auth gate + sidebar layout + section router. */
export default function AdminView() {
  const token = useAdminAuth((s) => s.token);
  const clear = useAdminAuth((s) => s.clear);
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

  if (!token) return <LoginGate />;

  const current = NAV.find((n) => n.key === section) ?? NAV[0];
  const logout = () => {
    clear();
    toast.success("از پنل مدیریت خارج شدید.");
  };

  const sections: Record<AdminSectionKey, ComponentType<{ go?: (s: AdminSectionKey) => void }>> = {
    dashboard: DashboardSection,
    programs: ProgramsSection,
    peaks: PeaksSection,
    tracks: TracksSection,
    reports: ReportsSection,
    articles: ArticlesSection,
    gallery: GallerySection,
    media: MediaSection,
    home: HomeSection,
    team: TeamSection,
    bookings: BookingsSection,
    comments: CommentsSection,
    testimonials: TestimonialsSection,
    messages: MessagesSection,
    newsletter: NewsletterSection,
    settings: SettingsSection,
    audit: AuditSection,
  };
  const Active = sections[section];

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-4 lg:px-6 lg:pt-6">
      {/* Mobile: horizontal scrollable tab bar */}
      <nav aria-label="بخش‌های پنل مدیریت" className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 lg:hidden">
        <div className="flex w-max gap-1.5">
          {NAV.map((item) => (
            <NavButton key={item.key} item={item} mobile active={item.key === section} onClick={() => setSection(item.key)} />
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
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-forest text-[10px] font-extrabold text-white" aria-hidden>
                آ‌د
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-bold text-forest-ink">{ADMIN_MANAGER_NAME}</p>
                <p className="text-[10px] text-smoke">مدیر سایت</p>
              </div>
            </div>
            <nav aria-label="بخش‌های پنل مدیریت" className="space-y-1">
              {NAV.map((item) => (
                <NavButton key={item.key} item={item} active={item.key === section} onClick={() => setSection(item.key)} />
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
                onClick={logout}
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
