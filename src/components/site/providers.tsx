"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { useUi } from "@/lib/store";
import { useRecent } from "@/lib/recent";
import { useReading } from "@/lib/reading";
import { AchievementWatcher } from "./achievement-watcher";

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

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>
        {children}
        <AchievementWatcher />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
