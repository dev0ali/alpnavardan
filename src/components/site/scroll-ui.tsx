"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useCompare } from "@/lib/compare";
import { useHashRoute } from "@/hooks/use-hash-route";
import { cn } from "@/lib/utils";

/** Floating back-to-top button (bottom-left so it never covers toasts on the right). */
export function ScrollFab() {
  const [visible, setVisible] = useState(false);
  const compareSlugs = useCompare((s) => s.slugs.length);
  const route = useHashRoute();
  const raised = compareSlugs > 0 && route.segments[0] !== "compare";

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 640);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="بازگشت به بالای صفحه"
      className={cn(
        "fixed left-5 z-40 size-11 rounded-full bg-forest text-white shadow-card-hover grid place-items-center transition-all duration-300 hover:bg-forest-deep print:hidden",
        raised ? "bottom-24" : "bottom-5",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      )}
    >
      <ArrowUp className="size-5" />
    </button>
  );
}

/** Thin reading-progress bar pinned to the very top (amber→green gradient). */
export function ReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      setProgress(total > 0 ? Math.min(100, (window.scrollY / total) * 100) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 right-0 left-0 z-[60] h-[3px] pointer-events-none print:hidden"
    >
      <div
        className="h-full bg-gradient-to-l from-sun via-forest to-sun transition-[width] duration-150 ease-out rounded-l-full"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
