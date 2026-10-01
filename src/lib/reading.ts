"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * خوانده‌شده‌ها — persisted record of the reports/articles this visitor has
 * read (slugs only). Feeds the reading-related achievements without any
 * server round-trip.
 */
interface ReadingState {
  reports: string[];
  articles: string[];
  recordReport: (slug: string) => void;
  recordArticle: (slug: string) => void;
}

const MAX_TRACKED = 50;

export const useReading = create<ReadingState>()(
  persist(
    (set) => ({
      reports: [],
      articles: [],
      recordReport: (slug) =>
        set((s) => (s.reports.includes(slug) ? s : { reports: [slug, ...s.reports].slice(0, MAX_TRACKED) })),
      recordArticle: (slug) =>
        set((s) => (s.articles.includes(slug) ? s : { articles: [slug, ...s.articles].slice(0, MAX_TRACKED) })),
    }),
    {
      name: "hk-reading",
      // Rehydrated manually in SiteProviders (same SSR-safe pattern as hk-recent).
      skipHydration: true,
      partialize: (s) => ({ reports: s.reports, articles: s.articles }) as unknown as ReadingState,
    }
  )
);
