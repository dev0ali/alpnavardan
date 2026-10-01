"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface GearState {
  /** slug → checked item labels */
  done: Record<string, string[]>;
  toggle: (slug: string, item: string) => void;
  /** چیدمان استاندارد گروه — mark the whole recommended set as packed. */
  checkAll: (slug: string, items: string[]) => void;
  reset: (slug: string) => void;
}

/** چک‌لیست تجهیزات هر برنامه — per-program, persisted locally. */
export const useGear = create<GearState>()(
  persist(
    (set) => ({
      done: {},
      toggle: (slug, item) =>
        set((s) => {
          const list = s.done[slug] ?? [];
          return {
            done: {
              ...s.done,
              [slug]: list.includes(item) ? list.filter((x) => x !== item) : [...list, item],
            },
          };
        }),
      checkAll: (slug, items) =>
        set((s) => ({
          done: { ...s.done, [slug]: Array.from(new Set([...(s.done[slug] ?? []), ...items])) },
        })),
      reset: (slug) => set((s) => ({ done: { ...s.done, [slug]: [] } })),
    }),
    { name: "hk-gear" }
  )
);
