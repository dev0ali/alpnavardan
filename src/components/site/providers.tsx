"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { useUi } from "@/lib/store";
import { useRecent } from "@/lib/recent";
import { useBookmarksSync } from "@/lib/bookmarks";
import { useReading } from "@/lib/reading";
import { useAuth } from "@/lib/admin-auth-client";
import { AchievementWatcher } from "./achievement-watcher";
import { VisitTracker } from "./visit-tracker";
import { SettingsProvider } from "@/lib/use-settings";
import type { SiteSettings } from "@/lib/site-settings";

/** App-level providers: theme (light/dark) + TanStack Query + SSR settings + session rehydration. */
export function SiteProviders({
  initialSettings,
  children,
}: {
  initialSettings?: SiteSettings;
  children: React.ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  // Restore the persisted OTP session + recently-viewed trail (localStorage)
  // after mount. localStorage storage is synchronous, so flags can be set now.
  useEffect(() => {
    void useUi.persist.rehydrate();
    useUi.setState({ authHydrated: true });
    void useRecent.persist.rehydrate();
    void useReading.persist.rehydrate();
  }, []);

  // همگام‌سازی نشست با سرور — تغییرهای مدیر (لیبل، نقش، عکس) بدون لاگین مجدد
  // به پروفایل کاربر می‌رسد و نشست منقضی‌شده هم پاک می‌شود.
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (r.ok) {
          const d = (await r.json()) as { ok?: boolean; user?: import("@/lib/admin-auth-client").SessionUser };
          if (d?.ok && d.user) {
            useAuth.getState().setUser(d.user);
            useUi.getState().setUser({ name: d.user.fullName, phone: d.user.phone, email: d.user.email || undefined });
          }
          return;
        }
        // 401 — کوکی نشست دیگر معتبر نیست: هر دو استور پاک شود
        if (r.status === 401 && useAuth.getState().user) {
          useAuth.getState().clear();
          useUi.getState().setUser(null);
        }
      })
      .catch(() => {
        /* آفلاین — نشست محلی دست‌نخورده می‌ماند */
      });
  }, []);

  // ── همگام‌سازی بین‌تبی خروج (امنیت) ──
  // خروج در یک تب، localStorage را به‌روز می‌کند (استورهای persist با کلیدهای
  // cg-session و hk-auth). رویداد storage فقط در «بقیهٔ تب‌ها» شلیک می‌شود؛
  // ما آن را گوش می‌دهیم و اگر کاربر در تب دیگر خارج شده باشد، بلافاصله
  // استورهای همین تب را هم پاک می‌کنیم تا نام کاربر و «پروفایل من» دیگر
  // نمایش داده نشود — حتی قبل از هر درخواست شبکه.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // e.key === null یعنی localStorage.clear() — هر دو کلید بررسی می‌شوند
      const keys = e.key === null ? ["cg-session", "hk-auth"] : [e.key];
      if (keys[0] !== "cg-session" && keys[0] !== "hk-auth") return;
      if (!useAuth.getState().user && !useUi.getState().user) return;
      let loggedOut = false;
      for (const key of keys) {
        try {
          const raw = localStorage.getItem(key);
          // کلید حذف‌شده یا مقدار بدون کاربر = خروج در تب دیگر
          if (!raw) {
            loggedOut = true;
            break;
          }
          const parsed = JSON.parse(raw) as { state?: { user?: unknown } };
          if (parsed?.state && !parsed.state.user) {
            loggedOut = true;
            break;
          }
        } catch {
          /* JSON خراب — نادیده گرفته می‌شود */
        }
      }
      if (loggedOut) {
        useAuth.getState().clear();
        useUi.getState().setUser(null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // ── اعتبارسنجی مجدد نشست با فوکوس/بازگشت به تب (امنیت) ──
  // رویداد storage فقط «همان مرورگر» را همگام می‌کند؛ اگر نشست از دستگاه
  // دیگر یا سمت سرور ابطال شده باشد (خروج همه‌جا، ابطال مدیر، انقضای کوکی)،
  // هر بار که کاربر به این تب برمی‌گردد یک /api/auth/me سبک می‌زنیم و در
  // صورت 401 استورها پاک می‌شوند. حداقل فاصلهٔ ۳۰ ثانیه بین دو بررسی.
  useEffect(() => {
    let lastCheck = 0;
    const revalidate = () => {
      if (!useAuth.getState().user) return;
      const now = Date.now();
      if (now - lastCheck < 30_000) return;
      lastCheck = now;
      fetch("/api/auth/me")
        .then(async (r) => {
          if (r.status === 401) {
            useAuth.getState().clear();
            useUi.getState().setUser(null);
          } else if (r.ok) {
            const d = (await r.json()) as { ok?: boolean; user?: import("@/lib/admin-auth-client").SessionUser };
            if (d?.ok && d.user) useAuth.getState().setUser(d.user);
          }
        })
        .catch(() => {
          /* آفلاین — وضعیت فعلی حفظ می‌شود */
        });
    };
    const onVisible = () => {
      if (!document.hidden) revalidate();
    };
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // نشان‌های برنامهٔ کاربر — با هر تغییر حساب از سرور بارگذاری می‌شود
  useBookmarksSync();

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>
        <SettingsProvider initialSettings={initialSettings}>
          {children}
          <AchievementWatcher />
          <VisitTracker />
        </SettingsProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
