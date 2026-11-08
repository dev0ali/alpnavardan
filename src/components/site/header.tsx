"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppLink as Link } from "@/components/site/app-link";
import { useTheme } from "next-themes";
import { useUi } from "@/lib/store";
import { useAuth, logoutEverywhere } from "@/lib/admin-auth-client";
import { isPanelRole, ROLE_FA } from "@/lib/roles";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Menu, ChevronDown, ChevronLeft, UserRound, LogOut, Mountain, LogIn, Heart, Search, SunMoon, ShieldCheck, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { navigate } from "@/hooks/use-hash-route";
import { LoginModal } from "./login-modal";
import { SearchDialog } from "./search-dialog";
import { ThemeToggle } from "./theme-toggle";
import { NotificationBell } from "./notification-bell";
import { useWishlist } from "@/lib/wishlist";
import { toFa } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { parseSiteMenu, parseMenuSideButtons, staticPageSlug } from "@/lib/site-settings";

/** آیتم‌های منوی اصلی — از پنل (صفحه اصلی ← منوی سایت)؛ پیش‌فرض همان ۹ آیتم همیشگی. */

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
  if (!href.startsWith("/")) return false;
  const target = href.replace("#", "");
  if (target === "/") return currentPath === "";
  return currentPath === target.replace(/^\//, "") || currentPath.startsWith(target.replace(/^\//, "") + "/");
}

/** فقط صفحهٔ اصلی هیرؤ تمام‌عرض زیر هدر دارد (هدر شفاف روی عکس می‌نشیند)؛
 *  روی بقیهٔ صفحه‌ها هدر از ابتدا کدر است و هیرو پایین آن می‌افتد. */
function pathHasHero(path: string): boolean {
  return path === ""; // فقط صفحه اصلی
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
  const [expanded, setExpanded] = useState<string | null>(null);
  const { user, openLogin, authHydrated, setUser } = useUi();
  const session = useAuth((s) => s.user);
  const panelUser = isPanelRole(session?.role) ? session : null;
  const wishCount = useWishlist((s) => s.slugs.length);
  const settings = useSettings();
  /** شمارندهٔ نخواندهٔ صندوق اعلان — همان کش زنگوله (react-query)؛ برای نشان قرمز منوی موبایل */
  const { data: notifData } = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      fetch("/api/notifications?limit=1")
        .then(async (r) => {
          if (r.status === 401) return { unread: 0 };
          const d = (await r.json()) as { unread?: number };
          return { unread: d.unread ?? 0 };
        })
        .catch(() => ({ unread: 0 })),
    enabled: !!user,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
  const unreadCount = notifData?.unread ?? 0;
  /** آیتم‌های فعال منو — از پنل می‌آیند؛ غیرفعال‌ها نمایش داده نمی‌شوند */
  const menu = useMemo(() => parseSiteMenu(settings.siteMenu).filter((m) => m.enabled), [settings.siteMenu]);
  /** دکمه‌های کنار منو (جستجو/تم/علاقه‌مندی) — از پنل: سفارشی‌سازی سایت ← منوی سایت */
  const sideBtns = useMemo(() => parseMenuSideButtons(settings.menuSideButtons), [settings.menuSideButtons]);

  /** هدر روی هیرؤ عکس‌دار شفاف است و با اسکرول کدر می‌شود (رفرنس alpnavardan.ai.studio) */
  const onHero = pathHasHero(currentPath) && !scrolled;

  /** نشانی «درباره ما» از تنظیمات سایت می‌آید — بقیهٔ مسیرها ثابت‌اند */
  const navHref = (href: string) => (href === "/about" ? `/${staticPageSlug(settings, "about")}` : href);

  /** خروج — کوکی نشست سرور + هر دو استور کلاینت پاک می‌شوند؛ به صفحهٔ اصلی برمی‌گردیم
      تا مثلاً از داخل پنل ادمین (/cgpanel) با 404 روبرو نشویم. */
  const signOut = () => {
    void logoutEverywhere();
    setUser(null);
    if (window.location.pathname !== "/") navigate("/");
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
        "sticky top-0 z-50 w-full border-b transition-all duration-300 print:hidden",
        // حالت شفاف: هدر کاملاً شفاف است — هیچ پس‌زمینه/خط تیره‌ای زیر منو نیست؛
        // خوانایی متن‌ها با drop-shadow تأمین می‌شود (هیرو خودش لایهٔ تیره‌کننده دارد)
        onHero
          ? "bg-transparent border-transparent text-white"
          : "bg-card/95 backdrop-blur-md border-line shadow-card text-ink"
      )}
    >
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <div className="flex h-16 lg:h-20 items-center justify-between gap-4">
          {/* Logo — rightmost in RTL */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0" aria-label={`${settings.clubName} — صفحه اصلی`}>
            <BrandLogo logo={settings.logo} className="h-9 w-9 lg:h-10 lg:w-10" />
            <span className={cn("font-logo text-2xl lg:text-[1.7rem] leading-none pt-1.5", onHero ? "text-white drop-shadow" : "text-forest-ink")}>
              {settings.clubName}
            </span>
          </Link>

          {/* Desktop nav — center (از xl به بالا؛ بدون min-w-0 تا لینک‌ها روی هم نیفتند) */}
          <nav aria-label="ناوبری اصلی" className="hidden shrink-0 items-center gap-0.5 xl:flex 2xl:gap-2">
            {menu.map((item) => {
              const kids = (item.children ?? []).filter((c) => c.enabled);
              const active = isActive(currentPath, item.href) || kids.some((c) => isActive(currentPath, c.href));
              const linkCls = cn(
                "relative px-2 2xl:px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap",
                onHero && "drop-shadow-sm hover:bg-white/10",
                active
                  ? onHero
                    ? "text-white font-bold"
                    : "text-forest-ink"
                  : onHero
                    ? "text-white/85 hover:text-white"
                    : "text-smoke hover:text-forest-ink"
              );
              const underline = active && (
                <span className={cn("absolute bottom-0 right-2 left-2 2xl:right-3 2xl:left-3 h-[3px] rounded-full", onHero ? "bg-sun" : "bg-forest")} />
              );
              if (kids.length === 0) {
                return (
                  <Link key={item.id} href={navHref(item.href)} className={linkCls}>
                    {item.label}
                    {underline}
                  </Link>
                );
              }
              return (
                <div key={item.id} className="relative group">
                  <Link href={navHref(item.href)} className={cn(linkCls, "inline-flex items-center gap-1")}>
                    {item.label}
                    <ChevronDown className="size-3.5 opacity-70 transition-transform group-hover:rotate-180" aria-hidden="true" />
                    {underline}
                  </Link>
                  <div className="absolute right-0 top-full pt-2 opacity-0 invisible translate-y-1 group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 transition-all duration-200">
                    <div className="min-w-52 overflow-hidden rounded-xl border border-line bg-card py-1.5 shadow-card-hover">
                      {kids.map((c) => {
                        const cActive = isActive(currentPath, c.href);
                        return (
                          <Link
                            key={c.id}
                            href={navHref(c.href)}
                            className={cn(
                              "mx-1.5 flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] transition-colors",
                              cActive ? "bg-forest-tint font-bold text-forest-ink" : "text-ink hover:bg-sand"
                            )}
                          >
                            {c.label}
                            {cActive && <span className="size-1.5 rounded-full bg-forest" aria-hidden="true" />}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>

          {/* Auth + hamburger — یک گروهِ انتهایی تا در عرض‌های md…xl پروفایل وسط هدر نیفتد */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2.5">
            {/* دکمه‌های آیکنی — همان لحظه‌ای که منوی دسکتاپ پیدا می‌شود (xl / ۱۲۸۰px به بالا).
                قبلاً از ۱۸۰۰px بود و روی لپ‌تاپ‌های رایج (۱۳۶۶/۱۴۴۰/۱۶۰۰) هرگز دیده نمی‌شدند؛
                چون عرض محتوا همان ۱۲۰۰px است جا دارند. نمایش هر دکمه از پنل
                (سفارشی‌سازی سایت ← منوی سایت ← دکمه‌های کنار منو) کنترل می‌شود */}
            {sideBtns.theme || sideBtns.search || sideBtns.favorites ? (
            <div className="hidden items-center gap-2.5 xl:flex">
              {sideBtns.theme && <ThemeToggle onHero={onHero} />}
              {sideBtns.search && (
              <button
                onClick={() => setSearchOpen(true)}
                aria-label="جستجو در سایت (Ctrl+K)"
                title="جستجو (Ctrl+K)"
                className={cn(
                  "size-10 grid place-items-center rounded-full border transition-colors",
                  onHero
                    ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
                    : "border-line bg-card text-ink/70 hover:text-forest-ink hover:border-forest/40"
                )}
              >
                <Search className="size-4.5" />
              </button>
              )}
              {sideBtns.favorites && (
              <Link
                href="/favorites"
                aria-label={`علاقه‌مندی‌ها (${toFa(wishCount)})`}
                className={cn(
                  "relative size-10 grid place-items-center rounded-full border transition-colors",
                  currentPath === "favorites"
                    ? "bg-bad-tint border-bad/40 text-bad"
                    : onHero
                      ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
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
              )}
            </div>
            ) : null}
            {!authHydrated ? (
              <div className={cn("h-9 w-24 rounded-full animate-pulse", onHero ? "bg-white/15" : "bg-sand")} aria-hidden="true" />
            ) : user ? (
              <>
                {/* دکمهٔ مستقل «پنل ادمین» از کنار پروفایل حذف شد — آیتم آن در منوی کاربر بالای «پروفایل من» است (خواستهٔ کاربر) */}
                {/* زنگولهٔ صندوق اعلانات — کنار نام کاربری، فقط بعد از ورود (خواستهٔ کاربر)؛
                    نقش‌های پنلی اعلان‌های مدیران (مثل هشدار هواشناسی) را هم می‌بینند */}
                <NotificationBell onHero={onHero} />
                {/* غیرمودال: قفل اسکرول body در حالت مودال، هدرِ sticky را از چسبندگی
                    می‌اندازد و با اسکرول، نوار بالا ناپدید می‌شود */}
                <DropdownMenu dir="rtl" modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      className={cn(
                        "flex items-center gap-2 rounded-full border py-1 pl-3 pr-1 transition-colors hover:shadow-card",
                        onHero ? "border-white/25 bg-white/10 text-white hover:bg-white/20" : "border-line bg-card hover:shadow-card"
                      )}
                    >
                      {session?.avatar ? (
                        <img src={session.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                      ) : (
                        <span className="h-8 w-8 rounded-full bg-forest text-white grid place-items-center text-sm font-bold">
                          {user.name.trim().charAt(0)}
                        </span>
                      )}
                      <span className="text-sm font-medium max-w-[110px] truncate">{user.name}</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {panelUser && (
                      <DropdownMenuItem className="text-[11px] text-smoke pointer-events-none">
                        <ShieldCheck className="size-4 text-forest" />
                        {ROLE_FA[panelUser.role as keyof typeof ROLE_FA] ?? panelUser.role}
                      </DropdownMenuItem>
                    )}
                    {panelUser && (
                      <DropdownMenuItem onClick={() => navigate("/cgpanel")} className="font-bold text-[#0060B2] dark:text-[#5aabef]">
                        <ShieldCheck className="size-4" /> پنل ادمین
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
                <Button
                  variant="outline"
                  size="sm"
                  className={onHero ? "border-white/35 bg-white/10 text-white hover:bg-white/20 hover:text-white" : "border-forest/30 text-forest-ink hover:bg-forest-tint"}
                  onClick={() => openLogin()}
                >
                  <LogIn className="size-4" />
                  ورود / ثبت‌نام
                </Button>
              </>
            )}
          </div>

          {/* Mobile hamburger */}
          {/* key={currentPath} remounts the sheet per route → drawer auto-closes on navigation */}
          <Sheet key={currentPath} open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="xl:hidden" aria-label="باز کردن منو">
                <Menu className={cn("size-6", onHero ? "text-white" : "text-ink")} />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] p-0 bg-cream">
              <SheetHeader className="shrink-0 border-b border-line p-5 text-right">
                <SheetTitle asChild>
                  <div className="flex items-center gap-2.5">
                    <BrandLogo logo={settings.logo} className="h-9 w-9" />
                    <span dir="rtl" className="font-logo text-2xl text-forest-ink leading-none pt-1.5">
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
                {menu.map((item) => {
                  const kids = (item.children ?? []).filter((c) => c.enabled);
                  const active = isActive(currentPath, item.href) || kids.some((c) => isActive(currentPath, c.href));
                  const rowCls = cn(
                    "flex items-center justify-between rounded-lg px-4 py-3 text-[15px] font-medium transition-colors",
                    active ? "bg-forest-tint text-forest-ink" : "text-ink hover:bg-sand"
                  );
                  if (kids.length === 0) {
                    return (
                      <Link
                        key={item.id}
                        href={navHref(item.href)}
                        onClick={() => setDrawerOpen(false)}
                        className={rowCls}
                      >
                        {item.label}
                        <ChevronLeft className="size-4 opacity-60" />
                      </Link>
                    );
                  }
                  const open = expanded === item.id;
                  return (
                    <div key={item.id} className={cn("rounded-lg", active && "bg-forest-tint/50")}>
                      <div className="flex items-center">
                        <Link
                          href={navHref(item.href)}
                          onClick={() => setDrawerOpen(false)}
                          className={cn("flex flex-1 items-center justify-between py-3 pr-4 text-[15px] font-medium transition-colors", active ? "text-forest-ink" : "text-ink")}
                        >
                          {item.label}
                        </Link>
                        <button
                          type="button"
                          onClick={() => setExpanded(open ? null : item.id)}
                          aria-expanded={open}
                          aria-label={`زیرمنوهای ${item.label}`}
                          className="grid size-10 shrink-0 place-items-center rounded-lg text-smoke hover:bg-sand"
                        >
                          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
                        </button>
                      </div>
                      {open && (
                        <div className="space-y-0.5 pb-2 pr-4">
                          {kids.map((c) => (
                            <Link
                              key={c.id}
                              href={navHref(c.href)}
                              onClick={() => setDrawerOpen(false)}
                              className={cn(
                                "flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm transition-colors",
                                isActive(currentPath, c.href) ? "bg-forest-tint font-bold text-forest-ink" : "text-ink/80 hover:bg-sand"
                              )}
                            >
                              <span className="size-1.5 rounded-full bg-forest/50" aria-hidden="true" />
                              {c.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="mt-4 border-t border-line pt-4 flex flex-col gap-2">
                  {sideBtns.search && (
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
                  )}
                  {sideBtns.theme && <DrawerThemeRow />}
                  {sideBtns.favorites && (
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
                  )}
                  {user ? (
                    <>
                      {panelUser && (
                        <Button
                          className="justify-between !bg-[#0060B2] text-white hover:!bg-[#00589E] dark:!bg-[#1a76c9] dark:hover:!bg-[#2a8ada]"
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
                      {/* صندوق اعلان‌ها در موبایل — زنگوله فقط از md به بالاست؛
                          بدون این آیتم کاربر موبایلی راهی به اعلان‌هایش نداشت */}
                      <Button
                        variant="outline"
                        className="justify-between"
                        onClick={() => {
                          setDrawerOpen(false);
                          navigate("/notifications");
                        }}
                      >
                        <span className="inline-flex items-center gap-2">
                          اعلان‌های من
                          {unreadCount > 0 && (
                            <span className="rounded-full bg-bad px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {toFa(unreadCount > 99 ? "۹۹+" : unreadCount)}
                            </span>
                          )}
                        </span>
                        <Bell className="size-4" />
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
                </div>
              </nav>
            </SheetContent>
          </Sheet>
          </div>
        </div>
      </div>
      <LoginModal />
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </header>
  );
}
