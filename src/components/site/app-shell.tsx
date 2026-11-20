/**
 * AppShell — پوستهٔ مشترک سایت (روتر clean-URL سمت کلاینت).
 *
 * کل سایت روی همین شل رندر می‌شود: صفحهٔ اصلی (app/page.tsx) و مسیرهای SSR
 * جدید (articles/[slug]، reports/[slug]، programs/[slug] و [slug]) همگی همین
 * کامپوننت را رندر می‌کنند تا ناوبری درون‌برنامه‌ای بعد از ورود مستقیم به
 * URL دقیقاً مثل قبل کار کند. مسیرهای SSR فقط متادیتای head را از سرور
 * اضافه می‌کنند (عنوان/توضیحات/Canonical/Robots/OG + JSON-LD).
 */
"use client";

import { lazy, Suspense, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useHashRoute } from "@/hooks/use-hash-route";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { ScrollFab, ReadingProgress } from "@/components/site/scroll-ui";
import { AuthPromptMenu } from "@/components/site/auth-prompt";
import { NotificationToasts } from "@/components/site/notification-toasts";
import { HomeView } from "@/components/views/home";
import { NotFoundView } from "@/components/views/view-helpers";
import { navigate } from "@/hooks/use-hash-route";
import { staticPageSlug, parseCustomPages } from "@/lib/site-settings";
import { useSettings } from "@/lib/use-settings";

/* ─── بارگذاری تنبل نماهای دوم (code-splitting) ───
 * فقط HomeView (نمای اولیه) استاتیک است؛ بقیهٔ نماه‌ها — به‌ویژه کل پنل
 * مدیریت — فقط وقتی کاربر واقعاً به آن مسیر برود دانلود می‌شوند. این کار
 * حجم باندل اولیهٔ بازدیدکنندهٔ عادی را به‌شدت کم می‌کند و دیگر کد پنل
 * ادمین در بگراند صفحهٔ اصلی لود نمی‌شود.
 */
const ProgramsListView = lazy(() => import("@/components/views/programs-list").then((m) => ({ default: m.ProgramsListView })));
const ProgramDetailView = lazy(() => import("@/components/views/program-detail").then((m) => ({ default: m.ProgramDetailView })));
const CalendarView = lazy(() => import("@/components/views/calendar").then((m) => ({ default: m.CalendarView })));
const PeaksView = lazy(() => import("@/components/views/peaks").then((m) => ({ default: m.PeaksView })));
const PeakDetailView = lazy(() => import("@/components/views/peak-detail").then((m) => ({ default: m.PeakDetailView })));
const ReportsListView = lazy(() => import("@/components/views/reports").then((m) => ({ default: m.ReportsListView })));
const ReportDetailView = lazy(() => import("@/components/views/report-detail").then((m) => ({ default: m.ReportDetailView })));
const ArticlesListView = lazy(() => import("@/components/views/articles").then((m) => ({ default: m.ArticlesListView })));
const ArticleDetailView = lazy(() => import("@/components/views/articles").then((m) => ({ default: m.ArticleDetailView })));
const GalleryView = lazy(() => import("@/components/views/gallery").then((m) => ({ default: m.GalleryView })));
const ProfileView = lazy(() => import("@/components/views/profile").then((m) => ({ default: m.ProfileView })));
const NotificationsView = lazy(() => import("@/components/views/notifications").then((m) => ({ default: m.NotificationsView })));
const FavoritesView = lazy(() => import("@/components/views/favorites").then((m) => ({ default: m.FavoritesView })));
const AboutView = lazy(() => import("@/components/views/about-contact").then((m) => ({ default: m.AboutView })));
const ContactView = lazy(() => import("@/components/views/about-contact").then((m) => ({ default: m.ContactView })));
const TermsView = lazy(() => import("@/components/views/terms-privacy").then((m) => ({ default: m.TermsView })));
const PrivacyView = lazy(() => import("@/components/views/terms-privacy").then((m) => ({ default: m.PrivacyView })));
const AdminView = lazy(() => import("@/components/views/admin"));
const CustomPageView = lazy(() => import("@/components/views/view-helpers").then((m) => ({ default: m.CustomPageView })));

/** اسکلت بارگذاری سبک تا سوئیچ بین نماه‌ها پرش نداشته باشد */
function ViewFallback() {
  return (
    <div
      className="flex min-h-[50vh] items-center justify-center"
      role="status"
      aria-label="در حال بارگذاری"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground/70" />
    </div>
  );
}

/**
 * App shell — the sandbox exposes only the `/` route, so the whole site runs
 * on hash routes (#/programs, #/programs/damavand-south, …) rendered here.
 */
/** پوستهٔ مشترک سایت — initialPath فقط از مسیرهای SSR داده می‌شود (مسیر خودِ صفحه)
 *  تا اولین رندر سرور همان نمای درست را داشته باشد و صفحهٔ اصلی لحظه‌ای فلش نزند. */
export default function AppShell({ initialPath }: { initialPath?: string }) {
  const initialRoute = initialPath
    ? { segments: initialPath.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean), path: initialPath.replace(/^\/+|\/+$/g, "") }
    : undefined;
  const route = useHashRoute(initialRoute);
  const [first, second] = route.segments;
  const settings = useSettings();
  // نشانی صفحات ایستا از تنظیمات می‌آید؛ مسیر پیش‌فرض همیشه alias می‌ماند
  const aboutSlug = staticPageSlug(settings, "about");
  const termsSlug = staticPageSlug(settings, "terms");
  const privacySlug = staticPageSlug(settings, "privacy");
  const isAdminRoute = first === "cgpanel" || first === "admin";

  // مسیر قدیمی /admin → /cgpanel ( بوکمارک‌ها و پیوندهای قدیمی — بدون ری‌لود)
  useEffect(() => {
    if (first === "admin") navigate("/cgpanel", { replace: true });
  }, [first]);

  // مسیر قدیمی /calendar → /programs/calendar (زیرمجموعهٔ برنامه‌ها — بدون ری‌لود)
  useEffect(() => {
    if (first === "calendar") navigate("/programs/calendar", { replace: true });
  }, [first]);

  // صفحات پنل مدیریت ایندکس نشوند — هدر سراسری X-Robots-Tag در middleware هم هست
  useEffect(() => {
    if (!isAdminRoute) return;
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, [isAdminRoute]);

  // Scroll to top on navigation
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [route.path]);

  // پیش‌بارگذاری محتاطانهٔ نماه‌های پرتردد در زمان بیکاری مرورگر —
  // بعد از اولین رندر؛ نه روی مسیر بحرانی، نه مانع تعامل اولیه
  useEffect(() => {
    const warm = () => {
      void import("@/components/views/programs-list");
      void import("@/components/views/program-detail");
      void import("@/components/views/peaks");
      void import("@/components/views/articles");
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    let id: number | undefined;
    if (typeof w.requestIdleCallback === "function") {
      id = w.requestIdleCallback(warm);
    } else {
      id = window.setTimeout(warm, 1500);
    }
    return () => {
      if (id != null) {
        w.cancelIdleCallback?.(id);
        window.clearTimeout(id);
      }
    };
  }, []);

  // Safety net: any plain <a href="/…"> left in the tree navigates in-app
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a) return;
      const href = a.getAttribute("href");
      if (!href || !href.startsWith("/")) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (a.target === "_blank") return;
      e.preventDefault();
      navigate(href);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Detail pages get a reading-progress bar
  const isDetail =
    (first === "programs" || first === "reports" || first === "articles" || first === "peaks") &&
    !!second && !(first === "programs" && second === "calendar");

  let view: React.ReactNode;
  switch (first) {
    case undefined:
      view = <HomeView />;
      break;
    case "programs":
      // «calendar» زیرمسیر تقویم است، نه اسلاگ برنامه
      view = second === "calendar" ? <CalendarView /> : second ? <ProgramDetailView slug={second} /> : <ProgramsListView />;
      break;
    case "calendar":
      view = <CalendarView />;
      break;
    case "peaks":
      view = second ? <PeakDetailView slug={second} /> : <PeaksView />;
      break;
    case "reports":
      view = second ? <ReportDetailView slug={second} /> : <ReportsListView />;
      break;
    case "articles":
      view = second ? <ArticleDetailView slug={second} /> : <ArticlesListView />;
      break;
    case "gallery":
      view = <GalleryView />;
      break;
    case "profile":
      view = <ProfileView />;
      break;
    case "notifications":
      view = <NotificationsView />;
      break;
    case "favorites":
      view = <FavoritesView />;
      break;
    case "about":
    case aboutSlug:
      view = <AboutView />;
      break;
    case "contact":
      view = <ContactView />;
      break;
    case "terms":
    case termsSlug:
      view = <TermsView />;
      break;
    case "privacy":
    case privacySlug:
      view = <PrivacyView />;
      break;
    case "admin":
    case "cgpanel":
      view = <AdminView />;
      break;
    default: {
      // صفحات دستی ساخته‌شده در «مقالات/صفحات ← افزودن صفحهٔ جدید» — تطبیق اسلاگ
      // صفحهٔ منتشرنشده (پیش‌نویس) برای عموم وجود ندارد
      const custom = parseCustomPages(settings.customPages).find((pg) => pg.slug === first && pg.published !== false);
      view = custom ? <CustomPageView page={custom} /> : <NotFoundView />;
    }
  }

  return (
    <>
      {/* پنل مدیریت در موتورهای جستجو ایندکس نشود — React 19 این تگ را به head منتقل می‌کند */}
      {isAdminRoute && <meta name="robots" content="noindex, nofollow" />}
      {isDetail && <ReadingProgress />}
      <SiteHeader currentPath={route.path} />
      <main id="main-content" className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={route.path || "home"}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <Suspense fallback={<ViewFallback />}>{view}</Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      <SiteFooter />
      <ScrollFab />
      <AuthPromptMenu />
      <NotificationToasts />
    </>
  );
}
