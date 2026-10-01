"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useHashRoute } from "@/hooks/use-hash-route";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { ScrollFab, ReadingProgress } from "@/components/site/scroll-ui";
import { CompareBar } from "@/components/site/compare-bar";
import { AuthPromptMenu } from "@/components/site/auth-prompt";
import { HomeView } from "@/components/views/home";
import { ProgramsListView } from "@/components/views/programs-list";
import { ProgramDetailView } from "@/components/views/program-detail";
import { CalendarView } from "@/components/views/calendar";
import { PeaksView } from "@/components/views/peaks";
import { PeakDetailView } from "@/components/views/peak-detail";
import { ReportsListView } from "@/components/views/reports";
import { ReportDetailView } from "@/components/views/report-detail";
import { ArticlesListView, ArticleDetailView } from "@/components/views/articles";
import { GalleryView } from "@/components/views/gallery";
import { MembershipView } from "@/components/views/membership";
import { ProfileView } from "@/components/views/profile";
import { FavoritesView } from "@/components/views/favorites";
import { CompareView } from "@/components/views/compare";
import { AboutView, ContactView } from "@/components/views/about-contact";
import { TermsView, PrivacyView } from "@/components/views/terms-privacy";
import AdminView from "@/components/views/admin";
import { navigate } from "@/hooks/use-hash-route";

/**
 * App shell — the sandbox exposes only the `/` route, so the whole site runs
 * on hash routes (#/programs, #/programs/damavand-south, …) rendered here.
 */
export default function Page() {
  const route = useHashRoute();
  const [first, second] = route.segments;
  const isAdminRoute = first === "cgpanel" || first === "admin";

  // مسیر قدیمی /admin → /cgpanel ( بوکمارک‌ها و پیوندهای قدیمی — بدون ری‌لود)
  useEffect(() => {
    if (first === "admin") navigate("/cgpanel", { replace: true });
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
    (first === "programs" || first === "reports" || first === "articles" || first === "peaks") && !!second;

  let view: React.ReactNode;
  switch (first) {
    case undefined:
      view = <HomeView />;
      break;
    case "programs":
      view = second ? <ProgramDetailView slug={second} /> : <ProgramsListView />;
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
    case "membership":
      view = <MembershipView />;
      break;
    case "profile":
      view = <ProfileView />;
      break;
    case "favorites":
      view = <FavoritesView />;
      break;
    case "compare":
      view = <CompareView />;
      break;
    case "about":
      view = <AboutView />;
      break;
    case "contact":
      view = <ContactView />;
      break;
    case "terms":
      view = <TermsView />;
      break;
    case "privacy":
      view = <PrivacyView />;
      break;
    case "admin":
    case "cgpanel":
      view = <AdminView />;
      break;
    default:
      view = (
        <div className="mx-auto max-w-[1200px] px-4 py-28 text-center">
          <p className="font-display text-7xl text-forest-ink">۴۰۴</p>
          <h1 className="text-2xl text-forest-ink mt-3">این مسیر را نیافتیم</h1>
          <p className="text-smoke mt-2">نشانی واردشده در کوهستان گم شده است.</p>
          <a
            href="/"
            className="inline-block mt-6 rounded-lg bg-forest hover:bg-forest-deep text-white h-12 leading-[3rem] px-8 font-bold transition-colors"
          >
            بازگشت به صفحه اصلی
          </a>
        </div>
      );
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
            {view}
          </motion.div>
        </AnimatePresence>
      </main>
      <SiteFooter />
      <ScrollFab />
      <CompareBar />
      <AuthPromptMenu />
    </>
  );
}
