"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export const MAX_COMPARE = 3;

export type CompareToggleResult = "added" | "removed" | "full";

interface CompareState {
  slugs: string[];
  toggle: (slug: string) => CompareToggleResult;
  remove: (slug: string) => void;
  clear: () => void;
  has: (slug: string) => boolean;
}

/** مقایسهٔ برنامه‌ها — up to 3 programs, persisted locally. */
export const useCompare = create<CompareState>()(
  persist(
    (set, get) => ({
      slugs: [],
      toggle: (slug) => {
        const current = get().slugs;
        if (current.includes(slug)) {
          set({ slugs: current.filter((x) => x !== slug) });
          return "removed";
        }
        if (current.length >= MAX_COMPARE) return "full";
        set({ slugs: [...current, slug] });
        return "added";
      },
      remove: (slug) => set((s) => ({ slugs: s.slugs.filter((x) => x !== slug) })),
      clear: () => set({ slugs: [] }),
      has: (slug) => get().slugs.includes(slug),
    }),
    { name: "hk-compare" }
  )
);
