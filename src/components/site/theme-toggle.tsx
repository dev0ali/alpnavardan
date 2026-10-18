"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** false during SSR/hydration, true on the client — without setState-in-effect. */
const emptySubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

/**
 * پوستهٔ روشن/تاریک — cycles light ↔ dark.
 * Renders a neutral pill until mounted to avoid hydration mismatch.
 */
export function ThemeToggle({ className, onHero = false }: { className?: string; onHero?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();

  const dark = resolvedTheme === "dark";
  // Hydration-safe: SSR and the first client render must agree (both "light"),
  // the icon/label flip only after mount — otherwise React hydration mismatches
  // for users whose stored theme is dark.
  const shownDark = mounted && dark;

  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={shownDark ? "switch to light theme" : "switch to dark theme"}
      title={mounted ? (dark ? "پوستهٔ روشن" : "پوستهٔ تاریک") : "پوسته"}
      className={cn(
        "size-10 grid place-items-center rounded-full border transition-colors",
        onHero
          ? "border-white/25 bg-white/10 text-white hover:bg-white/20 hover:border-white/40"
          : "border-line bg-card text-ink/70 hover:text-forest-ink hover:border-forest-ink/40",
        !mounted && "opacity-0 pointer-events-none",
        className
      )}
    >
      {shownDark ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
    </button>
  );
}
