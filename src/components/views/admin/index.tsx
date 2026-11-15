"use client";

import { Fragment, useEffect, useState, useSyncExternalStore, type ComponentType } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import {
  Bell,
  BookOpen,
  FileCheck2,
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
  Ticket,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/admin-auth-client";
import { isPanelRole } from "@/lib/roles";
import { NotFoundView } from "@/components/views/view-helpers";
import { DashboardSection } from "@/components/views/admin/sections/dashboard";
import { ProgramsSection } from "@/components/views/admin/sections/programs";
import { ArticlesSection } from "@/components/views/admin/sections/articles";
import { ReportsSection } from "@/components/views/admin/sections/reports";
import { BookingsSection } from "@/components/views/admin/sections/bookings";
import { MessagesSection } from "@/components/views/admin/sections/messages";
import { CommentsPollsSection } from "@/components/views/admin/sections/comments";
import { UserDocsSection } from "@/components/views/admin/sections/user-docs";
import { SettingsSection } from "@/components/views/admin/sections/settings";
import { PeaksSection } from "@/components/views/admin/sections/peaks";
import { HomeSection } from "@/components/views/admin/sections/home";
import { MediaSection } from "@/components/views/admin/sections/media";
import { TracksSection } from "@/components/views/admin/sections/tracks";
import { AuditSection } from "@/components/views/admin/sections/audit";
import { UsersSection } from "@/components/views/admin/sections/users";
import { NotificationsSection } from "@/components/views/admin/sections/notifications";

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
  | "userdocs"
  | "comments"
  | "messages"
  | "notifications"
  | "settings"
  | "audit";

const NAV: { key: AdminSectionKey; label: string; sub: string; icon: LucideIcon; group?: string }[] = [
  { key: "dashboard", label: "داشبورد", sub: "نمای کلی گروه", icon: LayoutDashboard },
  { key: "home", label: "سفارشی‌سازی سایت", sub: "هیرو، بخش‌ها، منو و فوتر سایت", icon: Home },
  { key: "programs", label: "برنامه‌ها", sub: "مدیریت برنامه‌های صعود و سفر", icon: Mountain, group: "محتوا" },
  { key: "reports", label: "گزارش سفرها", sub: "روایت‌های صعود اعضا", icon: BookOpen, group: "محتوا" },
  { key: "articles", label: "مقالات و صفحات", sub: "مرجع دانش کوهنوردی", icon: Newspaper, group: "محتوا" },
  { key: "peaks", label: "قله‌ها", sub: "بانک اطلاعات قله‌های ایران", icon: MountainSnow, group: "محتوا" },
  { key: "tracks", label: "مسیرها و Trackها", sub: "واردات GPX/KML و مدیریت مسیر", icon: RouteIcon, group: "محتوا" },
  { key: "media", label: "رسانه‌ها", sub: "کتابخانه مرکزی رسانه سایت — پوشه‌ها، تصاویر و دسته‌ها", icon: FolderOpen, group: "محتوا" },
  { key: "users", label: "کاربران", sub: "حساب‌ها، نقش‌ها و سطوح دسترسی", icon: UserCog, group: "کاربران و رزروها" },
  { key: "bookings", label: "ثبت‌نام‌ها", sub: "ثبت‌نام‌های برنامه‌ها", icon: Ticket, group: "کاربران و رزروها" },
  { key: "userdocs", label: "مدارک ارسالی", sub: "مدارک دریافتی از کاربران و ارسال فایل برای آن‌ها", icon: FileCheck2, group: "کاربران و رزروها" },
  { key: "comments", label: "دیدگاه/نظرسنجی", sub: "بازبینی دیدگاه‌های سایت و نظرسنجی کوهنوردان", icon: MessageSquare, group: "کاربران و رزروها" },
  { key: "messages", label: "پیام‌ها", sub: "صندوق تماس با ما", icon: Inbox, group: "کاربران و رزروها" },
  { key: "notifications", label: "اعلان‌ها", sub: "پیام به کاربران و ربات‌ها", icon: Bell, group: "تنظیمات و فعالیت‌ها" },
  { key: "settings", label: "تنظیمات سایت", sub: "هویت برند، تماس و SEO", icon: SettingsIcon, group: "تنظیمات و فعالیت‌ها" },
  { key: "audit", label: "گزارش فعالیت‌ها", sub: "تاریخچه فعالیت ها و بازدیدهای سایت", icon: History, group: "تنظیمات و فعالیت‌ها" },
];

/** بخش‌های فقط-مدیر — ویرایشگر نمی‌بیند (سمت سرور هم با guardAdmin قفل است). */
// پیام‌ها (صندوق تماس) و مدارک ارسالی هم فقط مدیر — پچ ۲۰۲۶-۱۱-۰۸ (API با guardAdmin قفل است)
/** متن کارت معرفی/راهنمای هر بخش — بالای محتوای همان بخش رندر می‌شود (بجز داشبورد). */
const INTRO: Partial<Record<AdminSectionKey, { title: string; desc: string }>> = {
  home: {
    title: "ویرایشگر چیدمان و ظاهر سایت",
    desc: "هر باکس را باز کنید تا تنظیمات همان بخش را ببینید. تغییرها پس از زدن دکمهٔ «ذخیره تغییرات» روی سایت اعمال میشوند.",
  },
  programs: {
    title: "مدیریت برنامه‌های صعود و سفر",
    desc: "برنامه‌های در حال ثبت‌نام، تکمیل‌ظرفیت و آرشیو را بسازید یا ویرایش کنید؛ سرپرست، ظرفیت، قیمت و جزئیات هر برنامه از ادیتور آن مدیریت می‌شود.",
  },
  reports: {
    title: "مدیریت گزارش سفرها",
    desc: "روایت‌های صعود اعضا را ثبت یا ویرایش کنید؛ متن کامل، گالری، عوامل سفر و دیدگاه‌ها از ادیتور هر گزارش مدیریت می‌شود.",
  },
  articles: {
    title: "مدیریت مقالات و صفحات",
    desc: "مقالات مرجع دانش کوهنوردی و صفحات ثابت سایت را بنویسید یا ویرایش کنید؛ دسته‌بندی، سئو و ترتیب نمایش قابل تنظیم است.",
  },
  peaks: {
    title: "بانک اطلاعات قله‌ها",
    desc: "قله‌های ایران را با ارتفاع، استان، مسیرها و تصویر ثبت کنید؛ این اطلاعات در نقشه و صفحهٔ قله‌های سایت نمایش داده می‌شود.",
  },
  tracks: {
    title: "مدیریت مسیرها و Trackها",
    desc: "فایل GPX/KML را بارگذاری کنید تا مسیر، نقاط و نمودار ارتفاع خودکار ساخته شود؛ جزئیات مسیر از ادیتور هر Track ویرایش می‌شود.",
  },
  media: {
    title: "کتابخانه رسانهٔ سایت",
    desc: "پوشه‌ها، تصاویر و دسته‌ها را یکجا مدیریت کنید؛ تصاویر همین‌جا آپلود، فشرده، تغییر نام یا به CDN منتقل می‌شوند.",
  },
  users: {
    title: "مدیریت کاربران و دسترسی‌ها",
    desc: "حساب اعضا را بسازید یا ویرایش کنید؛ نقش پنلی، برچسب، عکس، مدارک و ثبت‌نام‌های هر کاربر در ادیتور او مدیریت می‌شود.",
  },
  bookings: {
    title: "مدیریت ثبت‌نام‌ها",
    desc: "رزروهای برنامه‌ها را ببینید و بررسی کنید؛ وضعیت، نفرات، وسیلهٔ نقلیه و جزئیات هر ثبت‌نام از همین‌جا مدیریت می‌شود.",
  },
  userdocs: {
    title: "مدارک ارسالی کاربران",
    desc: "مدارک دریافتی (بیمه، گواهی و…) را بررسی کنید و برای کاربران فایل ارسال کنید؛ جستجوی کاربر شما را به ادیتور مدارک او می‌برد.",
  },
  comments: {
    title: "دیدگاه‌ها و نظرسنجی‌ها",
    desc: "دیدگاه‌های سایت را تایید، رد یا حذف کنید و نظرسنجی کوهنوردان را مدیریت کنید؛ پاسخ‌ها و نتایج نظرسنجی هم از همین بخش ثبت می‌شود.",
  },
  messages: {
    title: "صندوق پیام‌های تماس",
    desc: "پیام‌های فرم «تماس با ما» را بخوانید و پاسخ دهید؛ پیام‌ها این‌جا دسته‌بندی و در صورت نیاز حذف می‌شوند.",
  },
  notifications: {
    title: "اعلان‌ها و اطلاع‌رسانی",
    desc: "برای کاربران و ربات‌ها پیام بفرستید و رفتار اعلان‌های سایت (صندوق/پیامک/ایمیل/ربات) را تنظیم کنید.",
  },
  settings: {
    title: "تنظیمات و هویت سایت",
    desc: "هویت برند، اطلاعات تماس، شبکه‌های اجتماعی، سئو، هواشناسی، پیام‌رسانی و پشتیبان‌گیری سایت را از تب‌های این بخش مدیریت کنید.",
  },
  audit: {
    title: "گزارش فعالیت‌ها و بازدیدها",
    desc: "تاریخچهٔ فعالیت مدیران، ورود/ثبت‌نام، پیامک، ایمیل، هواشناسی و بازدیدهای سایت — برای پیگیری و بررسی وضعیت پنل.",
  },
};

const ADMIN_ONLY: AdminSectionKey[] = ["users", "userdocs", "settings", "audit", "notifications", "messages"];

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
  /** تعداد خوانده‌نشده — نشان کنار نام بخش */
  badge?: number;
}) {
  const Icon = item.icon;
  /** آیتم «دیدگاه‌ها» وقتی انتخاب شده — پیل آبی با آیکون داخل دایرهٔ سفید (مثل دکمهٔ سایت) */
  const activeBlue = active && item.key === "comments";
  if (mobile) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex shrink-0 items-center gap-2 px-3.5 py-2 text-sm font-bold transition-colors",
          activeBlue
            ? "rounded-full bg-primary text-white shadow-card"
            : active
              ? "rounded-xl bg-forest text-white shadow-card"
              : "rounded-xl border border-line bg-card text-forest-ink hover:bg-forest-tint"
        )}
      >
        {activeBlue ? (
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-primary" aria-hidden>
            <Icon className="size-3.5" />
          </span>
        ) : (
          <Icon className="size-4" />
        )}
        <span className="whitespace-nowrap">{item.label}</span>
        {badge ? (
          <span className="ap-count grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-extrabold text-white tabular-fa" aria-label={`${toFa(badge)} مورد خوانده‌نشده`}>
            {toFa(badge)}
          </span>
        ) : null}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2 text-[13.5px] leading-tight transition-colors duration-150",
        activeBlue
          ? "bg-primary font-extrabold text-white shadow-card"
          : active
            ? "bg-forest font-extrabold text-white shadow-card"
            : "font-medium text-forest-ink/80 hover:bg-forest-tint hover:text-forest-ink"
      )}
    >
      <span
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-lg transition-colors",
          activeBlue
            ? "bg-white/20 text-white"
            : active
              ? "bg-white/15 text-white"
              : "bg-forest-tint text-forest"
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="whitespace-nowrap">{item.label}</span>
      {badge ? (
        <span
          className={cn(
            "ap-count ms-auto grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10.5px] font-extrabold tabular-fa",
            active ? "bg-white/95 text-forest" : "bg-forest text-white"
          )}
          aria-label={`${toFa(badge)} مورد خوانده‌نشده`}
        >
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

  // نشان قرمز ثبت‌نام‌ها/پیام‌ها/دیدگاه‌های خوانده‌نشده — هر ۸ ثانیه به‌روز می‌شود و
  // با تعویض بخش هم بی‌درنگ رفرش می‌شود تا دیدگاه/ثبت‌نام تازه دیر دیده نشود
  const qc = useQueryClient();
  const { data: unseen } = useQuery({
    queryKey: ["admin-unseen"],
    queryFn: () =>
      adminApi<{ unseenBookings: number; unseenMessages: number; unseenComments?: number }>(
        "/api/admin/unseen"
      ).then((d) => ({
        unseenBookings: d?.unseenBookings ?? 0,
        unseenMessages: d?.unseenMessages ?? 0,
        unseenComments: d?.unseenComments ?? 0,
      })),
    enabled: mounted && !!user && isPanelRole(user.role),
    refetchInterval: 8000,
    refetchOnWindowFocus: true,
  });
  // رفرش فوری نشان هنگام جابه‌جایی بین بخش‌های پنل (بعد از بازگشت از صف دیدگاه‌ها هم درست می‌شود)
  useEffect(() => {
    if (mounted && !!user && isPanelRole(user.role)) {
      void qc.invalidateQueries({ queryKey: ["admin-unseen"] });
    }
  }, [section, mounted, user, qc]);
  const badgeFor = (key: AdminSectionKey): number | undefined => {
    if (key === "bookings") return unseen && unseen.unseenBookings > 0 ? unseen.unseenBookings : undefined;
    if (key === "messages") return unseen && unseen.unseenMessages > 0 ? unseen.unseenMessages : undefined;
    // دیدگاه‌های در انتظار تایید (بدون خودِ ادمین) — تا تایید شدن
    if (key === "comments") return unseen && unseen.unseenComments > 0 ? unseen.unseenComments : undefined;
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
  const CurrentIcon = current.icon;
  const activeKey = current.key;
  const intro = INTRO[activeKey];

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
    userdocs: UserDocsSection,
    comments: CommentsPollsSection,
    messages: MessagesSection,
    notifications: NotificationsSection,
    settings: SettingsSection,
    audit: AuditSection,
  };
  const Active = sections[activeKey];

  return (
    <div className="cg-admin min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-[1340px] px-4 pb-16 pt-5 lg:px-6 lg:pt-6">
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
          {/* aside با stretch پیش‌فرض تا ارتفاع ردیف کش می‌آید و sticky داخلش جا برای حرکت دارد */}
          {/* Desktop sidebar (RTL: first flex child sits on the right) — عین رفرنس */}
          <aside className="hidden w-[262px] shrink-0 lg:block">
            <div className="sticky top-20 flex max-h-[calc(100vh-5.5rem)] flex-col overflow-hidden rounded-[22px] border border-(--ap-sidebar-border) bg-(--ap-sidebar) shadow-card">
              {/* لوگو و عنوان پنل */}
              <div className="border-b border-line/70 px-3.5 pb-3 pt-3">
                <div className="flex items-center gap-2.5 px-1">
                  <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-line/70 bg-forest-tint">
                    <Mountain className="size-5 text-forest" />
                    <span className="absolute -left-1 -top-1 size-2.5 rounded-full bg-sun" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold leading-tight text-forest-ink">پنل مدیریت</p>
                    <p className="truncate text-[11px] leading-tight text-smoke">آلپ نوردان تهران</p>
                  </div>
                </div>
              </div>

              {/* ناوبری — فاصله‌های راحت؛ در صفحه‌های کوتاه با اسکرولِ نازک */}
              <nav aria-label="بخش‌های پنل مدیریت" className="scrollbar-slim flex-1 space-y-1 overflow-y-auto px-3 py-2">
                {nav.map((item, i) => (
                  <Fragment key={item.key}>
                    {item.group && item.group !== nav[i - 1]?.group && (
                      <div className="pt-2.5" aria-hidden>
                        <p className="px-2 pb-2 text-[10.5px] font-bold leading-none text-smoke">{item.group}</p>
                        <div className="h-px bg-line" />
                      </div>
                    )}
                    <NavButton item={item} active={item.key === activeKey} badge={badgeFor(item.key)} onClick={() => setSection(item.key)} />
                  </Fragment>
                ))}
              </nav>
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {/* Top bar */}
            <div data-ap-topbar className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-5 py-4 shadow-card sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <span className="hidden size-11 shrink-0 place-items-center rounded-xl border border-line bg-forest-tint text-forest sm:grid">
                  <CurrentIcon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h1 className="font-display text-xl text-forest-ink sm:text-2xl">{intro?.title ?? current.label}</h1>
                  <p className="mt-1 max-w-3xl text-[11.5px] leading-5 text-smoke sm:text-[12.5px] sm:leading-6">{intro?.desc ?? current.sub}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {user.role === "admin" ? (
                  <button
                    type="button"
                    onClick={() => setSection("settings")}
                    aria-label="تنظیمات سایت"
                    title="تنظیمات سایت"
                    className="grid size-9 place-items-center rounded-xl border border-line bg-card text-smoke transition-colors hover:bg-forest-tint hover:text-forest"
                  >
                    <SettingsIcon className="size-4" />
                  </button>
                ) : null}
              </div>
            </div>

            <Active go={setSection} />
          </div>
        </div>
      </div>
    </div>
  );
}
