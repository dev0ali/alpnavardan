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

/** App-level providers: theme (light/dark) + TanStack Query + session rehydration. */
export function SiteProviders({ children }: { children: React.ReactNode }) {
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

  // نشان‌های برنامهٔ کاربر — با هر تغییر حساب از سرور بارگذاری می‌شود
  useBookmarksSync();

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>
        {children}
        <AchievementWatcher />
        <VisitTracker />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
