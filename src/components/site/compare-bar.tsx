"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Scale, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useCompare, MAX_COMPARE } from "@/lib/compare";
import { useHashRoute, navigate } from "@/hooks/use-hash-route";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { Program } from "@/lib/types";

/**
 * نوار شناور مقایسه — appears once programs are selected for comparison.
 * Sits bottom-center (clear of ScrollFab on the left and toasts on the right).
 */
export function CompareBar() {
  const { slugs, remove, clear } = useCompare();
  const route = useHashRoute();

  const { data } = useQuery({
    queryKey: ["programs", "all"],
    queryFn: () => fetch("/api/programs?pageSize=100").then((r) => r.json() as Promise<{ items: Program[] }>),
    staleTime: 120_000,
    enabled: slugs.length > 0,
  });
  const picked = slugs
    .map((s) => data?.items.find((p) => p.slug === s))
    .filter((p): p is Program => !!p);

  const visible = slugs.length > 0 && route.segments[0] !== "compare";

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 90, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 90, opacity: 0 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
          className="fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 pointer-events-none print:hidden"
          role="region"
          aria-label="نوار مقایسهٔ برنامه‌ها"
        >
          <div className="pointer-events-auto flex flex-nowrap items-center gap-3 rounded-2xl border border-line bg-card/95 backdrop-blur px-4 py-3 shadow-card-hover max-w-[92vw]">
            <span className="hidden sm:grid size-10 place-items-center rounded-xl bg-forest-tint text-forest-ink shrink-0">
              <Scale className="size-5" />
            </span>
            <div className="hidden md:block text-sm leading-6 shrink-0">
              <b className="text-forest-ink">مقایسهٔ برنامه‌ها</b>
              <span className="text-smoke"> — {toFa(slugs.length)} از {toFa(MAX_COMPARE)}</span>
            </div>
            {/* compact count (mobile) */}
            <span className="md:hidden text-sm font-bold text-forest-ink whitespace-nowrap">
              {toFa(slugs.length)} از {toFa(MAX_COMPARE)} برنامه
            </span>

            {/* mini thumbnails */}
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              {picked.map((p) => (
                <button
                  key={p.slug}
                  onClick={() => remove(p.slug)}
                  title={`${p.title} — حذف از مقایسه`}
                  className="group relative size-10 rounded-lg overflow-hidden ring-1 ring-line shrink-0"
                >
                  {/* tiny 40px thumb — next/image fill adds overhead inside the floating bar */}
                  <img src={p.image} alt={p.title} className="absolute inset-0 size-full object-cover" />
                  <span className="absolute inset-0 grid place-items-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity">
                    <X className="size-4 text-white" />
                  </span>
                </button>
              ))}
              {slugs.map((s) =>
                picked.some((p) => p.slug === s) ? null : (
                  <span key={s} className="size-10 rounded-lg bg-sand skeleton-fa shrink-0" aria-hidden="true" />
                )
              )}
            </div>

            <button
              onClick={clear}
              className="text-[13px] text-smoke hover:text-bad transition-colors shrink-0 px-1 whitespace-nowrap"
              aria-label="خالی کردن فهرست مقایسه"
            >
              خالی کردن
            </button>
            <button
              onClick={() => navigate("/compare")}
              disabled={slugs.length < 2}
              className={cn(
                "h-10 px-4 sm:px-5 rounded-lg text-sm font-bold transition-colors shrink-0 whitespace-nowrap",
                slugs.length < 2
                  ? "bg-sand text-smoke cursor-not-allowed"
                  : "bg-forest hover:bg-forest-deep text-white"
              )}
            >
              مشاهدهٔ مقایسه
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
