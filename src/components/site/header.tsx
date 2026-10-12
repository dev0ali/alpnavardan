"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AppLink as Link } from "@/components/site/app-link";
import { useTheme } from "next-themes";
import { useUi } from "@/lib/store";
import { useAuth, logoutEverywhere } from "@/lib/admin-auth-client";
import { isPanelRole, ROLE_FA } from "@/lib/roles";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Menu, ChevronLeft, UserRound, LogOut, Mountain, LogIn, Heart, Search, SunMoon, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { navigate } from "@/hooks/use-hash-route";
import { LoginModal } from "./login-modal";
import { SearchDialog } from "./search-dialog";
import { ThemeToggle } from "./theme-toggle";
import { useWishlist } from "@/lib/wishlist";
import { toFa } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { staticPageSlug } from "@/lib/site-settings";

const NAV = [
  { label: "صفحه اصلی", href: "/" },
  { label: "برنامه‌ها", href: "/programs" },
  { label: "تقویم سفرها", href: "/calendar" },
  { label: "قله‌ها", href: "/peaks" },
  { label: "گزارش سفرها", href: "/reports" },
  { label: "مقالات", href: "/articles" },
  { label: "گالری تصاویر", href: "/gallery" },
  { label: "درباره ما", href: "/about" },
  { label: "تماس", href: "/contact" },
];

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="33" cy="12" r="6" fill="#E8A838" />
      <path d="M2 40 L16 16 L24 28 L30 20 L46 40 Z" fill="#2D5016" />
      <path d="M2 40 L16 16 L21 24 L12 40 Z" fill="#23400F" />
      <path d="M12.5 21.5 L16 16 L18.2 19.4 L15.2 21.2 L16.8 23.2 L14.4 25.6 Z" fill="#FFFFFF" opacity=".92" />
    </svg>
  );
}

/** Brand logo — honors a custom logo URL from تنظیمات سایت; the inline
 *  mountain mark stays the default for /logo.svg (the packaged placeholder). */
export function BrandLogo({ logo, className }: { logo: string; className?: string }) {
  if (logo && logo !== "/logo.svg") {
    return <img src={logo} alt="" className={cn("object-contain", className)} />;
  }
  return <LogoMark className={className} />;
}

function isActive(currentPath: string, href: string): boolean {
  const target = href.replace("#", "");
  if (target === "/") return currentPath === "";
  return currentPath === target.replace(/^\//, "") || currentPath.startsWith(target.replace(/^\//, "") + "/");
}

/** Drawer row — toggles light/dark theme from the mobile menu. */
function DrawerThemeRow() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const dark = resolvedTheme === "dark";
  return (
    <button
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="flex items-center justify-between rounded-lg px-4 py-2.5 text-[15px] font-medium text-ink hover:bg-sand transition-colors"
    >
      پوستهٔ نمایش
      <span className="inline-flex items-center gap-1.5 text-sm text-smoke">
        {mounted ? (dark ? "تاریک" : "روشن") : "—"}
        <SunMoon className="size-4" />
      </span>
    </button>
  );
}

export function SiteHeader({ currentPath }: { currentPath: string }) {
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { user, openLogin, authHydrated, setUser } = useUi();
  const session = useAuth((s) => s.user);
  const panelUser = isPanelRole(session?.role) ? session : null;
  const wishCount = useWishlist((s) => s.slugs.length);
  const settings = useSettings();

  /** نشانی «درباره ما» از تنظیمات سایت می‌آید — بقیهٔ مسیرها ثابت‌اند */
  const navHref = (href: string) => (href === "/about" ? `/${staticPageSlug(settings, "about")}` : href);

  /** خروج — کوکی نشست سرور + هر دو استور کلاینت پاک می‌شوند. */
  const signOut = () => {
    void logoutEverywhere();
    setUser(null);
  };

  // ⌘K / Ctrl+K opens the global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    // Close the mobile drawer on any route change — links, back/forward, manual edits
    const onRoute = () => setDrawerOpen(false);
    window.addEventListener("popstate", onRoute);
    window.addEventListener("app:navigate", onRoute);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onRoute);
      window.removeEventListener("app:navigate", onRoute);
    };
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full bg-cream/95 backdrop-blur border-b border-line transition-shadow print:hidden",
        scrolled && "shadow-card"
      )}
    >
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <div className="flex h-16 lg:h-20 items-center justify-between gap-4">
          {/* Logo — rightmost in RTL */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0" aria-label={`${settings.clubName} — صفحه اصلی`}>
            <BrandLogo logo={settings.logo} className="h-9 w-9 lg:h-10 lg:w-10" />
            <span className="font-display text-2xl lg:text-[1.7rem] leading-none text-forest-ink pt-1.5">
              {settings.clubName}
            </span>
          </Link>

          {/* Desktop nav — center */}
          <nav aria-label="ناوبری اصلی" className="hidden lg:flex items-center gap-1 xl:gap-2">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={navHref(item.href)}
                className={cn(
                  "relative px-2.5 xl:px-3 py-2 text-[15px] font-medium rounded-md transition-colors hover:text-forest-ink whitespace-nowrap",
                  isActive(currentPath, item.href) ? "text-forest-ink" : "text-smoke"
                )}
              >
                {item.label}
                {isActive(currentPath, item.href) && (
                  <span className="absolute bottom-0 right-2.5 left-2.5 xl:right-3 xl:left-3 h-[3px] rounded-full bg-forest" />
                )}
              </Link>
            ))}
          </nav>

          {/* Auth — leftmost in RTL */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="جستجو در سایت (Ctrl+K)"
              title="جستجو (Ctrl+K)"
              className="size-10 grid place-items-center rounded-full border border-line bg-card text-ink/70 hover:text-forest-ink hover:border-forest/40 transition-colors"
            >
              <Search className="size-4.5" />
            </button>
            <Link
              href="/favorites"
              aria-label={`علاقه‌مندی‌ها (${toFa(wishCount)})`}
              className={cn(
                "relative size-10 grid place-items-center rounded-full border transition-colors",
                currentPath === "favorites"
                  ? "bg-bad-tint border-bad/40 text-bad"
                  : "border-line bg-card text-ink/70 hover:text-bad hover:border-bad/40"
              )}
            >
              <Heart className={cn("size-4.5", wishCount > 0 && "fill-bad text-bad")} />
              {wishCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-4.5 h-4.5 px-1 rounded-full bg-bad text-white text-[10px] font-bold grid place-items-center shadow-card">
                  {toFa(wishCount)}
                </span>
              )}
            </Link>
            {!authHydrated ? (
              <div className="h-9 w-24 rounded-full bg-sand animate-pulse" aria-hidden="true" />
            ) : user ? (
              <>
                {panelUser && (
                  <Button
                    size="sm"
                    className="hidden md:inline-flex gap-1.5 bg-forest hover:bg-forest-deep"
                    onClick={() => navigate("/cgpanel")}
                    title="ورود به پنل مدیریت"
                  >
                    <ShieldCheck className="size-4" />
                    پنل ادمین
                  </Button>
                )}
                {/* غیرمودال: قفل اسکرول body در حالت مودال، هدرِ sticky را از چسبندگی
                    می‌اندازد و با اسکرول، نوار بالا ناپدید می‌شود */}
                <DropdownMenu dir="rtl" modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button className="flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-3 pr-1 hover:shadow-card transition-shadow">
                      {session?.avatar ? (
                        <img src={session.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                      ) : (
                        <span className="h-8 w-8 rounded-full bg-forest text-white grid place-items-center text-sm font-bold">
                          {user.name.trim().charAt(0)}
                        </span>
                      )}
                      <span className="text-sm font-medium">{user.name}</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {panelUser && (
                      <DropdownMenuItem className="text-[11px] text-smoke pointer-events-none">
                        <ShieldCheck className="size-4 text-forest" />
                        {ROLE_FA[panelUser.role as keyof typeof ROLE_FA] ?? panelUser.role}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => navigate("/profile")}>
                      <UserRound className="size-4" /> پروفایل من
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={signOut}>
                      <LogOut className="size-4" /> خروج از حساب
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" className="border-forest/30 text-forest-ink hover:bg-forest-tint" onClick={() => openLogin()}>
                  <LogIn className="size-4" />
                  ورود / ثبت‌نام
                </Button>
                <Link href="/membership" className="hidden xl:block">
                  <Button size="sm" className="bg-sun hover:bg-sun-deep text-ink-on-sun font-bold">
                    عضویت در گروه
                  </Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile hamburger */}
          {/* key={currentPath} remounts the sheet per route → drawer auto-closes on navigation */}
          <Sheet key={currentPath} open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="باز کردن منو">
                <Menu className="size-6 text-ink" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] p-0 bg-cream">
              <SheetHeader className="shrink-0 border-b border-line p-5 text-right">
                <SheetTitle asChild>
                  <div className="flex items-center gap-2.5">
                    <BrandLogo logo={settings.logo} className="h-9 w-9" />
                    <span dir="rtl" className="font-display text-2xl text-forest-ink leading-none pt-1.5">
                      {settings.clubShortName}
                    </span>
                  </div>
                </SheetTitle>
              </SheetHeader>
              {/* overscroll-contain + overflow-y-auto: در صفحه‌های کوتاه منو اسکرول می‌شود
                  و اسکرولِ پشتِ درایور (body، که Radix قفل کرده) به آن نشت نمی‌کند */}
              <nav
                aria-label="منوی موبایل"
                className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain p-4"
              >
                {NAV.map((item) => (
                  <Link
                    key={item.href}
                    href={navHref(item.href)}
                    onClick={() => setDrawerOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-4 py-3 text-[15px] font-medium transition-colors",
                      isActive(currentPath, item.href)
                        ? "bg-forest-tint text-forest-ink"
                        : "text-ink hover:bg-sand"
                    )}
                  >
                    {item.label}
                    <ChevronLeft className="size-4 opacity-60" />
                  </Link>
                ))}
                <div className="mt-4 border-t border-line pt-4 flex flex-col gap-2">
                  <button
                    onClick={() => {
                      setDrawerOpen(false);
                      setSearchOpen(true);
                    }}
                    className="flex items-center justify-between rounded-lg px-4 py-2.5 text-[15px] font-medium text-ink hover:bg-sand transition-colors"
                  >
                    جستجو در سایت
                    <span className="inline-flex items-center gap-1 text-[11px] text-smoke border border-line rounded px-1.5 py-0.5">
                      Ctrl + K
                    </span>
                  </button>
                  <DrawerThemeRow />
                  <Link
                    href="/favorites"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-between rounded-lg px-4 py-2.5 text-[15px] font-medium text-ink hover:bg-sand transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      علاقه‌مندی‌های من
                      {wishCount > 0 && (
                        <span className="rounded-full bg-bad text-white text-[10px] font-bold px-1.5 py-0.5">{toFa(wishCount)}</span>
                      )}
                    </span>
                    <Heart className="size-4 text-bad" />
                  </Link>
                  {user ? (
                    <>
                      {panelUser && (
                        <Button
                          className="bg-forest hover:bg-forest-deep justify-between"
                          onClick={() => {
                            setDrawerOpen(false);
                            navigate("/cgpanel");
                          }}
                        >
                          پنل ادمین
                          <ShieldCheck className="size-4" />
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        className="justify-between"
                        onClick={() => {
                          setDrawerOpen(false);
                          navigate("/profile");
                        }}
                      >
                        پروفایل من
                        <UserRound className="size-4" />
                      </Button>
                      <Button
                        variant="outline"
                        className="justify-between border-bad-tint text-bad hover:bg-bad-tint"
                        onClick={() => {
                          setDrawerOpen(false);
                          signOut();
                        }}
                      >
                        خروج از حساب
                        <LogOut className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <Button
                      className="bg-forest hover:bg-forest-deep"
                      onClick={() => {
                        setDrawerOpen(false);
                        openLogin();
                      }}
                    >
                      <LogIn className="size-4" />
                      ورود / ثبت‌نام
                    </Button>
                  )}
                  <Link href="/membership" onClick={() => setDrawerOpen(false)}>
                    <Button variant="amber" className="w-full">
                      عضویت در گروه
                    </Button>
                  </Link>
                </div>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <LoginModal />
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}
