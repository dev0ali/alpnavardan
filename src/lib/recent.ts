"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type RecentKind = "program" | "peak" | "article";

export interface RecentItem {
  kind: RecentKind;
  slug: string;
  title: string;
  image: string;
  /** One-line Persian meta, e.g. «دماوند · مازندران» or «آموزش · ۷ دقیقه». */
  meta: string;
  /** epoch ms — used for newest-first ordering. */
  at: number;
}

interface RecentState {
  items: RecentItem[];
  record: (item: Omit<RecentItem, "at">) => void;
  remove: (kind: RecentKind, slug: string) => void;
  clear: () => void;
}

const MAX_ITEMS = 8;

/** بازدیدهای اخیر — persisted trail of the pages the visitor explored. */
export const useRecent = create<RecentState>()(
  persist(
    (set) => ({
      items: [],
      record: (item) =>
        set((s) => {
          const rest = s.items.filter((x) => !(x.kind === item.kind && x.slug === item.slug));
          return { items: [{ ...item, at: Date.now() }, ...rest].slice(0, MAX_ITEMS) };
        }),
      remove: (kind, slug) =>
        set((s) => ({ items: s.items.filter((x) => !(x.kind === kind && x.slug === slug)) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: "hk-recent",
      // Rehydrated manually in SiteProviders after mount (same pattern as the
      // session store) so SSR markup and first client render match.
      skipHydration: true,
      partialize: (s) => ({ items: s.items }) as unknown as RecentState,
    }
  )
);
